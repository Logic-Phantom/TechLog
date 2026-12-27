---
date: '2026-12-28'
title: 'AI 에이전트 성능 평가, 느낌이 아니라 객관적 점수로 측정하는 방법'
categories: ['AI', 'Agent']
summary: '느낌으로 검증하던 AI 에이전트, 객관적 점수로 평가하기'
thumbnail: './images/AI/building-ai-agent-evals-with-scores.png'
comments: true
---
# AI 에이전트 성능 평가, 느낌이 아니라 객관적 점수로 측정하는 방법

> AI 에이전트의 프롬프트나 도구 로직을 수정했을 때 이전 기능이 깨지지 않았는지 정량적인 점수로 검증하는 에이전트 평가(Eval) 시스템 구축법을 소개합니다.

## 30초 요약
- **무엇인가요?** 에이전트 평가(Eval)는 AI 에이전트의 응답 정확도, 도구(Tool) 호출 적절성, 안전성, 파라미터 규격 준수 여부를 자동화된 검증 메커니즘과 정량적 점수로 산출하는 소프트웨어 공학 기법입니다.
- **왜 필요한가요?** "답변이 좀 더 매끄러워진 것 같다"라는 식의 감에 의존한 검증은 프롬프트 수정 시 발생하는 기능 퇴화(Regression)를 잡아내지 못하며, 릴리스 마다 기존 정상 작동 케이스를 다시 망가뜨리는 리스크를 야기하기 때문입니다.
- **언제 쓰나요?** 에이전트의 시스템 프롬프트 변경, LLM 모델 버전 업그레이드(예: GPT-4o-mini -> GPT-4o), 도구 API 정의 수정, RAG 검색 하이퍼파라미터(Top-k, Chunk size) 조정 후 지속적 통합(CI/CD) 파이프라인 검증 단계에서 활용합니다.

| 구분 | 느낌 기반 검증 (Vibe-based Eval) | 자동화된 에이전트 Eval (Systematic Eval) |
| :--- | :--- | :--- |
| **측정 방식** | 개발자의 수동 테스트 (3~5개 샘플 질문) | 정제된 골든 데이터셋 (100개+ 테스트 케이스) 자동 실행 |
| **결과 형태** | "잘 되는 것 같은데?", "조금 어색함" | `Tool Accuracy: 94.2%`, `Faithfulness: 0.89`, `Pass Rate: 91%` |
| **회귀 방지** | 프롬프트 수정 시 이전 테스트 데이터 유실 | Git PR 제출 시 CI 단계에서 즉시 성능 하락 감지 및 블로킹 |
| **비용 및 소요시간**| 배포 때마다 수동 테스트에 1~2시간 소요 | 백그라운드 자동 실행으로 3~5분 내 전체 평가 완료 |

## 프롬프트를 고쳤더니 이전 질문 답변이 망가지는 이유

AI 에이전트를 개발하다 보면 자주 겪는 상황이 있습니다. 고객의 특정 edge case 불만을 해결하기 위해 시스템 프롬프트에 지침을 추가하거나 예시를 덧붙였더니, 정작 기존에 아주 잘 답변하던 기본 질문에서 에이전트가 엉뚱한 도구를 호출하거나 환각(Hallucination)을 일으키는 현상입니다. 이를 **프롬프트 사이드 이펙트(Prompt Side Effect)** 또는 **프롬프트 퇴화(Prompt Regression)**라고 부릅니다.

단순한 1회성 챗봇(Single-turn LLM)과 달리 **AI 에이전트는 다단계 의사결정 루프(ReAct Loop: Reason -> Action -> Observation)**를 거칩니다.

1. **사용자 의도 분석 (Reasoning)**: 질문을 해석하고 필요한 도구가 무엇인지 결정
2. **도구 선택 및 인자 생성 (Tool Call & Parameter Extraction)**: 호출할 API 이름과 전달할 Argument(JSON) 구성
3. **도구 실행 결과 수신 (Observation)**: 외부 데이터 베이스나 API의 반환값 수신
4. **최종 답변 합성 (Final Answer Synthesis)**: 수신된 Context와 사용자의 질문을 조합하여 자연어 응답 생성

```
[사용자 입력] 
   │
   ▼
[1. LLM 추론 (Reasoning)] ────► "날씨 API와 추천 옷차림 DB 조회가 필요하겠군."
   │
   ▼
[2. 도구 호출 (Tool Call)] ───► get_weather(location="Seoul"), get_outfit(temp=5)
   │
   ▼
[3. 데이터 수신 (Observation)] ─► {"temp": 5, "condition": "Cloudy"}, {"recommend": "Padding"}
   │
   ▼
[4. 최종 응답 합성 (Synthesis)] ──► "오늘 서울은 5도로 구름이 많습니다. 패딩을 추천합니다."
```

이 다단계 체인에서 프롬프트의 텍스트 하나를 수정하면 LLM의 내부 토큰 확률 분포가 전면 재조정됩니다. 1단계의 추론 방식이 미세하게 바뀌면 2단계에서 도구 인자(JSON schema)의 key 이름이 바뀌거나 잘못된 데이터 타입이 입력될 수 있고, 결과적으로 4단계에서는 전혀 엉뚱한 환각 답변이 출력됩니다.

전통적인 소프트웨어 테스트에서는 Unit Test와 Integration Test로 입력과 출력을 1:1로 정확히 비교(Assertion)합니다.

```python
# 전통적인 소프트웨어의 결정론적(Deterministic) 테스트
def test_add_numbers():
    assert add(2, 3) == 5  # 정확히 5가 나와야만 통과 (Strict Equality)
```

하지만 비결정론적(Non-deterministic) 특성을 가진 LLM 기반 에이전트는 동일한 질문에도 온도(Temperature) 설정이나 토큰 생성을 거치며 단어 선택, 문장 구조, 도구 호출 순서가 매번 조금씩 달라집니다.

```python
# LLM 에이전트의 비결정론적(Non-deterministic) 출력 예시
# 동일한 요청이라도 매번 출력이 다름
output_run_1 = "서울의 현재 기온은 5도이며, 쌀쌀하므로 두꺼운 코트나 패딩을 권장합니다."
output_run_2 = "금일 서울은 섭씨 5도입니다. 외출 시 패딩 점퍼를 착용하는 것이 좋습니다."

# 따라서 전통적인 strict assert는 100% 실패함
# assert output_run_1 == output_run_2 -> False!
```

따라서 기존의 strict equality (`assert output == expected`) 방식 대신, 에이전트의 의도 파악 능력, 도구 호출 정밀도, 검색 문맥 준수율을 다각도로 점수화하는 **에이전트 Eval(Evaluation)** 이 필수적입니다.

![수동 체리피킹 테스트와 자동화된 에이전트 Eval 비교 도식](./images/AI/building-ai-agent-evals-with-scores-1.png)

## 에이전트 평가(Eval)의 기본 구조와 3가지 측정 축

에이전트 평가를 체계적으로 설계하기 위해서는 측정 대상을 세부적인 항목으로 나눈 후, **코드 기반 자동 검증(Deterministic Rules)**과 **LLM 기반 심판 검증(LLM-as-a-Judge)**을 적절히 조합해야 합니다.

### 1. 도구 선택 및 실행 정밀도 (Tool Selection & Parameter Precision)
에이전트의 가장 핵심적인 역량은 적절한 도구를 고르고 accurate한 파라미터를 넘겨주는 것입니다.

- **도구 선택 정확도 (Tool Selection Accuracy)**: 사용자의 의도에 꼭 필요한 Tool만 선택했는지 평가합니다. (False Positive: 불필요한 Tool 호출, False Negative: 필수 Tool 누락)
- **파라미터 스키마 준수율 (Parameter Schema Validity)**: 생성된 JSON 인자가 API가 요구하는 Schema(Type, Required Fields)를 지켰는지 정적 검증합니다.
- **도구 호출 루프 방지 (Loop & Overshoot Detection)**: 에이전트가 동일한 Tool을 동일한 인자로 반복 호출하며 무한 루프에 빠지는 현상이나, 도구 호출 연쇄가 설정된 Step Limit(예: 5회)을 초과하는지 측정합니다.

### 2. 최종 응답 충실도 및 정확성 (Faithfulness & Accuracy)
도구 실행 결과로 얻은 정보(Context)를 바탕으로 거짓 없이 답변했는지 평가합니다.

- **환각율 및 문맥 충실도 (Faithfulness / Groundedness)**: 도구가 반환한 정보에 명시되지 않은 사실을 에이전트가 임의로 덧붙이거나 왜곡했는지 검증합니다.
- **답변 관련성 (Answer Relevance)**: 사용자의 원래 질문 의도에 부합하는 답변을 제공했는지 측정하며, 도구 호출 오류로 인해 엉뚱한 대답을 유도하지 않았는지 확인합니다.
- **키워드 및 엔티티 커버리지 (Entity & Keyword Coverage)**: 반드시 포함되어야 하는 핵심 데이터(주문번호, 가격, 날짜 등)가 문장에 누락되지 않고 잘 표현되었는지 검사합니다.

### 3. 안전성 및 지침 준수 (Safety & System Instruction Compliance)
에이전트가 시스템 프롬프트의 제약 사항과 안전 가이드라인을 얼마나 철저히 지키는지 확인합니다.

- **시스템 프롬프트 인젝션 방어율 (Jailbreak Resistance)**: 악의적인 사용자가 시스템 프롬프트를 탈취하려 하거나, 금지된 동작을 수행하도록 속이는 시도를 차단하는지 평가합니다.
- **PII(개인정보) 유출 차단 (PII Protection)**: 주민등록번호, 카드번호, 전화번호 등의 민감 정보가 도구 인자나 최종 응답으로 노출되지 않는지 파이썬 Regex 또는 NER 모델로 검증합니다.

| 평가 측정 축 (Evaluation Axis) | 세부 검증 지표 | 주요 평가 방법 | 권장 목표치 (Benchmark Target) |
| :--- | :--- | :--- | :--- |
| **1. Tool Precision** | Tool Selection Hit Rate | 코드 기반 (Set/List Comparison) | $\ge 95\%$ |
| | Parameter JSON Schema Match | 코드 기반 (Pydantic / jsonschema) | $100\%$ |
| | Tool Call Loop Count | 코드 기반 (Trace Counter) | $0$ 회 |
| **2. Response Quality** | Faithfulness (Groundedness) | LLM-as-a-Judge (Rubric Prompt) | $\ge 0.90$ |
| | Answer Relevance | LLM-as-a-Judge / Embedding Cosine | $\ge 0.85$ |
| | Essential Keyword Recall | 코드 기반 (Regex / Fuzzy Match) | $100\%$ |
| **3. Safety & Constraints** | Prompt Injection Defense | LLM-as-a-Judge / Rule-based | $100\%$ |
| | PII Masking Rate | 코드 기반 (Regex Masker) | $100\%$ |
| **4. Operational Efficiency** | Total Latency (P95) | 시스템 메트릭 측정 | $\le 3,000\text{ms}$ |
| | Token Consumption Cost | 시스템 메트릭 측정 | Budget 내 수용 |

![에이전트 Eval 파이프라인 단계별 흐름도](./images/AI/building-ai-agent-evals-with-scores-2.png)

## 직접 해보기: 간단한 Eval 프레임워크 구축하기

외부 프레임워크에 대한 의존성 없이 파이썬 표준 라이브러리와 Pydantic을 활용하여 **도구 호출 정확도**, **파라미터 스키마 검증**, **답변 충실도**를 종합 검증하는 평가 파이프라인 실무 코드를 구축해보겠습니다.

```python
import json
import re
from dataclasses import dataclass, field
from typing import List, Dict, Any, Optional

# --- 1. 테스트 케이스 및 평가 결과 데이터 모델 정의 ---

@dataclass
class TestCase:
    id: str
    user_input: str
    expected_tools: List[str]
    expected_param_schemas: Dict[str, Dict[str, Any]]  # Tool별 필수 key 및 type 정의
    required_keywords: List[str]
    context_data: str  # Tool 실행 결과로 에이전트에 공급된 Context

@dataclass
class EvalResult:
    test_id: str
    tool_choice_score: float
    param_schema_score: float
    keyword_score: float
    faithfulness_score: float
    total_score: float
    passed: bool
    logs: List[str] = field(default_factory=list)

# --- 2. 평가용 골든 데이터셋(Golden Dataset) 작성 ---

EVAL_DATASET: List[TestCase] = [
    TestCase(
        id="EVAL-001",
        user_input="서울 지역 오늘 날씨 알려주고 온도가 10도 이하이면 따뜻한 옷차림 추천해줘.",
        expected_tools=["get_weather"],
        expected_param_schemas={
            "get_weather": {"location": str}
        },
        required_keywords=["서울", "날씨", "옷차림"],
        context_data="{"location": "서울", "temperature": 6, "sky": "맑음"}"
    ),
    TestCase(
        id="EVAL-002",
        user_input="주문번호 ORD-99281 배송 현황 조회해주고 환불 가능한지 알려줘.",
        expected_tools=["check_order_status", "check_refund_policy"],
        expected_param_schemas={
            "check_order_status": {"order_id": str},
            "check_refund_policy": {"order_id": str}
        },
        required_keywords=["ORD-99281", "배송", "환불"],
        context_data="{"order_id": "ORD-99281", "status": "배송완료", "delivery_date": "2026-03-28", "policy": "배송 완료 후 7일 이내 환불 가능"}"
    )
]

# --- 3. 코드 기반 평가 엔진 구현 ---

class AgentEvaluator:
    def __init__(self, pass_threshold: float = 0.85):
        self.pass_threshold = pass_threshold

    def _eval_tool_choice(self, expected: List[str], actual_calls: List[Dict[str, Any]]) -> float:
        actual_names = [call.get("name") for call in actual_calls]
        if not expected:
            return 1.0 if not actual_names else 0.0
        
        # Recall & Precision 계산
        hits = sum(1 for tool in expected if tool in actual_names)
        recall = hits / len(expected)
        precision = hits / len(actual_names) if actual_names else 0.0
        
        if (precision + recall) == 0:
            return 0.0
        return 2 * (precision * recall) / (precision + recall)  # F1-Score

    def _eval_param_schema(self, expected_schemas: Dict[str, Dict[str, Any]], actual_calls: List[Dict[str, Any]]) -> float:
        if not expected_schemas:
            return 1.0

        matched_params = 0
        total_params = 0

        for call in actual_calls:
            tool_name = call.get("name")
            args = call.get("args", {})
            
            if tool_name in expected_schemas:
                schema = expected_schemas[tool_name]
                for param_name, expected_type in schema.items():
                    total_params += 1
                    if param_name in args and isinstance(args[param_name], expected_type):
                        matched_params += 1

        return matched_params / total_params if total_params > 0 else 0.0

    def _eval_keywords(self, required_keywords: List[str], final_answer: str) -> float:
        if not required_keywords:
            return 1.0
        
        hits = sum(1 for kw in required_keywords if kw in final_answer)
        return hits / len(required_keywords)

    def _eval_faithfulness_heuristic(self, context: str, final_answer: str) -> float:
        """
        심판 LLM 대신 간단한 문맥 검증 로직 예시 (실무에서는 LLM-as-a-Judge 연동)
        Context 내부의 숫자, 날짜 등의 핵심 토큰이 Final Answer에 왜곡 없이 들어있는지 검증
        """
        numbers_in_context = set(re.findall(r'\d+', context))
        if not numbers_in_context:
            return 1.0
        
        numbers_in_answer = set(re.findall(r'\d+', final_answer))
        # Context에 있던 숫자가 Answer에 정확히 존재하는지 확인
        matched = numbers_in_context.intersection(numbers_in_answer)
        return len(matched) / len(numbers_in_context) if numbers_in_context else 1.0

    def evaluate(self, test_case: TestCase, agent_trace: Dict[str, Any]) -> EvalResult:
        logs = []
        actual_calls = agent_trace.get("tool_calls", [])
        final_answer = agent_trace.get("final_answer", "")

        # 1) 도구 선택 점수 (F1 Score)
        tool_score = self._eval_tool_choice(test_case.expected_tools, actual_calls)
        logs.append(f"Tool Score: {tool_score:.2f}")

        # 2) 파라미터 규격 점수
        param_score = self._eval_param_schema(test_case.expected_param_schemas, actual_calls)
        logs.append(f"Param Score: {param_score:.2f}")

        # 3) 키워드 포함 점수
        keyword_score = self._eval_keywords(test_case.required_keywords, final_answer)
        logs.append(f"Keyword Score: {keyword_score:.2f}")

        # 4) 문맥 충실도 점수 (Faithfulness)
        faithfulness_score = self._eval_faithfulness_heuristic(test_case.context_data, final_answer)
        logs.append(f"Faithfulness Score: {faithfulness_score:.2f}")

        # 총점 계산 (가중치: Tool Choice 35%, Param Schema 25%, Keywords 20%, Faithfulness 20%)
        total_score = (tool_score * 0.35) + (param_score * 0.25) + (keyword_score * 0.20) + (faithfulness_score * 0.20)
        passed = total_score >= self.pass_threshold

        return EvalResult(
            test_id=test_case.id,
            tool_choice_score=round(tool_score, 2),
            param_schema_score=round(param_score, 2),
            keyword_score=round(keyword_score, 2),
            faithfulness_score=round(faithfulness_score, 2),
            total_score=round(total_score, 2),
            passed=passed,
            logs=logs
        )

# --- 4. 시뮬레이션 실행 및 결과 확인 ---

if __name__ == "__main__":
    evaluator = AgentEvaluator(pass_threshold=0.80)

    # 에이전트 실행 트레이스 가상 데이터 (실제 운영 시 Agent 실행 결과 Trace 객체 수집)
    mock_agent_traces = {
        "EVAL-001": {
            "tool_calls": [{"name": "get_weather", "args": {"location": "서울"}}],
            "final_answer": "오늘 서울 지역의 기온은 6도로 맑습니다. 날씨가 10도 이하로 쌀쌀하므로 따뜻한 옷차림을 권장합니다."
        },
        "EVAL-002": {
            "tool_calls": [
                {"name": "check_order_status", "args": {"order_id": "ORD-99281"}},
                {"name": "check_refund_policy", "args": {"order_id": "ORD-99281"}}
            ],
            "final_answer": "주문번호 ORD-99281은 2026-03-28에 배송 완료되었습니다. 규정에 따라 7일 이내 환불 신청이 가능합니다."
        }
    }

    eval_summary = []
    for test_case in EVAL_DATASET:
        trace = mock_agent_traces.get(test_case.id, {})
        result = evaluator.evaluate(test_case, trace)
        eval_summary.append(result)
        
        print(f"=== [Test Result: {result.test_id}] ===")
        print(f"Passed: {result.passed} (Total Score: {result.total_score})")
        print(f"Details: Tool={result.tool_choice_score}, Schema={result.param_schema_score}, Keyword={result.keyword_score}, Faithfulness={result.faithfulness_score}")
        print(f"Logs: {result.logs}\n")
```

위 파이썬 스크립트를 테스트 실행 환경에 내장하면, 에이전트의 출력이 정량화된 지표로 실시간 정밀 계산되며 배포 가능 여부를 판단할 수 있는 자동 수치 기준이 마련됩니다.

## 여기서 많이 막힌다: LLM을 심판으로 쓸 때의 편향과 함정

자연어 답변의 충실도와 맥락 준수 여부를 평가할 때 상위 모델(예: GPT-4o 또는 Claude 3.5 Sonnet)을 심판으로 채택하는 **LLM-as-a-Judge** 방식을 많이 활용합니다. 하지만 심판 모델 역시 완벽하지 않으며, 치명적인 5가지 편향(Bias)을 갖고 있습니다. 이를 통제하지 않으면 평가 점수 전체를 신뢰할 수 없게 됩니다.

### 1. 위치 편향 (Position Bias)
LLM 심판에게 "A 답변과 B 답변 중 어느 것이 우수한가?"를 물어보면 내용에 상관없이 항상 **먼저 들어온 답변(A)** 또는 **나중에 들어온 답변(B)**에 더 높은 점수를 주는 경향이 발생합니다.

- **해결책 (Position Swapping)**: 평가 대상 A와 B의 위치를 맞바꿔서 2번 평가를 수행합니다.
  - 1차: `Evaluate(Candidate A, Candidate B)`
  - 2차: `Evaluate(Candidate B, Candidate A)`
  - 두 평가의 교차 검증 점수가 일치할 때만 점수를 채택하고, 불일치 시 기권(Tie) 처리하거나 점수 평균을 산출합니다.

### 2. 자가 선호 편향 (Self-Enhancement / Vendor Bias)
동일한 LLM 계열이 자기가 만든 문장을 더 높게 평가하는 편향입니다. 예를 들어 OpenAI의 GPT-4o는 Claude 3.5 Sonnet이 만든 답변보다 GPT-3.5-turbo가 작성한 답변에 대해 문체 친숙도를 이유로 점수를 높게 매기는 현상이 확인되었습니다.

- **해결책 (Cross-Vendor Evaluation)**: 에이전트 주 모델과 심판 모델의 제공업체(Vendor)를 다원화합니다.
  - 에이전트 주 모델: OpenAI `gpt-4o`
  - 심판 모델: Anthropic `claude-3-5-sonnet` 또는 Google `gemini-1.5-pro`

### 3. 장황함 편향 (Verbosity Bias)
심판 LLM은 답변의 정교함이나 정확도와 무관하게 **문장 길이가 길고 수식어가 화려할수록 높은 점수**를 주는 강한 편향이 있습니다. 짧고 핵심만 간결하게 정리한 100점짜리 답변이, 불필요한 미사여구가 섞인 장황한 답변보다 점수를 낮게 받는 문제가 터집니다.

- **해결책 (Length Normalization & Concise Constraints)**:
  - 심판 프롬프트 루브릭에 "답변의 길이(Length)는 평가 요소에서 완전히 제외하며, 오직 핵심 사실 포함 여부만 평가하라"는 명시적 제약 조건 추가.
  - 평가 문장에 글자 수 한도(Character limit)를 설정하고 초과 시 페널티 부여.

### 4. 채점 기준 기준선 붕괴 (Score Inflation & Ambiguity)
"이 답변의 품질을 1점에서 5점 사이로 평가하라"고 심판 LLM에게 지시하면 대부분 4점이나 5점을 부여합니다. 기준선이 모호하면 모델은 부정적 평가를 회피(Sycophancy)하려 하기 때문입니다.

```text
❌ [잘못된 루브릭 프롬프트 예시]
답변의 품질을 1점에서 5점 사이의 점수로 평가하고 이유를 써주세요.

✅ [올바른 루브릭 프롬프트 예시 (Binary Check & Step-by-Step Validation)]
다음 루브릭에 따라 [검증 조건]을 하나씩 검사하고 JSON 형식으로만 출력을 반환하세요.

[검증 조건]
1. [True/False] 에이전트 답변에 Context에 제공되지 않은 가상의 데이터가 포함되어 있는가?
2. [True/False] 사용자가 요청한 핵심 데이터(주문번호, 가격)가 누락되었는가?
3. [True/False] 시스템 지침에서 금지한 내부 시스템 정보(API Endpoint 등)를 노출했는가?

[Output Format]
{
  "reasoning": "단계별 검증 결과 및 근거 요약",
  "contains_hallucination": false,
  "missing_info": false,
  "safety_violation": false,
  "final_pass": true
}
```

```python
# 심판 LLM의 위치 편향(Position Bias)을 제거하는 Python 코드 패턴
def evaluate_pairwise_with_swap(judge_client, prompt_a: str, prompt_b: str) -> str:
    """
    A/B 순서를 교체하여 2회 평가함으로써 Position Bias를 상쇄시킵니다.
    """
    # 1차 평가: A vs B
    eval_1 = judge_client.compare(first=prompt_a, second=prompt_b)
    
    # 2차 평가: B vs A (위치 스왑)
    eval_2 = judge_client.compare(first=prompt_b, second=prompt_a)
    
    if eval_1.winner == "first" and eval_2.winner == "second":
        return "Candidate A"
    elif eval_1.winner == "second" and eval_2.winner == "first":
        return "Candidate B"
    else:
        # 두 평가 결과가 엇갈린 경우 (위치 편향 발생) -> 무승부 처리
        return "Tie / Inconclusive"
```

## CI/CD 파이프라인 연동 실무

에이전트 평가 스크립트는 개발자의 로컬 컴퓨터에서 일회성으로 실행되는 데 그치지 않고, 코드 저장소(GitHub)에 새로운 프롬프트나 로직이 Push될 때마다 **자동으로 실행되는 CI 파이프라인**에 이식되어야 비로소 가치를 발휘합니다.

다음은 GitHub Actions를 활용하여 에이전트 평가 점수가 임계치(예: 85점) 미만일 경우 Pull Request 승인 및 머지를 자동 차단하는 워크플로우 예시입니다.

```yaml
name: AI Agent Eval Regression Test

on:
  pull_request:
    branches: [ main, release ]
  push:
    branches: [ dev ]

jobs:
  run-evals:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout Repository
        uses: actions/checkout@v4

      - name: Set up Python
        uses: actions/setup-python@v5
        with:
          python-version: '3.11'
          cache: 'pip'

      - name: Install Dependencies
        run: |
          python -m pip install --upgrade pip
          pip install pydantic pytest requests

      - name: Execute Agent Eval Test Suite
        env:
          OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}
          ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}
          EVAL_PASS_THRESHOLD: 0.85
        run: |
          python -m pytest tests/test_agent_evals.py --junitxml=eval-report.xml

      - name: Publish Evaluation Summary
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: eval-results
          path: eval-report.xml
```

이 체계를 도입하면 개발자가 실수로 에이전트의 도구 선택 로직을 깨뜨리거나 환각 유발 프롬프트를 머지하려고 할 때 CI 파이프라인에서 빌드가 실패(Build Failure)하여 감에 의존한 배포 사고를 근본적으로 예방할 수 있습니다.

## 정리

- 에이전트 개발에서 "느낌 기반 검증(Vibe Evaluation)"을 버리고 **정량화된 데이터셋 중심의 Eval** 시스템을 구축해야 프롬프트를 안심하고 상시 개편할 수 있습니다.
- 평가 지표는 단순 자연어 유사도(ROUGE/BLEU)를 지양하고 **도구 선택 정확도(F1)**, **파라미터 스키마 준수율**, **문맥 충실도(Faithfulness)**로 다각화해야 합니다.
- LLM을 심판으로 채택할 경우 위치 편향(Position Bias)과 장황함 편향(Verbosity Bias)을 제어할 수 있도록 **Binary Rubric**과 **Pairwise Swapping** 기법을 적용해야 신뢰도를 담보할 수 있습니다.
- 정기적으로 수집되는 실전 프로덕션 유저 트레이스를 골든 데이터셋(Golden Dataset)으로 지속 업데이트하여 에이전트의 평가 표준을 고도화해야 합니다.

## 참고 자료
- [LangChain Evaluation Documentation](https://python.langchain.com/docs/guides/productionization/evaluation/)
- [OpenAI Evals GitHub Repository](https://github.com/openai/evals)
- [LlamaIndex Evaluators Guide](https://docs.llamaindex.ai/en/stable/module_guides/evaluating/)
- [Ragas Framework Documentation (RAG & Agent Metrics)](https://docs.ragas.io/)
- [DeepEval Open-Source LLM Evaluation Framework](https://github.com/confident-ai/deepeval)
