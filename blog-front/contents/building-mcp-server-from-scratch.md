---
date: '2026-12-06'
title: '내 컴퓨터의 도구를 AI에 연결하는 MCP 서버 직접 만들기'
categories: ['AI', 'MCP']
summary: '코드 몇 줄로 AI에 내 도구 쥐여주기'
thumbnail: './images/mcp/building-mcp-server-from-scratch.png'
comments: true
---
# 내 컴퓨터의 도구를 AI에 연결하는 MCP 서버 직접 만들기

> 복잡한 프레임워크 없이 TypeScript 공식 SDK로 내 로컬 시스템의 데이터와 기능을 AI 모델에 안전하게 연결하는 방법을 알아봅니다.

## 30초 요약
- **무엇인가요**: 모델 컨텍스트 프로토콜(MCP, Model Context Protocol)은 LLM 호스트와 외부 도구·데이터를 표준 규격으로 잇는 개방형 프로토콜입니다.
- **왜 필요한가요**: AI가 내 컴퓨터의 로컬 파일, 내부 데이터베이스, 맞춤형 스크립트를 직접 읽고 실행할 수 있도록 정형화된 길을 열어줍니다.
- **언제 쓰나요**: 사내 데이터 조회기, 로컬 개발 보조 도구, 파일 시스템 조작기처럼 AI에게 맞춤형 권한을 부여하고 싶을 때 직접 만듭니다.

---

## MCP 서버는 정확히 어떤 일을 하는 프로그램일까

대규모 언어 모델(LLM, Large Language Model)은 본질적으로 텍스트를 예측하는 두뇌에 가깝습니다. 스스로 파일을 읽거나, 웹 API를 호출하거나, 데이터베이스 쿼리를 날리는 손발을 가지고 있지 않습니다.

기존에는 모델에게 손발을 달아주기 위해 서비스마다 각자의 방식으로 '함수 호출(Function Calling)' 스키마를 정의했습니다. 하지만 OpenAI 전용으로 만든 도구 코드는 Anthropic Claude나 오픈소스 로컬 LLM 클라이언트에서 재사용하기 어려웠고, 새로운 도구를 붙일 때마다 클라이언트 애플리케이션 코드를 일일이 수정해야 했습니다. 모델과 도구가 $M \times N$ 형태로 강하게 결합하는 구조적 한계가 존재했습니다.

![기존 전용 API 연동 방식과 MCP 표준 프로토콜 비교](./images/mcp/building-mcp-server-from-scratch-2.png)

MCP(Model Context Protocol)는 이 파편화 문제를 해결하기 위해 등장한 개방형 표준 규약입니다. 웹 브라우저가 HTTP라는 단일 프로토콜을 통해 전 세계의 어떤 웹 서버와도 자유롭게 통신하듯, AI 애플리케이션(MCP 클라이언트)은 MCP 규격을 통해 어떤 MCP 서버와도 일관된 방식으로 대화합니다. 여기서 MCP 서버는 **내 로컬 시스템이나 사내 인프라의 기능을 외부에 도구(Tools), 리소스(Resources), 프롬프트(Prompts) 형태로 노출하는 경량 프로세스**입니다.

기존 Function Calling 아키텍처와 MCP 표준 아키텍처를 비교하면 다음과 같습니다.

| 비교 항목 | 기존 커스텀 Function Calling | 표준 MCP(Model Context Protocol) |
|---|---|---|
| **결합도** | 모델 제공사(OpenAI, Anthropic 등) SDK에 종속 | 모델 및 호스트와 완전히 분리된 클라이언트-서버 구조 |
| **통신 방식** | 애플리케이션 내부 인메모리 함수 바인딩 | OS 파이프(`stdio`) 또는 네트워크(`HTTP with SSE`) 통신 |
| **재사용성** | 앱 A에서 짠 도구를 앱 B에서 쓰려면 코드 재작성 필요 | 하나의 MCP 서버를 Claude Desktop, Cursor, CLI 등에 즉시 공유 |
| **권한 경계** | 메인 애플리케이션 권한 내에서 함께 실행 | 격리된 별도 프로세스로 동작하여 시스템 권한 분리 가능 |
| **상태 관리** | 호스트 코드 내에서 직접 인메모리 상태를 유지 | 프로토콜 생명주기 내에서 서버가 독자적으로 상태를 캡슐화 |

MCP 서버는 크게 두 가지 전송 계층(Transport Layer)을 지원합니다.
1. **표준 입출력(`stdio`)**: 클라이언트가 서버 프로세스를 로컬 자식 프로세스(`child_process`)로 직접 스폰하여 파이프로 묶습니다. 별도 네트워크 포트를 열지 않아 보안상 가장 안전하며, 로컬 환경 도구에 권장됩니다.
2. **서버 전송 이벤트(`SSE`, Server-Sent Events)**: HTTP POST와 SSE 스트림을 결합하여 원격 네트워크에 떠 있는 서버와 통신합니다. 중앙 집중형 사내 인프라나 클라우드 기반 도구를 노출할 때 적합합니다.

서버가 구동되면 대기 상태에 들어갑니다. AI 클라이언트가 "지금 쓸 수 있는 도구가 무엇이 있나요?"라고 물으면 서버는 도구 이름, 설명, 매개변수 입력 규격(JSON Schema)을 전달합니다. AI가 사용자 입력을 분석해 "이 인자 값으로 A 도구를 실행해 줘"라고 요청하면, 서버는 실제 내부 함수 코드를 실행한 뒤 그 결과를 정형화된 JSON-RPC 응답으로 돌려줍니다.

---

## 클라이언트와 서버는 어떤 언어로 대화할까

MCP 통신의 핵심은 **JSON-RPC 2.0** 표준입니다. 복잡한 바이너리 직렬화나 독점 프로토콜 대신, 사람이 읽을 수 있는 텍스트 기반 JSON-RPC 페이로드를 주고받습니다. 네트워크 소켓을 열지 않고도 운영체제의 기본 파이프인 **표준 입력(stdin)**과 **표준 출력(stdout)**만으로 완벽하게 동작합니다.

![MCP 클라이언트와 서버의 stdio 통신 흐름도](./images/mcp/building-mcp-server-from-scratch-1.png)

클라이언트와 서버가 연결된 후 주고받는 실제 JSON-RPC 2.0 메시지 흐름을 단계별 페이로드로 살펴보면 아래와 같습니다.

### 1단계: 초기화 핸드셰이크 (`initialize`)
클라이언트가 서버 프로세스를 실행하자마자 가장 먼저 전송하는 요청입니다. 자신이 지원하는 프로토콜 버전과 클라이언트 정보를 전달합니다.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "initialize",
  "params": {
    "protocolVersion": "2024-11-05",
    "capabilities": {
      "roots": { "listChanged": true },
      "sampling": {}
    },
    "clientInfo": {
      "name": "claude-desktop",
      "version": "0.7.8"
    }
  }
}
```

서버는 자신이 지원하는 프로토콜 버전과 서버 역량(capabilities: tools, resources, prompts)을 명시하여 응답합니다.

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "protocolVersion": "2024-11-05",
    "capabilities": {
      "tools": { "listChanged": false },
      "resources": { "subscribe": false, "listChanged": false }
    },
    "serverInfo": {
      "name": "mcp-memo-server",
      "version": "1.0.0"
    }
  }
}
```

서버 응답을 확인한 클라이언트는 `notifications/initialized` 알림을 전송하여 핸드셰이크를 최종 완료합니다.

### 2단계: 도구 목록 조회 (`tools/list`)
클라이언트가 현재 서버가 제공하는 도구의 목록과 각 도구의 호출 스키마를 요청합니다.

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "method": "tools/list",
  "params": {}
}
```

서버는 각 도구의 이름, 설명, JSON Schema 형식의 `inputSchema`를 담아 반환합니다. 이 설명문(description)과 스키마 텍스트가 모델 프롬프트의 컨텍스트로 주입되어 모델이 도구 선택 여부를 결정하는 기준이 됩니다.

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "result": {
    "tools": [
      {
        "name": "add_memo",
        "description": "새로운 메모를 로컬 디바이스에 파일로 저장합니다.",
        "inputSchema": {
          "type": "object",
          "properties": {
            "title": { "type": "string", "description": "메모 제목" },
            "content": { "type": "string", "description": "메모 본문 내용" }
          },
          "required": ["title", "content"]
        }
      }
    ]
  }
}
```

### 3단계: 도구 실행 요청 (`tools/call`) 및 결과 반환
사용자의 자연어 프롬프트를 분석한 AI 모델이 도구를 호출하기로 판단하면, 클라이언트는 서버로 `tools/call` 요청을 보냅니다.

```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "method": "tools/call",
  "params": {
    "name": "add_memo",
    "arguments": {
      "title": "2025_스프린트계획",
      "content": "백로그 우선순위 검토 및 배포 파이프라인 정리"
    }
  }
}
```

서버는 해당 작업을 수행하고 결과 텍스트나 바이너리 데이터를 `content` 배열에 담아 응답합니다.

```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "메모가 성공적으로 저장되었습니다: 2025_스프린트계획.txt"
      }
    ],
    "isError": false
  }
}
```

표준 입출력 전송 환경에서 이 모든 JSON 문자열은 **한 줄에 하나의 완성된 JSON 객체(Newline-Delimited JSON)** 형태로 `\n` 문자로 구분되어 파이프를 통과합니다.

---

## 직접 만들기: TypeScript로 첫 MCP 서버 구현하기

간단하면서도 실무 요구사항(보안 검증, 에러 처리, 스키마 검증)을 충실히 반영한 로컬 메모 관리 서버 `mcp-memo-server`를 구축해 보겠습니다.

### 1. 프로젝트 초기화 및 의존성 설치

프로젝트 디렉터리를 만들고 공식 MCP TypeScript SDK와 런타임 타입 검증 라이브러리인 `zod`를 설치합니다.

```bash
mkdir mcp-memo-server
cd mcp-memo-server
npm init -y
npm install @modelcontextprotocol/sdk zod
npm install --save-dev typescript @types/node tsx
```

`package.json`에 `"type": "module"`을 명시해야 최신 SDK의 ECMAScript Modules(ESM) 구문을 컴파일 및 런타임 단계에서 정상적으로 처리할 수 있습니다.

```json
{
  "name": "mcp-memo-server",
  "version": "1.0.0",
  "type": "module",
  "main": "dist/index.js",
  "scripts": {
    "build": "tsc",
    "start": "node dist/index.js",
    "dev": "tsx src/index.ts"
  },
  "dependencies": {
    "@modelcontextprotocol/sdk": "^1.6.1",
    "zod": "^3.24.2"
  },
  "devDependencies": {
    "@types/node": "^22.13.4",
    "tsx": "^4.19.3",
    "typescript": "^5.7.3"
  }
}
```

프로젝트 루트에 `tsconfig.json`을 작성합니다. NodeNext 모듈 해석 방식을 적용합니다.

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true
  },
  "include": ["src/**/*"]
}
```

### 2. 서버 코드 작성

`src/index.ts` 파일을 생성합니다. 공식 SDK의 저수준(low-level) Server 인터페이스를 사용하여 프로토콜의 작동 원리를 직관적으로 파악할 수 있도록 구현합니다. 경로 순회 방어, 페이로드 용량 제한, Zod 스키마 검증을 모두 포함합니다.

```typescript
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
  McpError,
  ErrorCode,
} from "@modelcontextprotocol/sdk/types.js";
import { promises as fs } from "fs";
import path from "path";
import os from "os";
import { z } from "zod";

// 메모 파일이 저장될 격리된 디렉터리
const BASE_MEMO_DIR = path.resolve(os.homedir(), ".mcp-memos");
const MAX_MEMO_BYTES = 1024 * 1024; // 1MB 크기 제한

// 디렉터리 접근 안전성 검증 (Path Traversal 방어)
function getSafeFilePath(fileName: string): string {
  // 영문, 숫자, 한글, 밑줄, 하이픈만 허용
  const sanitized = fileName.replace(/[^a-zA-Z0-9가-힣._-]/g, "_");
  const normalized = sanitized.endsWith(".txt") ? sanitized : `${sanitized}.txt`;
  const fullPath = path.resolve(BASE_MEMO_DIR, normalized);

  if (!fullPath.startsWith(BASE_MEMO_DIR + path.sep) && fullPath !== BASE_MEMO_DIR) {
    throw new McpError(
      ErrorCode.InvalidParams,
      "허용되지 않은 파일 경로 접근 시도입니다."
    );
  }
  return fullPath;
}

async function ensureDirectoryExists(): Promise<void> {
  try {
    await fs.mkdir(BASE_MEMO_DIR, { recursive: true });
  } catch (err) {
    console.error("저장소 디렉터리 생성 실패:", err);
    throw err;
  }
}

// Zod를 통한 도구 인자 유효성 검증 스키마
const AddMemoArgsSchema = z.object({
  title: z
    .string()
    .min(1, "제목은 최소 1자 이상이어야 합니다.")
    .max(100, "제목은 100자를 초과할 수 없습니다."),
  content: z
    .string()
    .min(1, "본문 내용은 비어있을 수 없습니다.")
    .max(MAX_MEMO_BYTES, "본문 내용이 1MB 허용 한도를 초과했습니다."),
});

const ReadMemoArgsSchema = z.object({
  title: z.string().min(1, "조회할 메모 제목을 지정해야 합니다."),
});

// 1. 서버 인스턴스 초기화
const server = new Server(
  {
    name: "mcp-memo-server",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
      resources: {},
    },
  }
);

// 2. 도구 목록(Tools List) 핸들러 등록
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "add_memo",
        description: "새로운 텍스트 메모를 로컬 파일 시스템에 저장합니다.",
        inputSchema: {
          type: "object",
          properties: {
            title: {
              type: "string",
              description: "메모 파일의 제목 (확장자 제외 가능)",
            },
            content: {
              type: "string",
              description: "저장할 메모 본문 내용",
            },
          },
          required: ["title", "content"],
        },
      },
      {
        name: "list_memos",
        description: "현재 로컬에 저장된 모든 메모 파일의 목록과 크기를 조회합니다.",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "read_memo",
        description: "지정한 제목의 메모 파일 본문을 읽어옵니다.",
        inputSchema: {
          type: "object",
          properties: {
            title: {
              type: "string",
              description: "읽어올 메모 파일 제목",
            },
          },
          required: ["title"],
        },
      },
    ],
  };
});

// 3. 리소스 목록(Resources List) 핸들러 등록
server.setRequestHandler(ListResourcesRequestSchema, async () => {
  await ensureDirectoryExists();
  const files = await fs.readdir(BASE_MEMO_DIR);
  const txtFiles = files.filter((f) => f.endsWith(".txt"));

  return {
    resources: txtFiles.map((file) => ({
      uri: `memo:///${encodeURIComponent(file)}`,
      name: `메모: ${file}`,
      mimeType: "text/plain",
      description: `로컬에 저장된 메모 파일 (${file})`,
    })),
  };
});

// 리소스 내용 읽기 핸들러
server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  const url = new URL(request.params.uri);
  if (url.protocol !== "memo:") {
    throw new McpError(ErrorCode.InvalidRequest, "지원하지 않는 URI 프로토콜입니다.");
  }

  const fileName = decodeURIComponent(url.pathname.replace(/^\//, ""));
  const targetPath = getSafeFilePath(fileName);

  try {
    const rawContent = await fs.readFile(targetPath, "utf-8");
    return {
      contents: [
        {
          uri: request.params.uri,
          mimeType: "text/plain",
          text: rawContent,
        },
      ],
    };
  } catch (err: any) {
    if (err.code === "ENOENT") {
      throw new McpError(ErrorCode.InvalidRequest, `메모를 찾을 수 없습니다: ${fileName}`);
    }
    throw new McpError(ErrorCode.InternalError, `파일 읽기 실패: ${err.message}`);
  }
});

// 4. 도구 실행(Call Tool) 핸들러 등록
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: rawArgs } = request.params;
  await ensureDirectoryExists();

  switch (name) {
    case "add_memo": {
      const parseResult = AddMemoArgsSchema.safeParse(rawArgs);
      if (!parseResult.success) {
        throw new McpError(
          ErrorCode.InvalidParams,
          `입력 파라미터 유효성 검증 실패: ${parseResult.error.issues.map((i) => i.message).join(", ")}`
        );
      }

      const { title, content } = parseResult.data;
      const targetPath = getSafeFilePath(title);
      await fs.writeFile(targetPath, content, "utf-8");

      return {
        content: [
          {
            type: "text",
            text: `메모가 성공적으로 저장되었습니다: ${path.basename(targetPath)} (크기: ${Buffer.byteLength(content, "utf-8")} bytes)`,
          },
        ],
      };
    }

    case "list_memos": {
      const files = await fs.readdir(BASE_MEMO_DIR);
      const memoFiles = files.filter((f) => f.endsWith(".txt"));

      if (memoFiles.length === 0) {
        return {
          content: [
            {
              type: "text",
              text: "현재 저장소에 저장된 메모가 없습니다.",
            },
          ],
        };
      }

      const fileStats = await Promise.all(
        memoFiles.map(async (file) => {
          const stat = await fs.stat(path.join(BASE_MEMO_DIR, file));
          return `- ${file} (${stat.size} bytes, 최종 수정: ${stat.mtime.toISOString()})`;
        })
      );

      return {
        content: [
          {
            type: "text",
            text: `[총 ${memoFiles.length}개의 메모]\n${fileStats.join("\n")}`,
          },
        ],
      };
    }

    case "read_memo": {
      const parseResult = ReadMemoArgsSchema.safeParse(rawArgs);
      if (!parseResult.success) {
        throw new McpError(
          ErrorCode.InvalidParams,
          `입력 파라미터 오류: ${parseResult.error.issues[0]?.message}`
        );
      }

      const targetPath = getSafeFilePath(parseResult.data.title);

      try {
        const text = await fs.readFile(targetPath, "utf-8");
        return {
          content: [
            {
              type: "text",
              text: `=== [${path.basename(targetPath)}] ===\n\n${text}`,
            },
          ],
        };
      } catch (err: any) {
        if (err.code === "ENOENT") {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text: `오류: '${parseResult.data.title}' 메모 파일을 찾을 수 없습니다.`,
              },
            ],
          };
        }
        throw new McpError(ErrorCode.InternalError, `파일 읽기 중 오류 발생: ${err.message}`);
      }
    }

    default:
      throw new McpError(ErrorCode.MethodNotFound, `존재하지 않는 도구입니다: ${name}`);
  }
});

// 5. stdio 전송 계층 연결 및 시작
async function run(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // 중요: stdio 모드에서는 stdout에 어떤 일반 로그도 출력해서는 안 됩니다.
  console.error(`[INFO] MCP Memo Server가 stdio 전송 모드로 성공적으로 실행되었습니다. (PID: ${process.pid})`);
  console.error(`[INFO] 메모 저장 경로: ${BASE_MEMO_DIR}`);
}

run().catch((error) => {
  console.error("[FATAL] 서버 실행 중 치명적 오류 발생:", error);
  process.exit(1);
});
```

작성이 완료되면 TypeScript 컴파일을 수행합니다.

```bash
npm run build
```

빌드가 완료되면 `dist/index.js`가 생성됩니다.

---

## 내 클라이언트에 서버 연결하기

구현한 MCP 서버를 호스트 애플리케이션에 등록하여 연동을 검증할 차례입니다.

### 1. 전용 인스펙터(Inspector)로 사전 검증하기
호스트 애플리케이션(Claude Desktop 등)에 바로 붙이기 전에, MCP 팀이 공식 제공하는 브라우저 기반 GUI 디버거인 `@modelcontextprotocol/inspector`를 사용해 서버가 프로토콜 규격을 올바르게 준수하는지 먼저 검증하는 것이 좋습니다.

```bash
npx @modelcontextprotocol/inspector node dist/index.js
```

명령을 실행하면 로컬 웹 서버(`http://localhost:5173` 등)가 열립니다. 브라우저에서 Tools 탭을 클릭하여 `list_memos`, `add_memo`가 정상적으로 나열되는지 확인하고, 입력 폼에 직접 값을 넣어 호출 테스트를 진행할 수 있습니다.

### 2. Claude Desktop 설정 파일 구성
Claude Desktop 애플리케이션의 설정 파일 위치는 운영체제에 따라 다음과 같습니다.

- **macOS**: `~/Library/Application Support/Claude/claude_desktop_config.json`
- **Windows**: `%APPDATA%\Claude\claude_desktop_config.json` (실제 경로: `C:\Users\<사용자명>\AppData\Roaming\Claude\claude_desktop_config.json`)
- **Linux**: `~/.config/Claude/claude_desktop_config.json`

설정 파일을 열고 `mcpServers` 블록 안에 우리가 만든 서버 구동 명령을 등록합니다. nvm, fnm 등 노드 버전 관리자를 사용하는 환경에서는 GUI 앱이 `node` 바이너리의 위치를 찾지 못할 수 있으므로, 터미널에서 `which node`(Windows는 `where node`)를 실행하여 확인한 **절대 경로**를 기입하는 것이 안전합니다.

```json
{
  "mcpServers": {
    "local-memo": {
      "command": "/usr/local/bin/node",
      "args": [
        "/Users/username/workspace/mcp-memo-server/dist/index.js"
      ],
      "env": {
        "NODE_ENV": "production"
      }
    }
  }
}
```

Windows 사용자의 경우 백슬래시(`\`)를 이스케이프하거나 슬래시(`/`)를 사용해야 합니다.

```json
{
  "mcpServers": {
    "local-memo": {
      "command": "C:\\Program Files\\nodejs\\node.exe",
      "args": [
        "C:/workspace/mcp-memo-server/dist/index.js"
      ]
    }
  }
}
```

### 3. 연결 확인 및 실제 호출
설정을 저장한 후 Claude Desktop을 완전히 종료하고 다시 실행합니다.
입력창 하단에 망치 아이콘이 표시되며, 아이콘을 클릭했을 때 `local-memo` 서버의 3개 도구(`add_memo`, `list_memos`, `read_memo`)가 로드되어 있으면 연결에 성공한 것입니다.

실제 대화창에 다음과 같이 질의해 봅니다.

> "내일 오전 10시 클라우드 아키텍처 리뷰 회의가 있다는 내용으로 '아키텍처_미팅' 메모를 저장해 줘. 그리고 현재 저장된 모든 메모 목록을 보여줘."

AI는 두 단계로 도구를 실행합니다.
1. `add_memo`를 호출하여 `{ "title": "아키텍처_미팅", "content": "내일 오전 10시 클라우드 아키텍처 리뷰 회의" }` 전달
2. 반환 결과를 수신한 뒤 연이어 `list_memos` 도구를 호출
3. 도구 실행 결과 텍스트를 취합하여 사용자에게 최종 답변을 생성합니다.

---

## 도구, 리소스, 프롬프트는 어떻게 다를까

MCP 명세(Specification)는 서버가 호스트에 제공할 수 있는 기본 개념을 세 가지 프리미티브(Primitives)로 구분합니다. 목적에 맞지 않게 구성하면 모델이 도구를 오작동하거나 컨텍스트 창이 불필요하게 낭비됩니다.

| 구분 | 도구 (Tools) | 리소스 (Resources) | 프롬프트 (Prompts) |
|---|---|---|---|
| **역할 및 정의** | 시스템에 부수 효과(Side Effect)를 일으키는 실행 가능한 함수 | 부수 효과 없이 읽기만 가능한 정적/동적 데이터 소스 | 호스트에 사전 주입하는 구조화된 대화 지침 템플릿 |
| **호출 주체** | **AI 모델이 자율적으로 판단하여 호출** | **사용자 또는 클라이언트 시스템이 선택** | **사용자가 직접 슬래시 커맨드 등으로 명시** |
| **멱등성(Idempotency)**| 비멱등적(파일 쓰기, 메일 발송, DB 변경 등) | 엄격한 멱등성 보장(단순 읽기) | 해당 없음 |
| **인터페이스 식별자** | 도구 고유 문자열 이름 (`add_memo`) | 표준 URI 체계 (`memo:///file.txt`, `file:///logs/app.log`) | 프롬프트 식별자 이름 (`code_review`) |
| **클라이언트 UX** | 도구 호출 승인 팝업, 실행 상태 인디케이터 | 컨텍스트 첨부 파일(클립 아이콘), 데이터 참조 탭 | 슬래시 명령어 팝업 (`/prompt-name`) |

### 프롬프트(Prompts) 등록 예시 코드
서버는 사용자가 손쉽게 사용할 수 있는 템플릿 프롬프트를 호스트에 제공할 수도 있습니다.

```typescript
import {
  ListPromptsRequestSchema,
  GetPromptRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

// 프롬프트 목록 등록
server.setRequestHandler(ListPromptsRequestSchema, async () => {
  return {
    prompts: [
      {
        name: "summarize_memos",
        description: "저장된 특정 메모의 요약 보고서를 작성하는 프롬프트",
        arguments: [
          {
            name: "memoTitle",
            description: "요약할 메모의 파일 제목",
            required: true,
          },
        ],
      },
    ],
  };
});

// 프롬프트 본문 생성 핸들러
server.setRequestHandler(GetPromptRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  if (name === "summarize_memos") {
    const memoTitle = args?.memoTitle || "기본 메모";
    return {
      description: "메모 요약 프롬프트 실행 결과",
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `다음 메모('${memoTitle}')의 내용을 검토하고, 핵심 실행 과제(Action Items)를 3줄 이내의 불릿 포인트로 요약해 주세요.`,
          },
        },
      ],
    };
  }
  throw new McpError(ErrorCode.MethodNotFound, "알 수 없는 프롬프트입니다.");
});
```

---

## 여기서 많이 막힌다

MCP 서버를 구현하고 운영 환경에 배포할 때 가장 자주 마주치는 대표적인 4가지 함정과 해결책입니다.

### 1. `console.log()` 사용으로 인한 프로토콜 오염
가장 빈번하게 발생하는 장애입니다. stdio 전송 방식에서 서버 프로세스의 `stdout`은 클라이언트와 JSON-RPC 프로토콜을 파싱하는 통신 파이프 자체입니다.

```typescript
// [위험] 이 코드가 실행되는 순간 stdio 파이프가 오염됩니다.
console.log("현재 메모를 조회하는 중입니다...", query);
```

이 로그가 한 줄 출력되는 순간, 클라이언트의 JSON 파서는 `{ "jsonrpc": "2.0"...` 대신 `현재 메모를 조회...`라는 비표준 평문을 수신하게 되어 `JSON.parse` 구문 에러를 일으키고 연결을 강제로 끊어버립니다.

- **해결책**:
  디버깅 및 상태 출력 로그는 무조건 **`console.error()`**로만 출력해야 합니다. 클라이언트는 하위 프로세스의 `stderr` 스트림을 프로토콜과 완전히 분리하여 자체 로컬 디버그 로그 파일에 안전하게 적재합니다. 서드파티 라이브러리가 내부적으로 `stdout`을 쓰지 않는지 확인하는 것도 중요합니다.

```typescript
// [안전] 표준 에러 스트림을 사용한 로깅
console.error(`[DEBUG ${new Date().toISOString()}] 도구 실행 파라미터:`, JSON.stringify(rawArgs));
```

### 2. 인자 검증 부재로 인한 런타임 붕괴
LLM은 뛰어난 추론 능력을 가졌지만, 생성하는 JSON의 타입 정밀도를 100% 보장하지는 않습니다. 필수 인자를 `null`로 보내거나, 정수가 와야 하는 위치에 `"123"` 문자열을 전달하거나, 정의되지 않은 추가 속성을 함께 넘기는 일이 흔합니다.

```typescript
// [취약] 모델이 넘겨준 값을 그대로 신뢰하는 경우
const title = args.title; 
const length = title.length; // title이 undefined인 경우 런타임 Crash 발생
```

- **해결책**:
  핸들러 초입에서 Zod 스키마를 통해 방어적으로 파싱하고, 검증 실패 시 표준 규격에 맞게 `McpError(ErrorCode.InvalidParams, ...)`를 명시적으로 던져야 합니다. 호스트는 이 에러 메시지를 모델에게 다시 전달하여 파라미터를 교정해 재호출할 수 있도록 유도합니다.

### 3. 경로 순회(Path Traversal) 공격에 노출된 취약점
MCP 도구는 호스트 프로세스를 실행한 사용자의 운영체제 권한으로 파일 시스템에 접근합니다. 모델이 악의적이거나 탈옥(Jailbreak) 프롬프트에 유도되었을 때 다음과 같은 파라미터를 생성할 수 있습니다.

```json
{
  "name": "read_memo",
  "arguments": {
    "title": "../../../../../etc/passwd"
  }
}
```

단순히 `path.join(BASE_DIR, title)`만 사용할 경우 상위 디렉터리 기호(`..`)가 해석되어 격리 구역 외부의 중요 시스템 파일이 모델 컨텍스트로 유출될 수 있습니다.

```typescript
// [취약한 코드]
const targetPath = path.join(BASE_MEMO_DIR, args.title + ".txt");
const content = await fs.readFile(targetPath, "utf-8"); // 시스템 파일 노출 위험

// [안전한 방어 코드]
function validateSafePath(baseDir: string, userPath: string): string {
  // 1. 순수 파일명만 추출하거나 허용된 문자열 패턴으로 정제
  const sanitized = path.basename(userPath).replace(/[^a-zA-Z0-9가-힣._-]/g, "_");
  // 2. 절대 경로로 해결
  const resolvedPath = path.resolve(baseDir, sanitized);
  
  // 3. 대상 경로가 반드시 기준 디렉터리 내부인지 철저히 검사
  if (!resolvedPath.startsWith(baseDir + path.sep)) {
    throw new McpError(ErrorCode.InvalidParams, "허용되지 않은 파일 접근 경로입니다.");
  }
  return resolvedPath;
}
```

### 4. 도구 실행 지연 시간과 타임아웃
대부분의 MCP 클라이언트는 도구 호출 요청(`tools/call`)을 전송한 후 응답이 올 때까지 타임아웃 타이머를 동작시킵니다. (Claude Desktop의 경우 약 60초 내외). 도구 로직 내부에서 30초 이상 걸리는 무거운 외부 API 통신이나 대용량 파일 IO를 동기식으로 블로킹하면 클라이언트 측에서 타임아웃 예외를 발생시키며 세션이 중단됩니다.

- **해결책**:
  대량 작업의 경우 비동기 잡(Job) ID를 즉시 반환하고, 작업 상태를 주기적으로 조회할 수 있는 폴링(polling)용 도구(`check_job_status`)를 별도로 분리하여 설계해야 합니다.

---

## 정리

1. **MCP는 표준 연결 규약입니다**: 모델이나 플랫폼마다 달랐던 도구 연동 규격을 통일하여, 서버 하나를 작성하면 Claude Desktop, IDE, 독자 구축 에이전트 등 다양한 AI 호스트 애플리케이션에서 수정 없이 재사용할 수 있습니다.
2. **stdio 통신 규약을 엄격히 지켜야 합니다**: 기본 전송 방식은 프로세스 파이프(`stdin`/`stdout`)를 기반으로 하므로, `stdout`에는 오직 올바른 JSON-RPC 2.0 프레임만 실려야 하며 개발자용 디버깅 로그는 반드시 `stderr`로 분리해야 합니다.
3. **경계와 권한을 격리하는 방어적 설계가 필수입니다**: AI가 내 시스템을 제어하는 강력한 권한을 갖는 만큼, 입력 스키마 검증(Zod)과 경로 순회 방지, 예외 코드 규격 처리를 철저히 적용해야 시스템 안정성을 담보할 수 있습니다.

---

## 참고 자료

- [Model Context Protocol 공식 문서](https://modelcontextprotocol.io/)
- [MCP TypeScript SDK GitHub 저장소](https://github.com/modelcontextprotocol/typescript-sdk)
- [JSON-RPC 2.0 사양서](https://www.jsonrpc.org/specification)
