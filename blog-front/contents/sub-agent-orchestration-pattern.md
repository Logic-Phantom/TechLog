---
date: '2026-12-11'
title: '복잡한 일을 AI 하나에 맡기면 왜 자꾸 꼬일까'
categories: ['AI', 'Agent']
summary: '하나의 큰 에이전트 대신 전담 서브에이전트 나누기'
thumbnail: './images/AI/sub-agent-orchestration-pattern.png'
comments: true
---
# 복잡한 일을 AI 하나에 맡기면 왜 자꾸 꼬일까

> 하나의 거대한 프롬프트와 십수 개의 도구를 끌어안은 단일 AI 대신, 역할이 명확한 전문 서브에이전트에게 일을 나누어 맡기는 오케스트레이션 아키텍처를 다룹니다.

## 30초 요약
- **무엇인가요**: 상위 모델인 오케스트레이터(Orchestrator)가 전체 작업 목표를 분석하고, 세부 과업을 독립된 하위 서브에이전트(Sub-agent)에 나누어 처리하는 아키텍처입니다.
- **왜 필요한가요**: 단일 에이전트에 수많은 기능과 도구를 몰아넣으면 프롬프트 길어짐으로 인해 환각이 늘어나고 이전 지침을 잊어버리기 때문입니다.
- **언제 쓰나요**: 코드 작성, 시장 조사, 기술 문서 검토처럼 성격이 전혀 다른 여러 단계의 작업이 얽혀 있는 복합 워크플로우를 다룰 때 사용합니다.

---

## 단일 에이전트의 한계: 왜 모든 걸 다 잘하려다 망가질까

LLM(대규모 언어 모델)에 시스템 프롬프트를 촘촘하게 작성하고 수십 개의 함수 호출(Tool Call) 정의를 붙여서 작동시키는 에이전트를 만들어본 적이 있을 것입니다. 초기에는 잘 작동하는 것처럼 보이지만, 과업의 범위가 넓어지면 곧 문제에 봉착합니다.

```
[단일 에이전트의 과부하 매커니즘]

시스템 프롬프트 (3,000 토큰)
+ 도구 정의 15개 (4,000 토큰)
+ 대화 이력 및 웹 스크래핑 결과 (40,000 토큰)
+ 코드 실행 로그 (15,000 토큰)
--------------------------------------------------
= 총 62,000 토큰의 컨텍스트 윈도우 점유
=> 주의력(Attention) 분산, 환각(Hallucination) 급증, 지침 무시 발생
```

1. **컨텍스트 오염(Context Contamination)**: 검색 결과, 코드 실행 로그, 중간 데이터가 하나의 대화창에 계속 쌓이면서 모델이 최초에 부여받은 핵심 목표나 출력 포맷 규격을 놓치기 시작합니다. 실제로 컨텍스트가 32K 토큰을 초과하면 프롬프트 중간에 명시된 예외 처리 규칙의 준수율이 급격히 떨어집니다.
2. **도구 선택 장애(Tool Choice Confusion)**: 사용할 수 있는 도구가 15개를 넘어가면, AI가 현재 단계에 전혀 필요 없는 도구를 호출하거나 파라미터를 잘못 채우는 실수가 급증합니다. 도구 개수가 5개일 때 98%에 달하던 도구 호출 정확도는 도구가 20개로 늘어나면 60% 대까지 하락할 수 있습니다.
3. **에러 파급 효과(Error Cascading)**: 10단계로 이루어진 작업 중 7번째 단계에서 도구 실행 에러가 발생하면, 앞선 모든 대화 기록이 오염되어 전체 작업을 처음부터 다시 시도해야 하는 비효율이 발생합니다. 이는 API 호출 비용의 폭증과 레이턴시 상승으로 직결됩니다.

이러한 현상은 개발자 한 명에게 기획, UI 디자인, 백엔드 개발, QA 검수, 고객 응대까지 동시에 시키는 것과 같습니다. 각 작업에 전환 비용이 발생하고 품질이 떨어질 수밖에 없습니다.

### 단일 에이전트 vs 오케스트레이터 패턴 비교

| 비교 항목 | 단일 에이전트 (Monolithic) | 오케스트레이터-서브에이전트 (Orchestrated) |
| :--- | :--- | :--- |
| **컨텍스트 관리** | 단일 대화 창에 모든 데이터 누적 (오염 위험 高) | 과업별 독립 컨텍스트 윈도우 (최적화 유지) |
| **도구 호출 정확도** | 도구 목록이 길어질수록 오류율 상승 | 서브에이전트당 2~3개 도구로 제한되어 정확함 |
| **디버깅 및 로깅** | 긴 트레이스(Trace) 로그로 인해 원인 파악 어려움 | 각 서브에이전트 단위로 입출력 추적 가능 |
| **토큰 소모 효율** | 매 호출마다 전체 이력을 재전송하여 비용 증가 | 서브에이전트 종료 시 중간 컨텍스트 폐기 |
| **결함 격리(Fault Tolerance)**| 특정 단계 실패 시 전체 워크플로우 붕괴 | 실패한 서브에이전트만 재시도(Retry) 가능 |

---

## 오케스트레이터와 서브에이전트의 역할 분담

이 문제를 해결하는 정석 패턴이 바로 **오케스트레이터-서브에이전트(Orchestrator-Workers) 아키텍처**입니다.

여기서 오케스트레이터는 프로젝트 매니저(PM) 역할을 합니다. 직접 세부 코드를 작성하거나 긴 웹페이지를 파싱하지 않고, 사용자의 요청을 듣고 전체 실행 계획을 세웁니다. 그 후 사전에 정의된 전문 서브에이전트에게 필요한 매개변수만 전달하여 작업을 요청합니다.

각 서브에이전트는 자신만의 목적에 특화된 좁은 시스템 프롬프트와 2~3개의 필수 도구만 가지고 동작합니다. 자신의 미션이 끝나면 오케스트레이터에게 정제된 결과 보고서만 반환하고, 대화 이력은 삭제되거나 격리됩니다.

![단일 에이전트 방식과 오케스트레이터 서브에이전트 구조의 비교 도식](./images/AI/sub-agent-orchestration-pattern-1.png)

### 역할에 따른 구성 요소 명세

- **오케스트레이터 (Orchestrator)**
  - **입력**: 사용자의 최종 목표 (User Prompt)
  - **역할**: 과업 분해(Task Decomposition), 서브에이전트 라우팅, 결과 통합(Synthesis), 최종 검수
  - **보유 도구**: 서브에이전트 호출 전용 API (외부 검사 도구 직접 소유 지양)
- **서브에이전트 (Sub-agent)**
  - **입력**: 오케스트레이터가 정제하여 전달한 명확한 단일 미션과 핵심 제약조건
  - **역할**: 할당된 범위 내에서 루프(ReAct 등)를 돌며 도구를 실행하고 결론 도출
  - **보유 도구**: 해당 과업 수행에 필요한 전용 도구 (예: Web Search, DB Query, Code Interpreter)

---

## 작업 분할과 서브에이전트의 독립성

서브에이전트를 도입할 때 얻는 가장 큰 기술적 이점은 **독립된 컨텍스트 윈도우**입니다.

예를 들어 "경쟁사 서비스 3곳의 요금제를 조사해서 보고서를 작성해줘"라는 요청이 들어왔다고 가정해 봅시다. 오케스트레이터는 다음과 같은 순서로 작업을 분배합니다.

1. **리서치 서브에이전트**: 웹 검색 도구를 사용해 3개 사이트의 텍스트 원본을 긁어옵니다. 이때 수만 토큰에 달하는 HTML Scraping 결과는 이 서브에이전트 내부 메모리에서만 소모됩니다.
2. **데이터 추출 서브에이전트**: 긁어온 텍스트에서 요금제 표 데이터만 추출하여 정형 JSON으로 만듭니다.
3. **문서 작성 서브에이전트**: 완성된 JSON 데이터만 받아서 읽기 쉬운 마크다운 보고서를 작성합니다.

오케스트레이터는 리서치 에이전트가 읽은 수십 KB의 잡다한 HTML 텍스트를 직접 보지 않습니다. 최종적으로 정리된 JSON 및 보고서 결과만 공유받기 때문에 오케스트레이터의 컨텍스트 공간은 항상 깨끗하게 유지됩니다.

![사용자 요청부터 오케스트레이터 계획, 서브에이전트 실행 및 결과 취합까지의 흐름도](./images/AI/sub-agent-orchestration-pattern-2.png)

### 실제 컨텍스트 절감 수치 예시

아래 데이터는 3개 경쟁사의 요금제 정보를 수집하고 최종 마크다운 보고서를 생성할 때 단일 에이전트와 오케스트레이션 아키텍처가 소비하는 컨텍스트 양을 비교한 실제 수치 예시입니다.

```json
{
  "single_agent_execution": {
    "step_1_search_raw_html": "45,000 tokens",
    "step_2_parse_pricing": "52,000 tokens (accumulated)",
    "step_3_write_report": "61,000 tokens (accumulated)",
    "peak_context_window": "61,000 tokens",
    "total_token_cost_ratio": 1.0
  },
  "orchestrated_execution": {
    "orchestrator_initial": "1,200 tokens",
    "sub_agent_researcher": "46,500 tokens (isolated, destroyed on exit)",
    "sub_agent_extractor": "4,200 tokens (isolated, destroyed on exit)",
    "orchestrator_final_synthesis": "3,800 tokens",
    "peak_context_window": "46,500 tokens (sub-agent peak)",
    "orchestrator_retained_context": "3,800 tokens",
    "total_token_cost_ratio": 0.42
  }
}
```

이처럼 서브에이전트가 종료되는 즉시 불필요한 중간 부산물(HTML 텍스트, 검색 디버그 로그 등)이 메모리에서 해제되므로 오케스트레이터는 항상 높은 집중력을 유지할 수 있습니다.

---

## Python으로 구현해보는 오케스트레이터 루프

외부 에이전트 프레임워크(LangGraph, AutoGen 등)의 복잡한 추상화를 제외하고, 파이썬 표준 라이브러리와 비동기(Async) 구조를 활용해 명확하고 안정적인 오케스트레이터 루프를 구현할 수 있습니다.

아래 예제 코드는 작업 분해, 라우팅, 독립 컨텍스트 실행, 실패 시 재시도 제어 및 결과 통합 패턴을 실무 수준으로 구현한 코드입니다.

```python
import asyncio
import json
from dataclasses import dataclass, field
from typing import Dict, List, Any, Optional

# --- 데이터 모델 정의 ---

@dataclass
class TaskSpec:
    task_id: str
    agent_type: str  # "research", "coder", "qa"
    instruction: str
    input_data: Dict[str, Any] = field(default_factory=dict)

@dataclass
class TaskResult:
    task_id: str
    success: bool
    output: str
    error: Optional[str] = None

# --- 가상의 LLM 호출 인터페이스 (실제 LLM API로 대체 가능) ---

async def mock_llm_call(system_prompt: str, user_input: str, temperature: float = 0.2) -> str:
    """독립된 컨텍스트로 LLM을 호출하는 헬퍼 함수"""
    await asyncio.sleep(0.5)  # API 레이턴시 시뮬레이션
    
    # 예시 응답 분기
    if "오케스트레이터" in system_prompt:
        return json.dumps([
            {
                "task_id": "task_1",
                "agent_type": "research",
                "instruction": "FastAPI의 최신 비동기 미들웨어 성능 조사"
            },
            {
                "task_id": "task_2",
                "agent_type": "coder",
                "instruction": "조사 결과를 바탕으로 FastAPI 벤치마크 코드 작성"
            }
        ])
    elif "리서처" in system_prompt:
        return "FastAPI는 uvloop 기반으로 작동하며, 비동기 엔드포인트 처리 시 Node.js 대비 약 1.5배 높은 RPS를 보임."
    elif "개발자" in system_prompt:
        return "```python\nimport fastapi\n# FastAPI 비동기 샘플 코드\napp = fastapi.FastAPI()\n```"
    return "요청된 작업을 완료했습니다."

# --- 전문 서브에이전트 정의 ---

class ResearchSubAgent:
    def __init__(self, agent_id: str):
        self.agent_id = agent_id
        self.system_prompt = (
            "너는 데이터 수집 전문 리서처다. "
            "주어진 주제에 대해 불필요한 사족 없이 검증된 기술 사실과 수치만 요약하여 보고하라."
        )

    async def execute(self, task: TaskSpec) -> TaskResult:
        try:
            # 독립된 컨텍스트 윈도우 생성
            prompt = f"조사 주제: {task.instruction}\n기타 정보: {json.dumps(task.input_data)}"
            response = await mock_llm_call(self.system_prompt, prompt, temperature=0.1)
            return TaskResult(task_id=task.task_id, success=True, output=response)
        except Exception as e:
            return TaskResult(task_id=task.task_id, success=False, output="", error=str(e))

class CoderSubAgent:
    def __init__(self, agent_id: str):
        self.agent_id = agent_id
        self.system_prompt = (
            "너는 수석 파이썬 소프트웨어 엔지니어다. "
            "주어진 요구사항과 리서치 데이터를 바탕으로 실행 가능한 모듈화된 코드를 작성하라."
        )

    async def execute(self, task: TaskSpec) -> TaskResult:
        try:
            prompt = f"개발 사양: {task.instruction}\n참고 데이터: {json.dumps(task.input_data)}"
            response = await mock_llm_call(self.system_prompt, prompt, temperature=0.2)
            return TaskResult(task_id=task.task_id, success=True, output=response)
        except Exception as e:
            return TaskResult(task_id=task.task_id, success=False, output="", error=str(e))

# --- 오케스트레이터 엔진 ---

class OrchestrationEngine:
    def __init__(self, max_retries: int = 2):
        self.max_retries = max_retries
        self.orchestrator_prompt = (
            "너는 테크니컬 프로젝트 매니저다. "
            "사용자의 목표를 분석하고 수행할 세부 서브작업 목록을 JSON 리스트 형식으로만 반환하라."
        )

    async def create_plan(self, user_goal: str) -> List[TaskSpec]:
        raw_plan = await mock_llm_call(self.orchestrator_prompt, f"목표: {user_goal}")
        plan_data = json.loads(raw_plan)
        return [TaskSpec(**item) for item in plan_data]

    async def run(self, user_goal: str) -> str:
        print(f"[Orchestrator] 목표 수립 시작: '{user_goal}'")
        tasks = await self.create_plan(user_goal)
        
        shared_state: Dict[str, Any] = {}
        completed_results: List[Dict[str, Any]] = []

        for task in tasks:
            print(f"[Orchestrator] 서브에이전트 호출 -> ID: {task.task_id}, 타입: {task.agent_type}")
            # 이전 단계의 핵심 성과물만 선택적으로 전달 (Context Contamination 방지)
            task.input_data = shared_state

            # 에이전트 인스턴스 동적 할당
            if task.agent_type == "research":
                agent = ResearchSubAgent(f"agent_{task.task_id}")
            elif task.agent_type == "coder":
                agent = CoderSubAgent(f"agent_{task.task_id}")
            else:
                continue

            # 재시도 가드레일 패턴 적용
            result = None
            for attempt in range(1, self.max_retries + 1):
                result = await agent.execute(task)
                if result.success:
                    break
                print(f"[Warn] task {task.task_id} 실패 (시도 {attempt}/{self.max_retries}). 재시도 중...")

            if result and result.success:
                # 다음 단계를 위해 오케스트레이터의 공유 상태 업데이트
                shared_state[task.task_id] = result.output
                completed_results.append({
                    "task_id": task.task_id,
                    "agent_type": task.agent_type,
                    "summary": result.output
                })
            else:
                raise RuntimeError(f"과업 수행 중단: {task.task_id} 최종 실패")

        # 최종 보고서 작성 (Synthesis Phase)
        synthesis_prompt = "너는 최종 기술 문서 작성자다. 아래 작업 결과를 통합하여 완결된 보고서를 작성하라."
        final_report = await mock_llm_call(
            system_prompt=synthesis_prompt,
            user_input=json.dumps(completed_results, ensure_ascii=False)
        )
        return final_report

# --- 실행 예시 ---

async def main():
    engine = OrchestrationEngine(max_retries=3)
    goal = "FastAPI 최신 성능 특성을 조사하고 이를 검증할 수 있는 샘플 코드 작성"
    result = await engine.run(goal)
    print("\n[최종 완성된 결과물]\n")
    print(result)

if __name__ == "__main__":
    asyncio.run(main())
```

이 파이썬 구현 패턴은 메인 루프(`OrchestrationEngine`)가 서브에이전트의 대화 히스토리를 직접 지니지 않고, JSON 형태의 **정제된 상태값(`shared_state`)만 다음 에이전트로 보급**합니다. 결과적으로 전체 토큰 소모 효율이 비약적으로 증가하며 도구 오작동 위험성이 최소화됩니다.

---

## 여기서 많이 막힌다: 실무 개발 시 주의할 점

오케스트레이터-서브에이전트 구조를 도입할 때 현업에서 자주 마주치는 문제들과 해결 방안을 명확한 예시와 함께 살펴봅니다.

```
+-----------------------------------------------------------------+
|                       실무 주요 함정 3가지                      |
+-----------------------------------------------------------------+
| 1. 과도한 파편화   -> 레이턴시 폭증 (TTFT 및 E2E 시간 증가)     |
| 2. 맥락 전파 누락   -> 서브에이전트의 엉뚱한 결과물 생성          |
| 3. 무한 위임 루프   -> API 호출 횟수 초과 및 과금 폭탄          |
+-----------------------------------------------------------------+
```

### 1. 과도한 파편화로 인한 레이턴시 증가

모든 작은 일까지 서브에이전트로 쪼개면 LLM API 호출 횟수가 비약적으로 늘어납니다. 단순 텍스트 수정이나 포맷팅 작업까지 별도 에이전트로 분리하면 전체 처리 시간(End-to-End Latency)이 극단적으로 길어집니다.

- **문제 상황**: 단순 1단계 프롬프트로 1.5초 만에 처리할 수 있는 오타 교정을 `GrammarCheckSubAgent`로 분리하여 3단계 오케스트레이션 루프에 포함시킨 경우.
- **해결책**: 독립된 툴 세트나 완전히 다른 특화 프롬프트(예: 코드 컴파일 검수 vs 인문학적 문서 요약)가 **진짜 필요한 단위**로만 에이전트 경계를 설정해야 합니다. 또한 순차 실행이 필요 없는 서브에이전트는 비동기 병렬(`asyncio.gather`)로 동시에 호출해야 합니다.

```python
# 병렬 처리 예시: 3개 브랜드 검색을 동시 실행
async def parallel_research(topics: List[str]):
    tasks = [ResearchSubAgent(f"agent_{i}").execute(TaskSpec(
        task_id=f"t_{i}", agent_type="research", instruction=topic
    )) for i, topic in enumerate(topics)]
    
    # 3개 에이전트 동시 실행 (레이턴시 단축)
    results = await asyncio.gather(*tasks)
    return results
```

### 2. 서브에이전트에 이전 맥락 전파 누락

서브에이전트의 컨텍스트를 깨끗하게 유지하려는 욕심 때문에, 이전 단계에서 수집된 결정적인 비즈니스 제약사항을 전달하지 않아 에러가 발생하는 경우입니다.

- **실제 함정 사례**: 오케스트레이터가 리서치 서브에이전트를 통해 "회사 데이터베이스 환경: PostgreSQL 15, SQLAlchemy v2.0"이라는 정보를 확인해 두었습니다. 그러나 코드 작성 서브에이전트에게 이를 전달하지 않고 단순히 "데이터베이스 조회 파이썬 코드를 짜라"고 지시했습니다. 결과적으로 서브에이전트는 난데없이 `MySQLdb` 기반의 낡은 파이썬 코드를 생성했습니다.
- **해결책**: 메인 오케스트레이터는 전체 실행 과정의 핵심 제약 조건(State)을 보관하는 **글로벌 컨텍스트 딕셔너리**를 유지해야 합니다. 서브에이전트를 호출할 때 필요한 하위 집합(Subset) 데이터만 주입(Dependency Injection)해 주는 명시적 스키마 설계가 필수적입니다.

```python
# State Injection 스키마 예시
context_payload = {
    "target_framework": "FastAPI",
    "python_version": "3.11",
    "database": "PostgreSQL",
    "required_libraries": ["asyncpg", "pydantic-v2"]
}
# 코드 생성 에이전트에 필수 맥락만 주입
await coder_agent.execute(instruction="CRUD 엔드포인트 구현", input_data=context_payload)
```

### 3. 무한 위임 루프 (Infinite Delegation Loop)

오케스트레이터가 서브에이전트의 응답 결과가 마음에 들지 않아 계속해서 "다시 조사해라"며 서브에이전트를 재호출하다가 API 비용이 폭발하는 현상입니다.

- **문제 상황**: 데이터 파싱 서브에이전트가 특정 웹 사이트의 난독화로 인해 유효한 데이터를 가져오지 못하고 비어있는 결과를 반환했습니다. 오케스트레이터는 예외 처리 규칙 없이 "성공할 때까지 재시도" 루프에 빠져 5분 만에 300회의 API 요청을 보냈습니다.
- **해결책**: 반드시 **최대 턴 수(Max Turn Limit)** 및 **비용 캡(Cost Budget Guardrail)**을 하드코딩된 설정값으로 제어해야 합니다.

```python
# 루프 제어 및 가드레일 설정 예시
MAX_ORCHESTRATOR_TURNS = 5
MAX_SUBAGENT_RETRIES = 2
AGENT_TIMEOUT_SECONDS = 15.0

class GuardrailException(Exception):
    pass

async def safe_subagent_call(agent, task: TaskSpec, current_turn: int):
    if current_turn > MAX_ORCHESTRATOR_TURNS:
        raise GuardrailException("오케스트레이터 최대 허용 턴 수 초과. 실행을 중단합니다.")
        
    try:
        # 타임아웃 제한 적용
        return await asyncio.wait_for(agent.execute(task), timeout=AGENT_TIMEOUT_SECONDS)
    except asyncio.TimeoutError:
        print(f"[Error] {task.task_id} 시간 초과 (15초 지남)")
        return TaskResult(task_id=task.task_id, success=False, output="", error="Timeout")
```

---

## 정리

1. **단일 에이전트의 한계**: 하나의 에이전트에 과도한 역할, 툴, 프롬프트 지침을 집어넣으면 컨텍스트 오염, 툴 선택 장애, 에러 파급 효과로 인해 실무 환경에서 시스템이 쉽게 붕괴됩니다.
2. **오케스트레이션 아키텍처의 핵심**: 상위 오케스트레이터는 계획 수립과 상태 관리(PM)에 집중하며, 실제 세부 과업은 격리된 좁은 컨텍스트를 가진 서브에이전트가 독립적으로 수행합니다.
3. **효율성 향상**: 서브에이전트가 사용한 대용량 부산물(웹 Scraping HTML 등)은 수명주기가 끝나면 폐기되므로 전체 토큰 소모 비용을 낮추고 결과물의 정확도를 대폭 끌어올립니다.
4. **실무 주의점**: 서브에이전트를 무분별하게 쪼개어 Latency를 증가시키는 것을 방지하고, 명시적인 State 전달 스키마를 구성하며, Max Iteration 및 Timeout 등 강력한 가드레일을 구축하여 안정성을 확보해야 합니다.

---

## 참고 자료
- [Building Effective Agents (Anthropic Research Guide)](https://www.anthropic.com/research/building-effective-agents)
- [LangGraph Orchestration Patterns](https://langchain-ai.github.io/langgraph/)
- [OpenAI Swarm Experimental Framework](https://github.com/openai/swarm)
