---
date: '2026-12-14'
title: 'MCP의 세 기둥: 도구, 리소스, 프롬프트는 어떻게 다를까'
categories: ['AI', 'MCP']
summary: 'AI에게 행동, 읽을거리, 지침을 나눠 주는 법'
thumbnail: './images/mcp/mcp-tools-resources-prompts-differences.png'
comments: true
---
# MCP의 세 기둥: 도구, 리소스, 프롬프트는 어떻게 다를까

> MCP 서버를 만들 때 함수 하나로 모든 것을 처리하지 않고, 도구, 리소스, 프롬프트라는 세 가지 기본 개념으로 역할을 나누는 이유를 알아봅니다.

## 30초 요약
- **무엇인가요**: MCP(Model Context Protocol) 사양에서 서버가 클라이언트(호스트 애플리케이션)에게 제공하는 세 가지 핵심 원시 구성 요소(Primitives)입니다.
- **왜 필요한가요**: 파일 읽기, 데이터베이스 쓰기, 정형화된 작업 지침 전달을 전부 함수 호출(Tool) 하나로 묶으면 컨텍스트 토큰이 심각하게 낭비되고, LLM의 추론 실패 확률이 급증하며, 시스템 제어권이 뒤섞이기 때문입니다.
- **언제 쓰나요**: 사내 시스템이나 외부 API를 MCP 서버로 연동할 때, '무엇을 모델이 능동적으로 실행할지(Tool)', '무엇을 클라이언트가 안전하게 읽어올지(Resource)', '어떤 정형화된 업무 템플릿을 사용자에게 제시할지(Prompt)'를 분리 설계할 때 사용합니다.
- **핵심 차이 한 줄 요약**: 도구는 **모델**이 실행 결정을 내리고(쓰기·연산), 리소스는 **애플리케이션/사용자**가 주도하여 읽어오며(읽기 전용), 프롬프트는 **사람**이 UI에서 선택하는 워크플로 시작점(템플릿)입니다.

## 모든 것을 도구로 만들면 생기는 문제

모델 컨텍스트 프로토콜(MCP, Model Context Protocol)을 처음 접하고 서버를 직접 작성하다 보면 가장 흔히 하는 실수가 있습니다. 바로 "서버가 할 수 있는 모든 동작을 Tool(도구)로 등록하는 것"입니다.

예를 들어 데이터베이스 스키마를 보여주는 기능, 정적 시스템 가이드라인을 제공하는 기능, 슬랙 채널에 메시지를 전송하는 기능을 모두 `tools` 배열에 선언합니다. 개발 초기에는 아무 문제가 없어 보입니다. 클라이언트가 AI 모델에게 도구 목록을 전달하면, 모델이 알아서 함수 이름을 골라 호출(Function Calling)하기 때문입니다.

```json
// 안티패턴: 모든 동작을 도구(Tools) 하나로 몰아넣은 형태
[
  { "name": "get_db_schema", "description": "데이터베이스 테이블 스키마를 조회합니다." },
  { "name": "get_coding_rules", "description": "프로젝트 코딩 스타일 가이드를 반환합니다." },
  { "name": "get_system_status", "description": "현재 서버 헬스체크 상태를 확인합니다." },
  { "name": "send_slack_message", "description": "지정된 채널로 슬랙 메시지를 전송합니다." },
  { "name": "execute_db_migration", "description": "데이터베이스 마이그레이션 SQL을 실행합니다." }
]
```

하지만 시스템이 확장되고 운영 환경에 배포되는 순간 다음과 같은 치명적인 한계가 드러납니다.

1. **컨텍스트 윈도우(Context Window)의 기하급수적 낭비**:
   모델이 도구를 호출하려면 모든 도구의 이름, 자연어 설명, 매개변수 JSON Schema가 매 턴(Turn)마다 시스템 프롬프트 영역에 실려야 합니다. 도구가 20~30개로 늘어나면 실제 사용자와 나눈 대화는 몇 마디 되지 않는데도 도구 스키마 정의만으로 매 호출마다 3,000~6,000토큰이 고정적으로 소모됩니다. 단순 질의응답을 할 때도 막대한 API 비용과 응답 지연 시간(TTFT)이 발생합니다.

2. **도구 선택 정확도(Tool Selection Accuracy) 저하 및 제어권 혼선**:
   버클리 함수 호출 벤치마크(BFCL) 등 다양한 LLM 연구에 따르면, 등록된 도구 수가 15개를 넘어가면 LLM이 유사한 목적을 가진 도구 사이에서 환각(Hallucination)을 일으키거나 엉뚱한 매개변수를 생성할 확률이 급격히 증가합니다. 단순히 시스템 가이드라인이나 DB 스키마를 참조하고 싶은 것뿐인데, 모델이 이를 "지금 능동적으로 실행해야 하는 함수"로 오인하여 불필요한 호출 루프에 빠지거나, 정작 실행해야 할 때 읽기 도구를 호출하지 않는 상황이 벌어집니다.

3. **보안 감사 및 승인 절차(Human-in-the-Loop)의 복잡화**:
   엔터프라이즈 환경에서 쓰기/수정/삭제 작업(부수 효과)은 사용자의 명시적 승인(Approval Dialog)을 거쳐야 합니다. 그러나 단순 정보 조회까지 모두 도구로 작성되어 있다면 클라이언트는 "이 도구가 안전한 조회 작업인지, 외부 상태를 바꾸는 파괴적 작업인지"를 함수 이름이나 설명 텍스트만으로 휴리스틱하게 판별해야 합니다. 결국 사용자에게 불필요한 승인 팝업이 남발되어 승인 피로(Approval Fatigue)를 유발하거나, 반대로 위험한 쓰기 작업이 무검증 통과되는 보안 허점이 생깁니다.

4. **사용자 주도권의 상실**:
   정기 배포 절차 지침, 표준 코드 리뷰 템플릿, 장애 보고서 작성 양식 등은 모델이 자율적으로 선택할 대상이 아닙니다. 엔지니어가 상황에 맞춰 "이번엔 장애 분석 모드로 진행하겠다"고 클라이언트 인터페이스에서 직접 명시해야 하는 규칙입니다. 이를 도구로 두면 사용자가 지침을 강제하기 어렵고, 모델의 무작위성에 의존하게 됩니다.

이러한 문제를 구조적으로 해결하기 위해 MCP 공식 사양은 서버가 외부에 노출할 수 있는 기능을 **도구(Tools)**, **리소스(Resources)**, **프롬프트(Prompts)** 세 가지 원시 요소로 엄격히 구분해 두었습니다.

![모든 기능을 도구로 선언한 방식과 세 가지 기본 요소로 분리한 아키텍처 비교](./images/mcp/mcp-tools-resources-prompts-differences-1.png)

## 세 가지 구성 요소의 역할 정의

세 가지 개념의 성격을 명확히 분리하려면 두 가지 핵심 기준을 점검해야 합니다. 바로 **"누가 호출 주도권(Initiator)을 쥐고 있는가"**와 **"시스템 상태를 바꾸는 부수 효과(Side Effect)가 존재하는가"**입니다.

### 1. 리소스 (Resources): 데이터와 문서를 읽는 창구
- **주도권**: 클라이언트 애플리케이션 및 사용자 (Client/User-controlled)
- **성격**: 읽기 전용 (Read-only), 멱등성(Idempotent) 보장, 부수 효과 없음
- **식별자**: 고유 URI (`file:///var/log/app.log`, `postgres://cluster-01/schema`, `memo://system/guideline`)

리소스는 REST 아키텍처의 `GET` 메서드나 운영체제의 파일 시스템과 같습니다. 모델이 자율적으로 변경하거나 상태를 바꿀 수 없는 순수한 데이터 제공 창구입니다.

리소스의 결정적인 특징은 **LLM의 추론 루프를 거치지 않고도 클라이언트가 직접 컨텍스트에 내용을 주입할 수 있다**는 점입니다. 예를 들어 사용자가 Claude Desktop이나 Cursor 인터페이스에서 `@schema`를 입력하거나 문서를 첨부하면, 호스트 애플리케이션은 서버에 `resources/read`를 요청하여 그 결과 텍스트나 바이너리를 프롬프트에 직접 포함시킵니다. 모델에게 "DB 스키마를 확인하라"는 함수 호출을 유도할 필요가 전혀 없으므로 토큰 낭비와 호출 지연이 발생하지 않습니다.

MCP 사양에서 리소스는 다음과 같은 세부 메커니즘을 지원합니다.
- **Resource Templates**: `users://{userId}/orders`와 같이 RFC 6570 URI 템플릿을 정의하여 매개변수화된 읽기 경로를 제공합니다.
- **Subscriptions**: 클라이언트는 특정 리소스 URI를 구독(`resources/subscribe`)할 수 있습니다. 서버의 데이터가 변경되면 `notifications/resources/updated` 알림을 전송하여 클라이언트가 캐시를 갱신하거나 LLM 컨텍스트를 최신화하도록 유도합니다.

### 2. 도구 (Tools): 실제 행동을 수행하는 손발
- **주도권**: AI 모델 (Model-controlled)
- **성격**: 실행 가능 (Executable), 부수 효과 허용 (Side Effect), 상태 변경 수반
- **식별자**: 고유한 함수 이름과 표준 JSON Schema 규격의 매개변수 명세

도구는 LLM의 함수 호출(Function Calling) 사양을 표준화한 프로토콜 계층입니다. 외부 API 호출, 데이터베이스 쓰기/수정/삭제, 파일 생성, 빌드 스크립트 실행, 복잡한 계산 연산처럼 **외부 환경의 상태를 변경하거나 실시간 연산이 필요한 동작**은 예외 없이 도구로 정의해야 합니다.

도구의 주도권은 모델에게 있습니다. 사용자의 질문을 분석한 모델이 추가적인 행위가 필요하다고 판단하면, 클라이언트에게 `tools/call` 요청을 생성하도록 지시합니다. 부수 효과를 수반하므로 MCP 호스트는 도구 실행 직전 사용자에게 매개변수와 도구명을 시각화하여 확인(Confirm) 버튼을 요구하는 인터럽트 구조를 쉽게 설계할 수 있습니다.

### 3. 프롬프트 (Prompts): 사람이 고르는 작업 지침서
- **주도권**: 사용자 (User-controlled)
- **성격**: 대화식 워크플로 템플릿 (Interactive Template)
- **식별자**: 고유 프롬프트 이름과 사용자 입력 인자(Arguments)

프롬프트는 서버 개발자가 특정 작업 목적에 맞추어 사전에 정의해 둔 구조화된 대화 템플릿입니다. 사내 표준 커맨드(`/review`, `/incident-report`, `/sql-optimize`)에 가깝습니다.

모델이 어떤 프롬프트를 사용할지 스스로 결정할 수 없습니다. 대신 사용자가 클라이언트 UI의 메뉴(예: 슬래시 커맨드나 드롭다운)에서 직접 프롬프트를 선택합니다. 프롬프트가 실행되면 사전에 정의된 역할(Role), 컨텍스트 주입 지침, 요구 포맷이 완성된 대화 메시지 형태로 조합되어 모델의 대화 세션에 주입됩니다. 이때 프롬프트 내부에서 서버의 리소스를 포함(`embeddedResource`)하도록 구성할 수도 있어, 번거로운 복사-붙여넣기 없이도 표준화된 작업 절차를 일관되게 적용할 수 있습니다.

| 비교 항목 | 도구 (Tools) | 리소스 (Resources) | 프롬프트 (Prompts) |
| :--- | :--- | :--- | :--- |
| **제어 주체 (Driver)** | **AI 모델** (자율적 판단) | **클라이언트 / 사용자** (명시적 선택) | **사용자** (UI 조작을 통한 선택) |
| **부수 효과 (Side Effect)** | **있음** (데이터 변경, 외부 I/O 발생) | **없음** (안전한 읽기 전용 작업) | **없음** (대화 입력 메시지 합성) |
| **시스템 비유** | REST POST/PUT/DELETE, CLI 명령 | REST GET, 정적 파일 시스템, 뷰 | 슬래시(/) 커맨드, 매크로 템플릿 |
| **식별 체계** | 고유 Name + JSON Schema 매개변수 | 고유 URI (`scheme://path`) | 고유 Name + Argument 목록 |
| **컨텍스트 소비 시점** | 모델이 도구 호출 결과를 받았을 때 | 클라이언트가 리소스를 부착했을 때 | 사용자가 템플릿을 실행했을 때 |
| **보안 승인 필요 여부** | **높음** (Human-in-the-Loop 필수 권장) | **낮음** (자동 읽기 허용 가능) | **없음** (단순 프롬프트 구성) |
| **실무 주 용도** | 결제 승인, DB 레코드 변경, 슬랙 발송 | DB 스키마, 최신 로그, API 명세서, 가이드 | 장애 분석 보고서, PR 리뷰, 코드 마이그레이션 |

![프롬프트 템플릿 선택, 리소스 읽기, 도구 호출로 이어지는 MCP 실행 흐름](./images/mcp/mcp-tools-resources-prompts-differences-2.png)

## TypeScript SDK로 세 기둥 구현해 보기

공식 TypeScript SDK(`@modelcontextprotocol/sdk`)를 사용하여 로그 분석 및 이슈 관리를 담당하는 단일 MCP 서버 내에 세 기둥을 어떻게 명확히 분리하여 구현하는지 단계별로 살펴보겠습니다.

이 서버는 세 가지 작업을 제공합니다:
1. **리소스**: 현재 시스템 에러 로그(`logs://system/errors`)를 안전하게 제공
2. **도구**: 분석된 문제를 바탕으로 외부 트래커에 신규 티켓을 등록(`create_jira_issue`)
3. **프롬프트**: 시스템 로그를 점검하고 조치 방안을 도출하는 표준 워크플로(`triage_incident`)

### 1. 서버 초기화 및 프로토콜 핸들러 등록

```typescript
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
  ListToolsRequestSchema,
  CallToolRequestSchema,
  ListPromptsRequestSchema,
  GetPromptRequestSchema,
  ErrorCode,
  McpError,
} from "@modelcontextprotocol/sdk/types.js";

// 서버 인스턴스 생성 및 세 가지 원시 요소 기능(Capabilities) 선언
const server = new Server(
  {
    name: "incident-management-server",
    version: "1.2.0",
  },
  {
    capabilities: {
      resources: {},
      tools: {},
      prompts: {},
    },
  }
);

// 가상의 인메모리 에러 로그 데이터 저장소
const IN_MEMORY_LOGS = [
  { timestamp: "2025-02-15T08:12:10Z", level: "ERROR", message: "Connection timeout to redis-cluster-01:6379" },
  { timestamp: "2025-02-15T08:12:14Z", level: "FATAL", message: "Out of memory in worker-node-4: heap limit exceeded" },
  { timestamp: "2025-02-15T08:14:02Z", level: "WARN",  message: "High latency detected on /api/v1/payments (p99 > 1800ms)" }
];

// ==========================================
// 1. 리소스 (Resources) 계층: 읽기 전용 데이터 노출
// ==========================================

// 노출 가능한 리소스 목록 반환
server.setRequestHandler(ListResourcesRequestSchema, async () => {
  return {
    resources: [
      {
        uri: "logs://system/errors",
        name: "실시간 시스템 에러 로그",
        description: "최근 15분간 클러스터 노드에서 수집된 FATAL/ERROR 로그 원문",
        mimeType: "text/plain",
      },
    ],
  };
});

// 리소스 내용 읽기 요청 처리
server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  const { uri } = request.params;

  if (uri === "logs://system/errors") {
    const formattedLogs = IN_MEMORY_LOGS
      .map((l) => `[${l.timestamp}] [${l.level}] ${l.message}`)
      .join("\n");

    return {
      contents: [
        {
          uri: "logs://system/errors",
          mimeType: "text/plain",
          text: formattedLogs,
        },
      ],
    };
  }

  throw new McpError(ErrorCode.InvalidRequest, `요청한 URI를 찾을 수 없습니다: ${uri}`);
});

// ==========================================
// 2. 도구 (Tools) 계층: 부수 효과가 있는 작업 처리
// ==========================================

// 모델이 호출할 수 있는 도구 목록 및 JSON Schema 선언
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "create_jira_issue",
        description: "장애 또는 버그를 추적 시스템(Jira)에 공식 티켓으로 생성합니다. 반드시 요약과 심각도를 명시해야 합니다.",
        inputSchema: {
          type: "object",
          properties: {
            projectKey: {
              type: "string",
              description: "대상 프로젝트 키 (예: OPS, CORE, PLAT)",
            },
            summary: {
              type: "string",
              description: "티켓 제목 (명확하고 간결한 장애 요약)",
            },
            severity: {
              type: "string",
              enum: ["CRITICAL", "HIGH", "MEDIUM", "LOW"],
              description: "장애 영향도 등급",
            },
            stackTrace: {
              type: "string",
              description: "선택적 스택 트레이스 또는 관련 로그 조각",
            },
          },
          required: ["projectKey", "summary", "severity"],
        },
      },
    ],
  };
});

// 도구 실행 핸들러
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  if (name === "create_jira_issue") {
    if (!args || typeof args !== "object") {
      throw new McpError(ErrorCode.InvalidParams, "유효하지 않은 도구 매개변수입니다.");
    }

    const { projectKey, summary, severity, stackTrace } = args as {
      projectKey: string;
      summary: string;
      severity: string;
      stackTrace?: string;
    };

    // 실무 환경: 실제 외부 이슈 트래커 REST API 연동 및 네트워크 호출
    // 부수 효과(External State Mutation) 발생
    const generatedIssueKey = `${projectKey}-${Math.floor(1000 + Math.random() * 9000)}`;
    const resultLog = `[생성 완료] 키: ${generatedIssueKey}, 심각도: ${severity}, 제목: "${summary}"` +
                      (stackTrace ? ` (로그 부착 완료)` : "");

    return {
      content: [
        {
          type: "text",
          text: resultLog,
        },
      ],
    };
  }

  throw new McpError(ErrorCode.MethodNotFound, `지원하지 않는 도구 이름입니다: ${name}`);
});

// ==========================================
// 3. 프롬프트 (Prompts) 계층: 사람이 선택하는 표준 작업 절차
// ==========================================

// 사용자가 UI에서 선택 가능한 프롬프트 목록 반환
server.setRequestHandler(ListPromptsRequestSchema, async () => {
  return {
    prompts: [
      {
        name: "triage_incident",
        description: "시스템 로그를 검토하고 근본 원인을 분석한 후, 필요 시 조치 티켓 생성을 안내하는 표준 인시던트 워크플로",
        arguments: [
          {
            name: "serviceContext",
            description: "집중적으로 점검할 서비스 도메인 (예: payment, auth, cluster)",
            required: true,
          },
        ],
      },
    ],
  };
});

// 프롬프트 실행 시 LLM에 주입될 정형화된 메시지 구조 생성
server.setRequestHandler(GetPromptRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  if (name === "triage_incident") {
    const service = args?.serviceContext ?? "미지정 도메인";

    return {
      description: `[${service}] 인시던트 표준 분석 워크플로`,
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: [
              `당신은 사이트 신뢰성 엔지니어(SRE) 인시던트 지휘관입니다.`,
              `현재 점검 대상 도메인은 [${service}]입니다.`,
              ``,
              `[수행 지침]`,
              `1. 'logs://system/errors' 리소스를 참조하여 장애 패턴을 시간순으로 파악하세요.`,
              `2. 시스템에 치명적인 영향을 주는 에러를 선별하고 단기 완화책을 제시하세요.`,
              `3. 티켓 발행이 필요한 레벨(CRITICAL/HIGH)의 장애로 판정되면 'create_jira_issue' 도구를 호출해 보고 티켓을 생성하세요.`,
              `4. 최종 보고서는 '원인 요약', '영향 범위', '실행된 조치'의 세 개 섹션으로 마크다운 포맷팅하세요.`
            ].join("\n"),
          },
        },
      ],
    };
  }

  throw new McpError(ErrorCode.InvalidRequest, `등록되지 않은 프롬프트입니다: ${name}`);
});

// 표준 입출력(stdio) 전송 계층 연결
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Incident Management MCP Server is running on stdio");
}

main().catch((error) => {
  console.error("Server execution error:", error);
  process.exit(1);
});
```

### 2. 프로토콜 레벨(JSON-RPC 2.0) 메시지 흐름 살펴보기

클라이언트와 서버가 stdio 전송 계층 위에서 실제로 교환하는 표준 JSON-RPC 2.0 와이어 포맷을 비교하면 세 기둥의 차이가 더 뚜렷해집니다.

#### 리소스 읽기 요청 (클라이언트가 직접 읽기 호출)
```json
// Client -> Server
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "resources/read",
  "params": {
    "uri": "logs://system/errors"
  }
}

// Server -> Client
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "contents": [
      {
        "uri": "logs://system/errors",
        "mimeType": "text/plain",
        "text": "[2025-02-15T08:12:10Z] [ERROR] Connection timeout to redis-cluster-01:6379\n[2025-02-15T08:12:14Z] [FATAL] Out of memory in worker-node-4: heap limit exceeded"
      }
    ]
  }
}
```

#### 도구 실행 요청 (모델이 판단하여 파라미터를 넘기며 호출)
```json
// Client(on behalf of LLM) -> Server
{
  "jsonrpc": "2.0",
  "id": 2,
  "method": "tools/call",
  "params": {
    "name": "create_jira_issue",
    "arguments": {
      "projectKey": "OPS",
      "summary": "Worker Node 4 OOM Crash and Redis Connection Timeout",
      "severity": "CRITICAL",
      "stackTrace": "Out of memory in worker-node-4: heap limit exceeded"
    }
  }
}

// Server -> Client
{
  "jsonrpc": "2.0",
  "id": 2,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "[생성 완료] 키: OPS-7821, 심각도: CRITICAL, 제목: \"Worker Node 4 OOM Crash and Redis Connection Timeout\" (로그 부착 완료)"
      }
    ]
  }
}
```

### 3. 클라이언트(Claude Desktop 등) 환경 설정 연동 예시

작성한 MCP 서버는 클라이언트 설정 파일(`claude_desktop_config.json`)을 통해 등록할 수 있습니다.

```json
{
  "mcpServers": {
    "incident-manager": {
      "command": "node",
      "args": ["/Users/developer/mcp-servers/dist/index.js"],
      "env": {
        "NODE_ENV": "production"
      }
    }
  }
}
```

이 설정을 등록하고 클라이언트를 실행하면,
- 입력창 왼쪽의 클립(첨부) 아이콘에 `실시간 시스템 에러 로그` 리소스가 나타나 사용자가 클릭 한 번으로 프롬프트에 추가할 수 있습니다.
- 프롬프트 팝업(슬래시 메뉴)에 `triage_incident` 항목이 생성되어 인시던트 분석 템플릿을 호출할 수 있습니다.
- 대화 중 모델이 티켓 생성이 필요하다고 판단하면 사용자 화면에 `create_jira_issue` 실행 승인 확인 패널이 렌더링됩니다.

## 여기서 많이 막힌다: 실무 설계 함정

서버를 구현할 때 이론과 실무 사이의 간극으로 인해 자주 맞닥뜨리는 대표적인 5대 설계 안티패턴과 해결책입니다.

### 1. 실시간 가변 검색 기능을 리소스로 만들려는 시도

**[함정]**
"사용자 검색은 읽기 작업이니까 무조건 리소스여야 한다"는 고정관념에 사로잡혀 검색 기능을 리소스 템플릿으로 설계하는 경우입니다.

```typescript
// 잘못된 설계: 자유 검색 키워드를 URI 템플릿으로 강제
{
  uriTemplate: "search://logs{?query,startDate,endDate,page,size,filterLevel}"
}
```

**[발생하는 문제]**
- URI 템플릿 문법(RFC 6570)은 단순 경로 매핑에는 적합하지만, 다중 필터나 불규칙한 텍스트 쿼리를 처리할 때 인코딩 이슈가 빈번합니다.
- 무엇보다 LLM은 URI 문자열을 자유자재로 합성하는 데 취약합니다. 모델이 `%20`이나 `&` 구분자를 잘못 인코딩하거나 필수 쿼리 키를 누락하여 `Invalid URI` 예외가 발생할 확률이 40% 이상 치솟습니다.

**[실무 가이드]**
조회(Read) 목적이더라도 **사용자의 입력값에 따라 유동적인 인자 검증이 필요하거나 검색 키워드가 가변적인 작업은 과감하게 도구(Tool)로 설계**해야 합니다. 도구의 JSON Schema는 각 매개변수의 타입, 기본값, 열거형(Enum)을 명확하게 LLM에 강제할 수 있어 파라미터 생성 성공률이 월등히 높습니다.

| 기준 | 리소스 (Resources) | 도구 (Tools) |
| :--- | :--- | :--- |
| **경로 식별성** | 경로가 사전에 정적으로 고정됨 (`logs/today`) | 동적 필터 조합이 필요함 (`q=timeout&limit=10`) |
| **매개변수 복잡도** | 단순 ID 기반 (`users/{userId}`) | 다중 조건 검색, 복합 객체 매개변수 |
| **호출 성공률** | URI 문법 오류 위험 있음 | JSON Schema 유효성 검증으로 높은 안정성 |

### 2. 도구 설명(Description)에 프롬프트 역할을 전부 떠넘기기

**[함정]**
도구 정의의 `description` 필드에 모델의 행동 수칙, 포맷팅 규칙, 역할극(Persona)까지 전부 작성해 넣는 경우입니다.

```typescript
// 잘못된 도구 설명 예시 (설명 비대화)
{
  name: "run_db_query",
  description: `SQL 쿼리를 실행합니다.
  [반드시 지켜야 할 사항]
  1. 실행 전에 사용자에게 테이블명을 고지하고 구두 확인을 받으세요.
  2. SELECT 문만 허용되며 DROP, DELETE는 엄격히 금지됩니다.
  3. 결과는 반드시 마크다운 표로 깔끔하게 정리하고 한국어로 컬럼명을 설명하세요.
  4. 쿼리 성능이 낮아 보이면 EXPLAIN 결과를 추가로 첨부해 보고하세요.`
}
```

**[발생하는 문제]**
- **토큰 누출(Token Bloat)**: `run_db_query` 도구의 설명이 500토큰을 차지한다면, 사용자가 "오늘 날씨 어때?" 같은 무관한 대화를 나눌 때도 매 요청마다 500토큰이 시스템 프롬프트로 소비됩니다.
- **제약 위반**: 모델은 도구 설명에 적힌 긴 지침보다 시스템 메시지나 사용자 프롬프트에 위치한 지침을 훨씬 더 높은 가중치로 따릅니다. 도구 설명에 적힌 "마크다운 표로 정리하라"는 지침은 쉽게 무시됩니다.

**[실무 가이드]**
- 도구의 `description`은 오직 **"이 도구가 어떤 입력을 받아 무엇을 반환하는가(What it does)"**에만 집중하여 1~2문장으로 간결하게 작성합니다.
- "어떻게 행동하고 결과를 어떤 서식으로 출력할 것인가(How to behave)"는 **프롬프트(Prompts)**의 지침 본문이나 클라이언트 시스템 프롬프트로 이관해야 합니다.

### 3. 리소스의 크기 제어 실패와 컨텍스트 오버플로

**[함정]**
"부수 효과가 없으니 안전하다"고 판단하여 수십 메가바이트(MB)에 달하는 프로덕션 서버 로그 원문 파일이나 거대한 DB 덤프를 단일 리소스로 그대로 반환하는 경우입니다.

```typescript
// 위험한 리소스 핸들러
server.setRequestHandler(ReadResourceRequestSchema, async () => {
  const hugeLogFile = await fs.readFile("/var/log/nginx/access.log", "utf-8"); // 45MB 크기
  return {
    contents: [{ uri: "file:///nginx/access.log", text: hugeLogFile }]
  };
});
```

**[발생하는 문제]**
- 최신 LLM의 컨텍스트 윈도우가 128K~200K 토큰으로 확장되었더라도, 45MB 텍스트(약 1,000만 토큰)를 주입하는 즉시 API의 최대 입력 한도를 초과하여 `context_length_exceeded` 에러와 함께 세션이 즉각 중단됩니다.
- 한도 내에 들어가더라도 컨텍스트가 지나치게 비대해지면 모델의 정보 검색 정확도가 떨어지는 "Lost in the Middle" 현상이 발생합니다.

**[실무 가이드]**
- 리소스는 기본적으로 **필터링된 최신 요약본이나 슬라이딩 윈도우(최근 100줄 등)** 단위로 노출해야 합니다.
- 전체 데이터셋 탐색이 필요하다면 리소스가 아니라 `offset`, `limit`, `timeRange`를 매개변수로 받는 도구(Tool)로 나누어 설계해야 합니다.

```typescript
// 개선된 리소스 핸들러: 안전한 슬라이스 제공
server.setRequestHandler(ReadResourceRequestSchema, async () => {
  const lines = await readLastNLines("/var/log/nginx/access.log", 200); // 최근 200줄만 제한
  return {
    contents: [
      {
        uri: "file:///nginx/access.log?tail=200",
        mimeType: "text/plain",
        text: lines.join("\n")
      }
    ]
  };
});
```

### 4. 도구의 상태 의존성(Statefulness)과 멱등성 결여

**[함정]**
네트워크 순단이나 모델의 재시도 로직을 고려하지 않고 도구를 설계하는 경우입니다. LLM 에이전트는 도구 실행 결과가 원하는 포맷으로 즉시 돌아오지 않거나 타임아웃이 발생하면 동일한 도구를 연속 2회 이상 호출하는 경향이 있습니다.

만약 `send_billing_invoice` 도구가 멱등성을 보장하지 않는다면, 고객에게 동일한 청구서가 중복 발송되거나 결제가 2회 승인되는 대형 사고로 이어집니다.

**[실무 가이드]**
- 상태를 변경하는 모든 도구는 `idempotencyKey`(고유 트랜잭션 키)를 인자로 받거나, 내부적으로 중복 실행을 방지할 수 있는 방어 로직을 갖추어야 합니다.
- 데이터베이스 수정 도구는 `UPDATE users SET status = 'active'`처럼 멱등적인 갱신을 지향해야 합니다.

### 5. 프롬프트에 동적 인자(Arguments) 유효성 검증 누락

**[함정]**
프롬프트를 정적 문자열로만 취급하여 사용자가 넘긴 필수 인자(`arguments`)가 비어 있거나 잘못되었을 때 적절한 폴백(Fallback)이나 에러 처리를 하지 않는 경우입니다.

```typescript
// 취약한 프롬프트 파라미터 처리
server.setRequestHandler(GetPromptRequestSchema, async (request) => {
  const env = request.params.arguments["targetEnv"]; // targetEnv가 undefined일 수 있음
  return {
    messages: [{ role: "user", content: { type: "text", text: `배포 대상: ${env.toUpperCase()}` } }] // TypeError로 서버 크래시
  };
});
```

**[실무 가이드]**
- 프롬프트 핸들러 진입 시 필수 인자의 존재 유무를 확인하고, 누락된 경우 기본값을 할당하거나 명확한 `McpError(ErrorCode.InvalidParams)`를 반환해야 합니다.

## 정리

MCP 아키텍처의 설계 성공 여부는 **"도구, 리소스, 프롬프트라는 세 가지 레고 블록의 성격을 섞지 않고 얼마나 명확하게 격리했는가"**에 달려 있습니다.

```
                  ┌─────────────────────────────────────────┐
                  │          Model Context Protocol         │
                  └────────────────────┬────────────────────┘
                                       │
         ┌─────────────────────────────┼─────────────────────────────┐
         ▼                             ▼                             ▼
   【 Tools (도구) 】           【 Resources (리소스) 】       【 Prompts (프롬프트) 】
- 주도권: AI 모델              - 주도권: 클라이언트/사용자     - 주도권: 사용자(사람)
- 성격: 실행, 부수 효과        - 성격: 읽기 전용, 멱등성      - 성격: 상호작용 템플릿
- 비유: REST POST / CLI        - 비유: REST GET / 파일        - 비유: 슬래시 커맨드(/)
- 목적: 외부 상태 변경         - 목적: 안전한 컨텍스트 주입   - 목적: 표준 워크플로 시작
```

1. **상태를 바꾸거나 계산이 필요한가요?** $\rightarrow$ **도구(Tool)**로 작성하고, 엄밀한 JSON Schema와 승인 절차를 적용하세요.
2. **모델이 읽어야 할 정적/동적 참조 데이터인가요?** $\rightarrow$ **리소스(Resource)**로 노출하여 불필요한 함수 호출 루프와 컨텍스트 낭비를 차단하세요.
3. **사용자가 반복 수행해야 하는 정형화된 업무 패턴인가요?** $\rightarrow$ **프롬프트(Prompt)**로 패키징하여 팀 내 모든 엔지니어가 동일한 품질로 LLM을 운용할 수 있도록 지원하세요.

세 요소의 경계를 엄격히 지킬 때, 수십 개의 기능이 추가되어도 토큰 낭비가 없고 모델이 오작동하지 않는 견고한 프로덕션급 MCP 서버를 완성할 수 있습니다.

## 참고 자료
- [Model Context Protocol 공식 사양 (Architecture Overview)](https://modelcontextprotocol.io/docs/concepts/architecture)
- [Model Context Protocol 공식 리소스 명세 (Specification - Resources)](https://spec.modelcontextprotocol.io/specification/server/resources/)
- [Model Context Protocol 공식 도구 명세 (Specification - Tools)](https://spec.modelcontextprotocol.io/specification/server/tools/)
- [Model Context Protocol 공식 프롬프트 명세 (Specification - Prompts)](https://spec.modelcontextprotocol.io/specification/server/prompts/)
- [Model Context Protocol TypeScript SDK 저장소](https://github.com/modelcontextprotocol/typescript-sdk)
- [Anthropic MCP 소개 블로그 포스트](https://www.anthropic.com/news/model-context-protocol)
