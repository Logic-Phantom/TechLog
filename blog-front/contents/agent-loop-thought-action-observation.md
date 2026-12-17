---
date: '2026-12-18'
title: '에이전트는 어떻게 스스로 생각하고 판단해서 작업을 끝낼까'
categories: ['AI', 'Agent']
summary: '질문 한 번에 답을 내는 대신 실행과 관찰을 반복하는 에이전트 루프 구조'
thumbnail: './images/AI/agent-loop-thought-action-observation.png'
comments: true
---
# 에이전트는 어떻게 스스로 생각하고 판단해서 작업을 끝낼까

> 에이전트는 한 번에 답을 출력하는 모델이 아니라, 생각하고(Thought) 실행하고(Action) 결과를 관찰하는(Observation) 과정을 목표가 달성될 때까지 반복하는 프로그램입니다.

## 30초 요약
- **에이전트 루프(Agent Loop)**는 거대 언어 모델(LLM)이 단발성 토큰 생성을 넘어 스스로 다음 행동을 결정하고, 외부 시스템(API, DB, 계산기 등)을 호출한 뒤, 그 결과값을 다시 자신의 입력을 위한 컨텍스트에 포함시켜 목표에 다가가는 자율적 반복 제어 구조입니다.
- 대표적인 패러다임은 **ReAct(Reasoning + Acting)** 논문에 기초하며, 추론(Thought) → 행동(Action) → 관찰(Observation)의 3단계 체인을 동적으로 순환시키는 방식으로 동작합니다.
- 단순 지식 조회 대비 유연성이 극대화되지만, 지연 시간(Latency) 증가, 토큰 비용 폭발, 무한 루프 및 프롬프트 파싱 실패라는 명확한 트레이드오프가 존재합니다.
- 실무 프로덕션 환경에 배포하기 위해서는 최대 반복 횟수(`max_iterations=10`), 도구 호출 중복 탐지, 동적 컨텍스트 압축(Context Truncation), Pydantic 기반의 구조화된 데이터(Structured Output) 검증 체계가 필수적입니다.

## 질문에 바로 답하지 않고 루프를 도는 이유

일반적인 LLM 호출은 입력을 받는 즉시 확률 기반으로 다음 토큰을 덧붙이는 **단발성 정적 프로세스(Single-pass Process)**입니다. 모델 내부의 정적 파라미터(Parametric Memory)에만 의존하기 때문에 다음과 같은 근본적 한계를 지닙니다.

1. **최신성 및 외부 데이터 부재**: 모델의 학습 시점 이후 발생한 데이터나 기업 내부 데이터베이스의 최신 레코드에 접근할 수 없습니다.
2. **복합 계산 및 정교한 로직 수행 불가**: 여러 단계의 연산이나 정밀한 숫자 계산, 외부 시스템 상태 변경(WRITE 작업)을 한 번의 추론 단계에서 정확히 수행하지 못하고 환각(Hallucination)을 발생시킵니다.
3. **오류 수정 불가능**: 중간 과정에서 잘못된 결과나 예외가 발생하더라도 이를 스스로 감지하고 다른 방향으로 우회할 수 있는 피드백 체계가 없습니다.

에이전트는 이 문제를 **루프(Loop)** 및 **도구 사용(Tool Use)** 메커니즘으로 해결합니다. 사용자의 복잡한 요구사항이 들어오면 에이전트는 정적으로 굳어진 답변을 출력하는 대신, 목표 달성에 필요한 하위 과제(Sub-tasks)를 동적으로 정의하고 실행 계획을 수립합니다.

![생각, 실행, 관찰이 반복되는 에이전트 루프 흐름도](./images/AI/agent-loop-thought-action-observation-1.png)

ReAct 프레임워크 기반의 에이전트 루프는 내부적으로 다음 4가지 상태를 순환하는 상태 머신(State Machine)으로 표현할 수 있습니다.

1. **생각 (Thought)**: 지금까지의 대화 기록, 사용자 요청, 이전 단계에서 얻은 관찰 결과를 바탕으로 "목표 달성을 위해 다음에 수행해야 할 최선의 행동은 무엇인가?"를 추론합니다. 이 과정에서 도구 사용의 필요성을 판단합니다.
2. **행동 (Action)**: 추론 결과를 토대로 실행할 도구의 명칭(`Tool Name`)과 인자(`Arguments`)를 결정합니다. 예: `sql_query(query="SELECT * FROM users WHERE status='active'")`
3. **관찰 (Observation)**: 시스템이 에이전트가 요청한 도구를 실제 환경(Database, REST API, Python Runtime 등)에서 실행하고, 그 반환된 결과 텍스트나 데이터를 에이전트의 컨텍스트 윈도우에 입력(Feedback) 형태로 덧붙입니다.
4. **종료 판단 (Final Answer)**: 관찰 결과를 분석했을 때 추가적인 행동이 불필요하고 질문에 답하기 위한 충분한 정보가 수집되었다고 판단되면, 루프를 탈출하여 사용자에게 전달할 최종 응답을 생성합니다.

이 과정은 모델이 한 번에 완벽한 정답을 예측하는 부담을 줄이고, 각 단계별로 명확히 검증 가능한 외부 데이터에 의존하게 함으로써 최종 결과의 신뢰도를 획기적으로 높입니다.

## 단발성 호출과 에이전트 루프 비교

단순히 프롬프트를 전달해 한 번에 답변을 받는 방식(Single-Pass Prompting), 정해진 단계를 순차 실행하는 DAG/RAG 파이프라인(Deterministic Pipeline), 그리고 자율 에이전트 루프(Autonomous Agent Loop)의 구조적 차이는 아래 표와 같습니다.

| 비교 항목 | 단발성 호출 (Single Prompt) | 결정론적 파이프라인 (RAG / DAG) | 자율 에이전트 루프 (Agent Loop) |
| :--- | :--- | :--- | :--- |
| **제어 흐름 (Control Flow)** | 단방향 (Zero-loop) | 고정된 분기 (Pre-defined DAG) | 동적 순환 (Dynamic Loop Cycle) |
| **의사결정 주체** | 개발자가 작성한 프롬프트 | 코드의 하드코딩된 조건문 | LLM의 실시간 추론 (Thought) |
| **외부 도구 연동** | 불가능 (내부 지식 의존) | 제한적 (파이프라인 순서 고정) | 유연함 (상황에 따라 동적 도구 선택) |
| **오류 복구 능력** | 없음 (실패 시 전체 실패) | 예외 처리 코드에 의존 | 자율 우회 및 재시도 (Self-Correction) |
| **평균 응답 지연 (Latency)** | 매우 낮음 (~1초 미만) | 낮음 (~1초 - 3초) | 높음 (~5초 - 30초 이상) |
| **토큰 소모량** | 기준값 (1x) | 중간 (2x - 4x) | 매우 높음 (5x - 20x 이상) |
| **적합한 유즈케이스** | 단순 요약, 번역, 문장 생성 | 표준 RAG 검색, 문서 분류 시스템 | 복잡한 데이터 분석, 멀티 API 연동 자동화 |

![일반 LLM 방식과 에이전트 루프 방식의 차이점 비교](./images/AI/agent-loop-thought-action-observation-2.png)

### 실제 비즈니스 시나리오 비교: "고객 주문 건 환불 처리 및 알림"

- **단발성 호출 방식**: LLM에 주문 번호와 환불 요청을 전달하면, 실제 시스템 데이터베이스나 결제 모듈을 조회할 수 없으므로 "환불 정책 안내"나 "환불이 처리되었습니다"라는 거짓 응답(Hallucination)을 생성할 위험이 있습니다.
- **정적 파이프라인 방식**: DB 조회 API → 결제 취소 API → 문자 발송 API를 순서대로 호출합니다. 하지만 중간에 "부분 환불" 케이스가 발생하거나, 사용자 계정이 블록 상태인 경우 예외 분기가 코드에 사전 정의되어 있지 않다면 파이프라인이 터집니다.
- **에이전트 루프 방식**:
  1. `Thought`: 먼저 주문 상태를 DB에서 조회해야겠어. `Action: get_order_status(order_id="ORD-9912")`
  2. `Observation`: `{ status: "DELIVERED", delivered_at: "2024-03-01", amount: 45000 }`
  3. `Thought`: 배송 완료 후 7일이 지났는지 규정을 확인해야겠어. `Action: check_policy(category="refund", period_days=10)`
  4. `Observation`: `{ policy_pass: true, max_refund_rate: 100 }`
  5. `Thought`: 환불 조건이 충족되었으니 PG사 결제 취소를 진행하고 고객 SMS를 발송하자. `Action: process_pg_cancel(...)` -> `Observation`: `{ result: "SUCCESS" }`
  6. `Thought`: 모든 작업이 완료되었으므로 최종 응답을 리턴한다. `Final Answer: ORD-9912 건에 대한 45,000원 결제 취소가 완료되었으며 알림톡을 전송했습니다.`

## 직접 만드는 최소한의 ReAct 루프

외부 라이브러리(LangChain, LlamaIndex 등)의 추상화 레이어를 제외하고, 순수 파이썬(Python)과 JSON 파싱 로직만을 활용하여 ReAct 패턴을 작동시키는 구체적인 최소 구현 코드 예제입니다.

```python
import json
import re
from typing import Callable, Dict, Any, List

# 1. 에이전트가 사용할 도구(Tools) 정의 및 레지스트리 구축
def get_user_balance(user_id: str) -> str:
    """사용자의 현재 잔액을 조회합니다."""
    mock_db = {"user_101": 150000, "user_102": 3200}
    balance = mock_db.get(user_id)
    if balance is not None:
        return json.dumps({"user_id": user_id, "balance": balance, "currency": "KRW"})
    return json.dumps({"error": "User not found"})

def calculate_discount(amount: int, tier: str) -> str:
    """회원 등급에 따른 할인 적용 금액을 계산합니다."""
    rates = {"VIP": 0.20, "GOLD": 0.10, "SILVER": 0.05}
    rate = rates.get(tier.upper(), 0.0)
    discounted_price = int(amount * (1 - rate))
    return json.dumps({
        "original_price": amount,
        "discount_rate": f"{int(rate * 100)}%",
        "final_price": discounted_price
    })

TOOL_REGISTRY: Dict[str, Callable] = {
    "get_user_balance": get_user_balance,
    "calculate_discount": calculate_discount
}

TOOL_DESCRIPTIONS = """
1. get_user_balance(user_id: str) -> str: 사용자의 잔액을 조회합니다.
2. calculate_discount(amount: int, tier: str) -> str: 원금과 회원등급(VIP, GOLD, SILVER)을 받아 할인된 최종 금액을 계산합니다.
"""

# 2. 시스템 프롬프트 작성 (ReAct 출력 형식 강제)
SYSTEM_PROMPT = f"""
당신은 사용자의 요청을 처리하는 자율형 에이전트입니다.
사용 가능한 도구 목록:
{TOOL_DESCRIPTIONS}

응답은 반드시 아래 형식 중 하나만을 따라야 합니다.

[형식 1: 도구를 사용해야 하는 경우]
Thought: 상황 판단 및 다음 행동에 대한 이유 설명
Action: tool_name
Action Input: {{"arg_name": "value"}}

[형식 2: 최종 정답을 출력하는 경우]
Thought: 모든 정보 조회가 완료되었으며 정답을 전달함
Final Answer: 사용자에게 전달할 최종 답변 내용

주의사항:
- Action 호출 후 시스템의 Observation을 기다리십시오.
- 한번에 하나의 Action만 실행하십시오.
"""

# 3. LLM 응답을 흉내 내는 Mock 함수 (실제 환경에서는 OpenAI/Claude API 호출로 대체)
def mock_llm_api_call(messages: List[Dict[str, str]], step: int) -> str:
    """실제 API 연동 시 openai.chat.completions.create() 결과를 반환하도록 구현"""
    if step == 0:
        return (
            "Thought: user_101의 잔액과 VIP 할인 적용 가격을 확인해야 한다. 먼저 잔액을 조회하자.\n"
            "Action: get_user_balance\n"
            'Action Input: {"user_id": "user_101"}'
        )
    elif step == 1:
        return (
            "Thought: user_101의 잔액은 150,000원이다. 이제 200,000원에 대한 VIP 할인가를 계산해야 한다.\n"
            "Action: calculate_discount\n"
            'Action Input: {"amount": 200000, "tier": "VIP"}'
        )
    else:
        return (
            "Thought: 모든 필요한 정보를 수집했다. VIP 할인가 160,000원은 현재 잔액 150,000원보다 크므로 결제 불가 상태임을 안내한다.\n"
            "Final Answer: user_101 님의 현재 잔액은 150,000원이며, 200,000원 상품의 VIP 할인가는 160,000원입니다. 잔액이 10,000원 부족하여 결제할 수 없습니다."
        )

# 4. 에이전트 루프 실행 엔진
def run_agent(user_query: str, max_iterations: int = 5) -> str:
    print(f"[User Query]: {user_query}\n" + "="*60)
    
    # 히스토리 초기화
    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": user_query}
    ]
    
    for iteration in range(max_iterations):
        print(f"\n[Iteration {iteration + 1}] LLM 추론 중...")
        
        # LLM 호출 (실제 환경에서는 messages 전체를 전달)
        llm_response = mock_llm_api_call(messages, iteration)
        print(f"[LLM Response]:\n{llm_response}")
        
        # 메시지 히스토리에 LLM 응답 저장
        messages.append({"role": "assistant", "content": llm_response})
        
        # Final Answer 도달 시 종료
        if "Final Answer:" in llm_response:
            final_answer = llm_response.split("Final Answer:")[1].strip()
            return final_answer
        
        # Action 및 Action Input 파싱 (정규식 기반)
        action_match = re.search(r"Action:\s*(\w+)", llm_response)
        input_match = re.search(r"Action Input:\s*(\{.*\})", llm_response, re.DOTALL)
        
        if action_match and input_match:
            tool_name = action_match.group(1).strip()
            raw_input = input_match.group(1).strip()
            
            try:
                tool_args = json.loads(raw_input)
            except json.JSONDecodeError as e:
                obs = f"Observation Error: Action Input JSON 파싱 실패 ({str(e)})"
            else:
                # 도구 실행
                if tool_name in TOOL_REGISTRY:
                    try:
                        obs_result = TOOL_REGISTRY[tool_name](**tool_args)
                        obs = f"Observation: {obs_result}"
                    except Exception as e:
                        obs = f"Observation Error: 도구 실행 중 예외 발생 - {str(e)}"
                else:
                    obs = f"Observation Error: '{tool_name}' 도구가 존재하지 않습니다."
            
            print(f"[{obs}]")
            # 실행 결과를 관찰값(Observation)으로 히스토리에 입력
            messages.append({"role": "user", "content": obs})
        else:
            # 포맷 위반 시 에러 피드백을 전달하여 수정 유도
            obs = "Observation Error: Action 및 Action Input 형식을 올바르게 준수하십시오."
            print(f"[{obs}]")
            messages.append({"role": "user", "content": obs})

    return "Error: 최대 반복 횟수(Max Iterations) 초과로 작업 실패"

# 실행 테스트
if __name__ == "__main__":
    result = run_agent("user_101 고객이 200,000원짜리 상품을 VIP 할인가로 구매할 수 있는지 잔액과 비교해서 알려줘.")
    print("\n" + "="*60)
    print(f"[최종 출력 결과]\n{result}")
```

### 코드 동작 원리 요약
- **상태 보존(Message Accumulation)**: 대화 히스토리(`messages`)에 `Assistant`의 `Thought/Action`과 시스템의 `Observation` 결과를 누적하여 전달함으로써 모델이 이전 단계의 수행 결과를 기억하게 합니다.
- **실행 샌드박스(Execution Guard)**: 파이썬의 `TOOL_REGISTRY`가 LLM의 텍스트 요청을 안전한 파이썬 함수 호출로 변환하고 실행 예외를 파싱하여 `Observation Error` 메시지로 환류시킵니다.

## 여기서 많이 막힌다

에이전트 루프를 개념 검증(PoC) 단계에서 프로덕션 환경으로 전환할 때 흔히 발생하는 3가지 치명적 문제와 구체적인 해결 방안입니다.

### 1. 무한 루프에 갇히는 현상

#### 발생 원인
LLM이 특정 도구를 호출할 때 계속해서 잘못된 인자(Argument)를 넘기거나, 외부 API 오류 메시지를 제대로 해석하지 못해 동일한 `Thought`와 `Action`을 영구적으로 반복하는 현상입니다. (예: `search_user(name="김철수")` 결과가 없자 동일한 인자로 연속 10회 재시도)

#### 실무 해결 방안 및 임계값 설정
1. **하드 루프 캡(Hard Max Iterations)**: 단일 요청당 루프 제한을 **8~10회**로 엄격히 제한합니다.
2. **동일 행동 중복 탐지(Duplicate Action Detection)**: 직전 `N`개의 Action 명칭과 Input Hash 값을 비교하여 동일한 호출이 **2회 연속** 발생하면 시스템 제어 프롬프트를 주입하거나 즉시 에러 상태로 강제 종료합니다.
3. **전체 타임아웃 타임라인 설정**: 루프 전체 런타임 타임아웃을 **30초 ~ 45초**로 설정합니다.

```python
import hashlib

class LoopController:
    def __init__(self, max_iterations: int = 10, max_duplicates: int = 2):
        self.max_iterations = max_iterations
        self.max_duplicates = max_duplicates
        self.action_history = []

    def check_loop_safety(self, current_step: int, tool_name: str, tool_args: dict) -> bool:
        if current_step >= self.max_iterations:
            raise RuntimeError(f"최대 루프 횟수({self.max_iterations}회)를 초과했습니다.")
        
        # Action 시그니처 해싱
        action_signature = f"{tool_name}:{json.dumps(tool_args, sort_keys=True)}"
        action_hash = hashlib.md5(action_signature.encode()).hexdigest()
        
        self.action_history.append(action_hash)
        
        # 최근 N개 행동 중 중복 횟수 확인
        recent_actions = self.action_history[-self.max_duplicates:]
        if len(recent_actions) == self.max_duplicates and len(set(recent_actions)) == 1:
            raise RuntimeError(f"동일한 도구 호출 '{tool_name}'이 연속 {self.max_duplicates}회 중복되어 루프를 강제 종료합니다.")
        
        return True
```

### 2. 컨텍스트 윈도우 폭발

#### 발생 원인
에이전트 루프가 5~7단계를 넘어갈 때, 도구 실행 결과(Observation)로 반환된 대용량 JSON 데이터나 웹 스크래핑 HTML 원문이 대화 히스토리에 그대로 누적되면서 발생합니다. 입력을 위한 토큰 수가 급증하여 모델의 컨텍스트 한계(예: 8k, 32k, 128k 토큰)를 초과하거나 비용이 기하급수적으로 증가하고 지연 시간이 10초 이상으로 느려집니다.

#### 수치 기반 컨텍스트 관리 기법
1. **Observation 텍스트 길이 하드 제한(Truncation)**: Observation 출력 길이를 최대 **1,500자 ~ 2,000자(약 500~700 토큰)** 수준으로 슬라이싱합니다.
2. **슬라이딩 윈도우(Sliding Window)**: 대화 히스토리에서 System Prompt + 최초 User Query는 고정(Pinning)하고, 최근 **최대 3~4개의 Thought/Action/Observation 세트**만 남기고 중간 히스토리를 요약 처리합니다.
3. **Observation 요약기 적용**: 도구 응답이 큰 경우 gpt-4o-mini 등 저비용 모델을 사용해 실시간으로 압축 요약 후 히스토리에 저장합니다.

```python
def truncate_observation(observation_text: str, max_chars: int = 1500) -> str:
    """Observation 결과가 지정한 문자 수를 초과하면 중간을 잘라내고 핵심 요약 정보만 전달"""
    if len(observation_text) <= max_chars:
        return observation_text
    
    half_limit = max_chars // 2
    truncated = (
        f"{observation_text[:half_limit]}\n"
        f"\n... [중략: 데이터가 너무 길어 {len(observation_text) - max_chars}자 잘라냄] ...\n\n"
        f"{observation_text[-half_limit:]}"
    )
    return truncated
```

### 3. 구조화된 출력(Structured Output) 파싱 실패

#### 발생 원인
자연어 기반 파싱(Regex/String Split)을 사용할 경우, LLM이 프롬프트 지시사항을 무시하고 자연어 친화적 문장("네, 아래 도구를 호출하겠습니다: Action: ...")을 덧붙이거나 JSON 문법 에러(Trailing comma, Unescaped quotes)를 내어 파서가 상용 환경에서 멈추는 현상이 빈번합니다.

#### 실무 해결 방안: Native Tool Calling 및 Pydantic 기반 스키마 검증
문자열 정규식 파싱 방식 대신, 주요 LLM 제공업체(OpenAI, Anthropic 등)가 원천적으로 지원하는 **Native Tool Calling / Function Calling** API를 사용하거나, **Pydantic**을 통해 파싱 실패 시 파싱 에러 메시지를 다시 LLM에게 전송하여 스스로 수정을 유도(Self-Correction Loop)해야 합니다.

```python
from pydantic import BaseModel, Field, ValidationError

# 1. Pydantic을 활용한 명확한 데이터 스키마 정의
class AgentActionSchema(BaseModel):
    thought: str = Field(description="현재 상황 판단 및 추론 과정")
    action: str = Field(description="실행할 도구 명칭 (종료 시 'Final Answer')")
    action_input: Dict[str, Any] = Field(default_factory=dict, description="도구에 전달할 인자 객체")

# 2. JSON 파싱 실패 시 자율 복구(Self-Correction) 로직
def parse_llm_json_response(raw_response: str) -> AgentActionSchema:
    try:
        # LLM이 출력한 JSON 문자열 파싱
        data = json.loads(raw_response)
        # Pydantic 스키마 검증
        validated_action = AgentActionSchema(**data)
        return validated_action
    except (json.JSONDecodeError, ValidationError) as e:
        # 파싱 오류 발생 시 예외를 상위로 전지하여 LLM에게 에러 피드백을 전달하는 관찰값으로 활용
        raise ValueError(f"출력 포맷 스키마 위반. 반드시 정해진 JSON 스키마를 준수하십시오. 상세 오류: {str(e)}")
```

## 정리

성공적인 에이전트 시스템을 프로덕션으로 전환하기 위해 점검해야 할 핵심 요소를 정리한 체크리스트입니다.

| 구분 | 주요 점검 요소 | 프로덕션 권장 기준값 / 구현 가이드라인 |
| :--- | :--- | :--- |
| **루프 제어** | 최대 반복 횟수 제한 | `max_iterations = 8 ~ 10` 설정 |
| **루프 제어** | 루프 타임아웃 | 전체 요청 타임아웃 `30초 ~ 45초` 세팅 |
| **루프 제어** | 무한 루프 감지 | 동일 Action+Input 연속 2회 호출 시 즉시 차단 |
| **컨텍스트** | 도구 출력 데이터 제한 | Observation 출력 텍스트 최대 `1,500자` 제한 |
| **컨텍스트** | 히스토리 관리 | 최근 3~4회의 턴(Turn)만 유지하는 슬라이딩 윈도우 적용 |
| **파싱/파이프라인** | 출격 검증 체계 | 정규식 사용 지양, Native Tool Calling 또는 Pydantic 스키마 적용 |
| **안전성** | 예외 처리 피드백 | 도구 오류 발생 시 StackTrace를 가공하여 LLM에 힌트로 전달 |

에이전트는 단순히 "똑똑한 모델"을 사용하는 것에서 완성되지 않습니다. 모델 주변을 둘러싼 **루프 제어 로직, 안전한 샌드박스 환경, 엄격한 토큰 및 예외 관리 시스템**이 결합될 때 비로소 실무에서 동작하는 안정적인 에이전트 서비스가 완성됩니다.

## 참고 자료
- [ReAct: Synergizing Reasoning and Acting in Language Models (Yao et al., arXiv 2022)](https://arxiv.org/abs/2210.03629)
- [LangChain Concepts - Agents and Agent Executor](https://python.langchain.com/docs/concepts/agents/)
- [OpenAI Function Calling and Tool Use Guides](https://platform.openai.com/docs/guides/function-calling)
- [Pydantic Docs - Data Validation for Python](https://docs.pydantic.dev/latest/)
