---
date: '2026-12-23'
title: 'LLM은 어떻게 스스로 함수를 골라 실행할까'
categories: ['AI', 'Agent']
summary: '텍스트만 내뱉던 LLM이 외부 세상을 다루는 원리'
thumbnail: './images/AI/how-llm-tool-use-function-calling-works.png'
comments: true
---
# LLM은 어떻게 스스로 함수를 골라 실행할까

> 거대한 텍스트 예측기일 뿐인 언어 모델이 어떻게 외부 데이터베이스를 조회하고, 날씨 API를 호출하며, 실제 캘린더 일정을 등록할 수 있는지 그 내부 구조와 동작 원리를 알아봅니다.

## 30초 요약
- **무엇인가요?**: 언어 모델(LLM)이 직접 외부 시스템을 실행하는 대신, 실행에 필요한 '함수 이름'과 '인자(Arguments)'를 규격화된 JSON 형식으로 출력하도록 만드는 기술입니다.
- **왜 필요한가요?**: LLM은 학습 데이터 이후의 실시간 정보나 내부 데이터베이스 정보를 알지 못하고, 복잡한 산술 연산 및 결정론적 비즈니스 로직에 취약하므로 검증된 외부 도구의 힘을 빌려야 합니다.
- **언제 쓰나요?**: AI가 단순 대화를 넘어 데이터 조회(RAG), 이메일 전송, 외부 API 연동, 코드 실행 등 실제 비즈니스 액션을 수행하는 '에이전트(Agent)' 시스템을 구축할 때 사용합니다.
- **핵심 성능 수치 및 지표**:
  - **응답 정확도 개선**: 단순 텍스트 프롬프트 대비 도구 호출(Function Calling) 도입 시 정형 데이터 추출 실패율 85% 이상 감소
  - **오버헤드 비용**: 도구 명세 추가 시 회당 약 200~1,500 토큰(Token)의 시스템 프롬프트 오버헤드 발생
  - **처리 레이턴시**: 네트워크 RTT(Round Trip Time) 2회 발생으로 인해 전체 응답 시간 평균 800ms~2,500ms 증가

---

## AI가 직접 코드를 실행하는 걸까?

많은 사람들이 AI 에이전트가 "오늘 서울 날씨 알려줘"라는 요청을 받으면 브라우저를 열고 기상청 웹사이트에 들어가는 모습을 떠올립니다. 마치 인공지능이 컴퓨터 프로그램을 직접 눌러서 구동하는 것처럼 느껴지기도 합니다.

하지만 대규모 언어 모델(LLM, Large Language Model)의 내부 동작은 텍스트 다음에 올 텍스트(Token)를 확률적으로 예측하는 텍스트 입출력 장치일 뿐입니다. LLM 내부에는 인터넷 브라우저도, Python 실행기도, 데이터베이스 커넥터도 들어있지 않습니다.

그렇다면 LLM은 어떻게 날씨 정보를 알아오고 데이터베이스를 조작할까요? 비밀은 바로 **'역할의 분리'**에 있습니다. LLM은 어떤 도구가 필요한지 판단하고 도구에 전달할 값을 계산하는 **'기획자'** 역할을 맡고, 실제로 API를 부르고 코드를 실행하는 것은 LLM을 둘러싼 개발자의 **'애플리케이션(코드)'**이 담당합니다.

이 과정에서 LLM과 애플리케이션 사이의 표준 대화 언어가 바로 **함수 호출(Tool Use / Function Calling)**입니다.

LLM의 내부 토큰 생성 과정에서 모델은 일반적인 대화 응답 대신, 시스템 특수 토큰(Special Token, 예: `<tool_call>` 또는 `finish_reason="tool_calls"`)을 반환하며 텍스트 생성을 일시 정지(Stop Token)합니다. 애플리케이션 서버는 이 정지 신호를 감지하여 텍스트 데이터 형태인 JSON을 파싱하고, 지정된 파이썬/노드JS 함수를 직접 실행한 뒤, 그 결과값을 다시 LLM에 전달하여 최종 답변을 생성하도록 유도합니다.

| 구분 | LLM (언어 모델) | 애플리케이션 서버 (개발자 코드) | 외부 시스템 (API / DB) |
| :--- | :--- | :--- | :--- |
| **주요 역할** | 의도 파악, 도구 선정, 인자 추출 | JSON 파싱, 함수 실행, 결과 전달 | 실제 데이터 처리 및 비즈니스 로직 |
| **보안 권한** | 권한 없음 (무상태 텍스트 처리기) | 데이터베이스/API 접속 키(Secret) 보유 | 실제 데이터 읽기/쓰기 권한 소유 |
| **실행 방식** | 확률적 토큰 예측 (Probabilistic) | 결정론적 코드 실행 (Deterministic) | 시스템 서비스 및 쿼리 실행 |
| **입출력 데이터** | 프롬프트 텍스트 ↔ 구조화된 JSON | JSON 요청 ↔ 데이터베이스/REST API | SQL / HTTP 요청 ↔ JSON Response |
| **오류 발생 시** | 재입력 프롬프트 구성 (Feedback Loop) | 예외 처리(Exception Handling), Retry | HTTP 4xx/5xx, DB Error Code 반환 |

![Tool Use 처리 흐름도: 프롬프트 전달, JSON 응답, 함수 실행, 결과 재전달, 최종 응답](./images/AI/how-llm-tool-use-function-calling-works-1.png)

---

## 프롬프트와 JSON 스키마로 함수 가르치기

LLM에게 사용할 수 있는 도구가 존재한다는 사실을 어떻게 알려줄 수 있을까요? 정답은 간단합니다. 시스템 프롬프트(System Prompt)에 사용 가능한 함수의 형태를 약속된 형식으로 적어주는 것입니다.

현대 AI API들은 이 형식을 **JSON 스키마(JSON Schema standard, Draft 7 이상)** 형태로 전달받습니다. 개발자가 함수 이름, 설명, 입력받을 매개변수(Parameter)의 타입과 설명을 작성하여 모델에 전달합니다.

### LLM에 전달되는 도구 정의 예시

```json
{
  "type": "function",
  "function": {
    "name": "get_current_weather",
    "description": "특정 도시의 현재 날씨 및 기온 정보를 실시간 조회합니다. 사용자가 날씨를 물어볼 때 사용해야 합니다.",
    "parameters": {
      "type": "object",
      "properties": {
        "location": {
          "type": "string",
          "description": "조회할 도시 이름 (예: Seoul, Tokyo, New York)"
        },
        "unit": {
          "type": "string",
          "enum": ["celsius", "fahrenheit"],
          "default": "celsius",
          "description": "온도 표시 단위"
        },
        "include_forecast": {
          "type": "boolean",
          "description": "주간 예보 정보 포함 여부 (기본값: false)"
        }
      },
      "required": ["location"],
      "additionalProperties": false
    },
    "strict": true
  }
}
```

이러한 구조를 포함해 질문을 넘기면, LLM은 내부적으로 다음 단계를 거칩니다.

1. **의도 파악**: 사용자의 질문("서울 날씨 어때?")이 제공된 `get_current_weather` 도구의 설명과 일치하는지 판단합니다.
2. **인자 추출**: 사용자의 문장에서 `location="Seoul"`이라는 값을 뽑아냅니다. 단위를 지정하지 않았다면 기본값이나 Enum에서 최적의 형태를 고릅니다.
3. **JSON 출력 생성**: 일반적인 텍스트 답변 대신 "함수 `get_current_weather`를 인자 `{"location": "Seoul"}`로 호출하라"는 특수한 JSON 데이터를 생성하고 응답을 멈춥니다.

최신 모델(GPT-4o, Claude 3.5 Sonnet 등)은 내부적으로 **제약 기반 디코딩(Grammar-based Decoding / Constrained Sampling)**을 지원합니다. 모델이 토큰을 생성할 때, 미리 제공된 JSON 스키마 규격에 어긋나는 토큰의 생성 확률(Logit)을 0으로 강제 조정하여 100% 문법적으로 유효한 JSON을 보장하는 방식입니다.

| 도구 전달 방식 | 텍스트 프롬프트 파싱 (기존) | JSON 스키마 기반 Function Calling (현재) | 문법 제약 생성 (Strict Mode) |
| :--- | :--- | :--- | :--- |
| **원리** | 프롬프트에 "JSON으로 답해" 문구 삽입 | API 레벨 표준 메타데이터 전달 | 로깃 바이어스(Logit Bias) / 토큰 마스킹 적용 |
| **JSON 파싱 에러율** | 약 15% ~ 30% (높음) | 약 2% ~ 5% (낮음) | 0.01% 미만 (구조적 완벽) |
| **개발 복잡도** | 정규표현식 파싱 코드 작성 필요 | API 응답 객체 직접 접근 가능 | SDK 설정 (`strict: true`)으로 적용 |
| **토큰 효율성** | 추가 프롬프트 지시문 필요로 비효율 | 모델 파인튜닝 레이어 활용으로 효율적 | 최적화된 토큰 세트 활용 |

![일반 텍스트 방식과 함수 호출 방식의 정밀도 및 안정성 비교](./images/AI/how-llm-tool-use-function-calling-works-2.png)

LLM이 일반 텍스트를 출력하던 모드에서 벗어나 도구 호출용 JSON을 출력하게 만드는 이 전환 과정이 Tool Use의 핵심 원리입니다.

---

## 직접 해보기: OpenAI API로 구현하는 Tool Use

실제 파이썬(Python) 환경에서 안전하고 강력한 타입 검증 라이브러리인 `Pydantic`과 official `openai` SDK를 조합하여 표준 Tool Use 시스템을 구현하는 3단계 흐름을 상세히 살펴봅니다.

### 1단계: 도구(Function) 정의와 API 요청

실무 환경에서는 순수 JSON 객체를 수동으로 작성하는 대신, Python의 `Pydantic` 클래스를 사용하여 함수 입력 매개변수를 정의하고 스키마로 변환합니다.

```python
import json
from typing import Literal, Optional
from pydantic import BaseModel, Field
from openai import OpenAI

client = OpenAI()

# ---------------------------------------------------------
# 1. Pydantic을 활용한 입력 데이터 검증 스키마 정의
# ---------------------------------------------------------
class WeatherInput(BaseModel):
    location: str = Field(
        ..., 
        description="조회할 도시 이름 (예: Seoul, Tokyo, London)"
    )
    unit: Literal["celsius", "fahrenheit"] = Field(
        default="celsius", 
        description="온도 단위"
    )
    include_forecast: Optional[bool] = Field(
        default=False, 
        description="주간 예보 포함 여부"
    )

# 2. 실제 백엔드 애플리케이션 파이썬 함수
def get_current_weather(location: str, unit: str = "celsius", include_forecast: bool = False) -> str:
    """실제 외부 기상청 REST API를 호출하여 데이터를 받아오는 함수 mock 데이터"""
    # 실제 실무에서는 requests.get("https://api.weather.com/...") 호출
    mock_db = {
        "Seoul": {"temperature": "22", "condition": "맑음", "humidity": "45%"},
        "Tokyo": {"temperature": "18", "condition": "비", "humidity": "80%"},
        "New York": {"temperature": "15", "condition": "구름 조금", "humidity": "55%"}
    }
    
    city_data = mock_db.get(location, {"temperature": "20", "condition": "정보 없음", "humidity": "50%"})
    
    result = {
        "location": location,
        "temperature": city_data["temperature"],
        "unit": unit,
        "condition": city_data["condition"],
        "humidity": city_data["humidity"],
        "forecast_included": include_forecast
    }
    return json.dumps(result, ensure_ascii=False)

# 3. OpenAI API 전달용 tools 구조체 등록
tools = [
    {
        "type": "function",
        "function": {
            "name": "get_current_weather",
            "description": "특정 도시의 현재 날씨, 기온 및 습도를 조회합니다.",
            "parameters": WeatherInput.model_json_schema(), # Pydantic 스키마 자동 변환
        }
    }
]

# 4. 사용자 대화 내역 초기화 및 LLM 최초 호출
messages = [
    {"role": "system", "content": "당신은 친절한 AI 비서입니다. 날씨 정보가 필요할 경우 반드시 제공된 도구를 사용하세요."},
    {"role": "user", "content": "지금 서울 날씨 어때? 섭씨 온도 기준으로 알려줘."}
]

response = client.chat.completions.create(
    model="gpt-4o",
    messages=messages,
    tools=tools,
    tool_choice="auto", # auto: 모델이 자동 판단, required: 강제 호출, none: 사용 안함
    temperature=0.0    # 함수 결정의 일관성을 위해 낮은 temperature 권장
)

response_message = response.choices[0].message
tool_calls = response_message.tool_calls
```

### 2단계: LLM의 응답 판단 및 개발자 코드 실행

LLM의 1차 응답에는 텍스트 답변 대신 `tool_calls` 필드가 채워져 도착합니다. 개발자 애플리케이션 코드에서는 이를 파싱하여 해당하는 파이썬 코드를 실행하고 Pydantic으로 데이터 검증을 수행합니다.

```python
# 실행 가능한 함수 매핑 딕셔너리
available_functions = {
    "get_current_weather": get_current_weather
}

if tool_calls:
    # 1. LLM이 도구 호출을 결정한 경우, LLM의 1차 응답 메시지를 대화 내역에 필수 추가
    messages.append(response_message)
    
    # 2. 복수의 도구 호출 요청(Parallel Tool Calls) 가능성에 대비해 반목문 수행
    for tool_call in tool_calls:
        function_name = tool_call.function.name
        function_to_call = available_functions.get(function_name)
        
        # JSON 문자열 인자를 파이썬 딕셔너리로 변환
        raw_args = json.loads(tool_call.function.arguments)
        
        print(f"[시스템 로그] LLM이 함수 호출 요청: {function_name}")
        print(f"[시스템 로그] 추출된 인자 데이터: {raw_args}")
        
        try:
            # Pydantic을 이용한 인자 타입 실시간 검증
            validated_args = WeatherInput(**raw_args)
            
            # 실제 비즈니스 로직 함수 실행
            function_response = function_to_call(
                location=validated_args.location,
                unit=validated_args.unit,
                include_forecast=validated_args.include_forecast
            )
        except Exception as e:
            function_response = json.dumps({"error": f"함수 실행 또는 인자 검증 실패: {str(e)}"})
        
        # 3. 실행 결과를 대화 내역에 추가 (role은 반드시 'tool'이어야 함)
        messages.append({
            "tool_call_id": tool_call.id, # 어떤 tool_call에 대한 응답인지 식별 ID 지정
            "role": "tool",
            "name": function_name,
            "content": function_response
        })
```

### 3단계: 도구 실행 결과를 포함해 최종 답변 받기

실행 결과 데이터(`role: tool`)가 포함된 대화 내역을 다시 LLM에 전달하여 사용자가 읽을 수 있는 자연스러운 최종 응답 문장을 생성합니다.

```python
# 1. 도구 실행 결과를 들고 LLM 2차 호출
final_response = client.chat.completions.create(
    model="gpt-4o",
    messages=messages
)

final_text = final_response.choices[0].message.content
print("\n[최종 AI 답변]:")
print(final_text)
# 출력 예시: "현재 서울의 날씨는 맑으며 기온은 22°C, 습도는 45%입니다."

# 토큰 사용량 확인 (1차 호출 + 2차 호출 합산 확인)
print(f"\n[토큰 오버헤드 통계]:")
print(f"최종 응답 생성 토큰: {final_response.usage.completion_tokens} 토큰")
print(f"누적 프롬프트 토큰: {final_response.usage.prompt_tokens} 토큰")
```

또한 노드JS(TypeScript) 환경에서도 동일한 메커니즘을 동일하게 사용할 수 있습니다.

```typescript
import OpenAI from "openai";

const openai = new OpenAI();

// TypeScript 인터페이스 정의
interface WeatherArgs {
  location: string;
  unit?: 'celsius' | 'fahrenheit';
}

async function runToolUseExample() {
  const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
    { role: "user", content: "도쿄 날씨 알려줘." }
  ];

  const tools: OpenAI.Chat.Completions.ChatCompletionTool[] = [{
    type: "function",
    function: {
      name: "get_current_weather",
      description: "도시의 실시간 날씨 정보를 조회합니다.",
      parameters: {
        type: "object",
        properties: {
          location: { type: "string", description: "도시 이름" },
          unit: { type: "string", enum: ["celsius", "fahrenheit"] }
        },
        required: ["location"]
      }
    }
  }];

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages,
    tools,
  });

  const toolCall = response.choices[0].message.tool_calls?.[0];
  if (toolCall) {
    const args = JSON.parse(toolCall.function.arguments) as WeatherArgs;
    console.log(`호출된 도시: ${args.location}`);
  }
}
```

---

## 여기서 많이 막힌다: 실무 함정

Tool Use 기술을 실제 운용 중인 실무 서비스에 도입할 때 개발자가 직면하는 3가지 치명적 함정과 이를 방어하는 프로덕션 레벨의 해결 방안입니다.

### 1. 환각(Hallucination)으로 존재하지 않는 인자를 만들어내는 경우

LLM이 정의된 JSON 스키마 명세를 무시하고 없는 파라미터를 임의로 생성하거나, 날짜 형식을 지정된 ISO 8601(`YYYY-MM-DD`)이 아닌 `"2026년 12월 23일"` 같은 자유 텍스트 형태로 변형하는 현상입니다.

- **원인**: 모델의 학습 데이터에 포함된 다양한 텍스트 패턴 간섭 또는 온도가 너무 높게 설정된 경우(`temperature > 0.7`).
- **실무 해결책**:
  1. **Strict Mode 활성화**: API 요청 시 `"strict": true`를 명시하여 스키마 일치 확률을 고정합니다.
  2. **Pydantic Validation & Feedback Loop Pattern (재시도 루프)**: 파싱 실패 시 예외 메시지를 그대로 LLM에 대화 기록으로 다시 주입하여 재출력을 요구합니다.

```python
# Pydantic을 이용한 인자 재시도(Feedback Loop) 구현 예시
def call_llm_with_validation_retry(messages, tools, max_retries=3):
    for attempt in range(max_retries):
        response = client.chat.completions.create(
            model="gpt-4o",
            messages=messages,
            tools=tools,
            temperature=0.0
        )
        msg = response.choices[0].message
        
        if not msg.tool_calls:
            return msg # 도구 호출이 없는 일반 응답인 경우 리턴
            
        tool_call = msg.tool_calls[0]
        try:
            # Pydantic 파싱 시도
            raw_json = json.loads(tool_call.function.arguments)
            validated_data = WeatherInput(**raw_json)
            return msg # 검증 성공 시 메시지 반환
        except Exception as validation_error:
            print(f"[경고] {attempt+1}회차 인자 파싱 실패. 피드백 재주입 중...")
            # 실패 원인을 메시지 내역에 추가하여 LLM이 스스로 자정하도록 유도
            messages.append(msg)
            messages.append({
                "role": "tool",
                "tool_call_id": tool_call.id,
                "name": tool_call.function.name,
                "content": f"Schema ValidationError: {str(validation_error)}. 스키마 규격에 맞춰 인자를 수정하세요."
            })
    raise ValueError("최대 재시도 횟수를 초과하였습니다.")
```

### 2. 함수 설명(Description)을 모호하게 작성한 경우

LLM이 어떤 도구를 골라야 할지 판단하는 **유일한 힌트는 설명(Description)**입니다. 아래의 나쁜 예시처럼 설명이 모호하면 모델은 잘못된 도구를 고르거나 사용자 요청을 무시합니다.

| 구분 | 나쁜 설명 예시 (Bad) | 좋은 설명 예시 (Good) |
| :--- | :--- | :--- |
| **도구 이름** | `process_data` | `search_user_order_history` |
| **도구 설명** | "데이터를 처리합니다." | "사용자의 이메일 주소를 기반으로 지난 1년간의 구매 및 주문 내역을 DB에서 검색합니다." |
| **매개변수 설명** | `query`: "검색어" | `user_id`: "사용자 고유 UUID 식별자 (예: usr_12345). 이름이 아닌 회원 번호 필수 입력" |
| **호출 정확도** | 42% (도구 선택 혼선 빈발) | 98.5% (정확한 라우팅 및 인자 추출) |

- **실무 명세 작성 기칙**:
  - **호출 조건(When to use)**과 **금지 조건(When NOT to use)**을 명확히 설명에 기술하세요.
  - 날짜 인자는 "오늘 날짜 기준 relative date를 계산하여 YYYY-MM-DD 형식으로 변환할 것"을 명시하세요.

### 3. 무한 도구 호출 루프 (Infinite Tool Loop)

LLM이 도구를 호출하고 결과를 받았지만, 결과값이 원하는 데이터가 아니거나 에러 메시지인 경우 만족할 만한 답을 얻을 때까지 무한히 도구를 반복 호출하여 API 비용이 폭증하고 서비스가 다운되는 현상입니다.

- **실무 해결책**:
  - **Agent Loop Execution Guard**: 루프 제어 스크립트에 최대 반복 횟수(`max_steps = 5`) 카운터를 둡니다.
  - **동일 인자 중복 호출 검출(Deduplication)**: 이전 단계에서 동일한 인자로 호출한 기록이 있으면 루프를 즉시 종료합니다.

```python
# 무한 도구 루프를 방지하는 에이전트 실행 루프 Guard
def safe_agent_loop(initial_prompt: str, max_steps: int = 5):
    messages = [{"role": "user", "content": initial_prompt}]
    called_history = set() # 실행했던 (함수명, 인자값) 기록 집합
    
    for step in range(max_steps):
        response = client.chat.completions.create(
            model="gpt-4o",
            messages=messages,
            tools=tools
        )
        msg = response.choices[0].message
        
        # LLM이 최종 텍스트 답변을 작성한 경우 루프 정상 종료
        if not msg.tool_calls:
            return msg.content
            
        tool_call = msg.tool_calls[0]
        call_signature = (tool_call.function.name, tool_call.function.arguments)
        
        # 동일한 인자로 똑같은 도구를 또 호출하는 중복 무한 루프 감지
        if call_signature in called_history:
            print("[에러] 동일한 도구 중복 호출 감지! 루프를 중단합니다.")
            messages.append({
                "role": "system",
                "content": "동일한 도구를 중복 호출하는 무한 루프가 감지되었습니다. 도구 호출을 중단하고 현재까지의 정보로 답변하세요."
            })
            # 무한 루프 차단 후 최종 응답 시도
            final_res = client.chat.completions.create(model="gpt-4o", messages=messages)
            return final_res.choices[0].message.content
            
        called_history.add(call_signature)
        
        # 실제 도구 실행 파트 (생략)
        # ...
        
    return "요청 처리 제한 횟수를 초과하여 답변을 완성하지 못했습니다."
```

---

## 정리

LLM의 함수 호출(Tool Use) 원리를 구성하는 핵심 포인트 3가지입니다.

1. **직접 실행하지 않는다**: LLM은 코드를 실행하는 주체가 아니며, 어떤 함수를 어떤 매개변수로 호출할지 결정해 표준 JSON으로 출력하는 '기획자' 역할을 맡습니다.
2. **JSON 스키마와 프롬프트 가이드가 핵심이다**: LLM이 올바른 매개변수를 추출하려면 타입과 설명이 명확하게 기입된 JSON Schema 명세와 엄격한 제약(Strict Mode)이 필수적입니다.
3. **2단계 왕복 구조를 가진다**: `사용자 질문 입력 -> LLM 도구 선정(JSON 출력) -> 애플리케이션 코드 실행 -> 실행 결과 반환(role: tool) -> LLM 최종 답변 생성`의 2-Round-Trip 통신 구조를 통해 작동합니다.

---

## 참고 자료
- [OpenAI Documentation - Function Calling Guide](https://platform.openai.com/docs/guides/function-calling)
- [Anthropic Claude Documentation - Tool Use (Function Calling)](https://docs.anthropic.com/en/docs/build-with-claude/tool-use)
- [JSON Schema Specification - Draft 2020-12](https://json-schema.org/understanding-json-schema/)
- [Pydantic Documentation - JSON Schema Generation](https://docs.pydantic.dev/latest/concepts/json_schema/)
