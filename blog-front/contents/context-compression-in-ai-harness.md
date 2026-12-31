---
date: '2027-01-01'
title: '대화가 길어지면 AI 하네스는 어떻게 컨텍스트를 압축할까'
categories: ['AI', 'Harness']
summary: '긴 에이전트 루프에서 토큰 한계를 극복하고 맥락을 유지하는 기법'
thumbnail: './images/AI/context-compression-in-ai-harness.png'
comments: true
---
# 대화가 길어지면 AI 하네스는 어떻게 컨텍스트를 압축할까

> AI 에이전트가 긴 작업을 진행할 때 맥락을 잃지 않고 토큰 사용량을 제어하는 하네스의 컨텍스트 압축 메커니즘을 살펴봅니다.

## 30초 요약
- **무엇인가요?**: 자율주행 에이전트나 코딩 에이전트가 장시간 동작하며 대화 이력과 도구(Tool) 실행 결과가 누적될 때, 지정된 토큰 한계(Context Budget)를 초과하지 않도록 메모리를 자동으로 요약, 절단, 구조화하는 외곽 제어(Harness) 시스템입니다.
- **왜 필요한가요?**: 입력 토큰 누적으로 인한 API 호출 비용 폭증, 첫 토큰 생성 시간(TTFT)의 지연, 프롬프트 중간의 중요한 지침을 무시하는 'Lost in the Middle' 현상, 그리고 Context Window 초과에 따른 `400 InvalidRequestError`를 방지하기 위해 필수적입니다.
- **언제 쓰나요?**: 10단계 이상 지속되는 장기 에이전틱 루프(Long-running Agentic Loop), 대대적인 코드베이스 refactoring, 복잡한 web browsing 기반 리서치, 다단계 서브 에이전트 Orchestration 환경에서 쓰입니다.

---

## 대화가 길어지면 수반되는 컨텍스트의 문제

최신 대형 언어 모델(LLM)들은 128k, 200k, 심지어 1M 토큰 이상의 거대한 컨텍스트 윈도우(Context Window)를 제공합니다. 그러나 에이전트가 파일 시스템 탐색, 코드 테스트 실행, 수정 작업 등을 반복하는 실무 환경에서는 100~200개 이상의 메시지 턴이 순식간에 쌓이게 됩니다. 무제한으로 대화 내역을 프롬프트에 추가하는 방식은 다음과 같은 치명적인 문제점을 야기합니다.

### 1. 비용과 속도의 폭증 (Cost & Latency Degradation)
LLM API 비용은 **입력 프롬프트 토큰 수**와 **출력 토큰 수**의 합산으로 결정됩니다. 에이전트가 20번째 턴에서 단 100토큰짜리 답을 얻으려 해도, 이전 19개 턴 동안 축적된 80,000토큰을 매번 프롬프트로 재전송해야 합니다.

- **비용 문제**: 80,000토큰을 입력으로 넣을 때, 프롬프트 캐싱(Prompt Caching) 미스나 세션 단절이 발생하면 단 한 번의 에이전트 도구 호출에 0.1~$0.5달러가 소모됩니다. 이 루프가 100번 반복되면 단순 실험 하나에 수십 달러가 소비됩니다.
- **지연 시간(Latency) 문제**: 입력 토큰량이 커질수록 트랜스포머의 Prefill 단계(KV 캐시 생성 및 프롬프트 연산) 처리가 길어집니다. 이는 첫 글자가 출력되기까지의 시간인 **TTFT(Time to First Token)**를 수초에서 십수초까지 지연시켜 실시간 상호작용 경험을 심각하게 저하시킵니다.

### 2. 주의력 집중 저하 (Lost in the Middle & Attention Decay)
컨텍스트 길이가 길어질수록 셀프 어텐션(Self-Attention) 메커니즘의 집중도가 희석됩니다. 연구 논문 *'Lost in the Middle'*에 따르면, LLM은 프롬프트의 맨 앞(System Instruction)과 맨 뒤(Recent User Query)에 위치한 정보는 잘 반영하지만, **프롬프트의 중간 영역(20~80% 지점)에 존재하는 세부 정보나 constraints를 쉽게 간과**하는 U자형 주의력 곡선을 보입니다. 에이전트가 5턴 전에 확인했던 파일 경로나 에러 로그의 핵심 원인을 까먹고 환각(Hallucination)을 일으키는 원인이 바로 이 때문입니다.

### 3. 도구 실행 결과의 비대함 (Tool Observation Bloat)
에이전트가 실행하는 도구의 입력/출력값(Observation)은 일반 사람 간의 대화보다 훨씬 비대합니다. 예를 들어 `pytest` 실행 결과, `npm install` 로그, `cat src/main.rs`로 읽어들인 소스 코드 원본 등은 단 한 번의 실행으로 5,000~20,000토큰을 단번에 차지합니다. 이러한 불투명하고 단순 출력에 불과한 데이터가 대화 큐에 그대로 잔재해 있으면 정작 에이전트가 추론해야 할 공간이 소진됩니다.

### 4. 하네스(Harness)의 역할
**하네스(Harness)**란 LLM API 외부에서 입력과 출력을 감싸며 에이전트의 생명주기와 상태를 제어하는 애플리케이션 프레임워크입니다. 하네스는 토큰 카운팅, 도구 호출 중계, 안전장치(Guardrails) 적용과 함께 **컨텍스트 윈도우의 실시간 감시 및 압축 관리자(Context Compactor)** 역할을 수행합니다.

![컨텍스트 압축 파이프라인 흐름도](./images/AI/context-compression-in-ai-harness-1.png)

---

## 하네스가 컨텍스트를 줄이는 4가지 대표 방식

하네스는 토큰 버젯(Token Budget) 초과 위험을 감지하면 다음 4가지 핵심 압축 전략을 단계별 또는 하이브리드로 적용합니다.

### 1. 도구 출력 결과의 선제적 절단 (Observation Trimming)

에이전트가 도구를 호출하여 반환받은 raw text(Observation)는 실제 사용자의 지시사항보다 압축 및 삭제 리스크가 적습니다. 하네스는 도구 응답 메시지(`role: "tool"` 또는 `role: "observation"`)가 생성되는 즉시 미리 정해둔 최대 글자 수나 토큰 수를 넘는지 검사합니다.

- **Head & Tail 절단**: 로그 출력의 경우 앞쪽 1,000자와 뒤쪽 1,000자만 남기고 중간을 `... [중략: N개 줄 및 M개 문자 삭감됨] ...` 형태로 잘라냅니다.
- **라인 기반 필터링**: `grep` 패턴이나 정규식을 활용하여 에러 메시지(`ERROR`, `FAIL`, `Exception`)가 포함된 라인만 남기고 일반 `INFO` 로그는 제거합니다.

```python
def trim_observation(content: str, max_chars: int = 3000) -> str:
    """도구 실행 결과(Observation)의 길이를 감지하여 상하단만 보존하고 절단합니다."""
    if len(content) <= max_chars:
        return content
    
    half_limit = max_chars // 2
    head = content[:half_limit]
    tail = content[-half_limit:]
    omitted_bytes = len(content) - max_chars
    
    return f"{head}\n\n... [하네스에 의해 {omitted_bytes} 자 절단됨] ...\n\n{tail}"
```

### 2. 슬라이딩 윈도우 (Sliding Window Trimming)

대화 이력 배열(Message List)에서 가장 오래된 대화 턴을 순차적으로 삭제하는 방식입니다. 단순한 FIFO(First-In, First-Out) 방식을 적용하면 시스템 프롬프트(System Prompt)와 사용자의 최초 목표(Initial Goal)까지 삭제되어 에이전트가 방황하게 됩니다.

따라서 하네스는 **고정 영역(Pinned Messages)**과 **휘발성 영역(Volatile Messages)**을 분리합니다.

- **Pinned Zone**: 시스템 프롬프트, 사용자 최초 지시사항, 핵심 환경 변수
- **Sliding Zone**: 중간 대화 및 도구 실행 이력 (버젯 초과 시 삭제)
- **Protected Zone**: 최근 N개(예: 4~6개)의 메시지 턴 (최신 문맥 보존)

```json
[
  {"role": "system", "content": "당신은 리팩토링 에이전트입니다... (PINNED)"},
  {"role": "user", "content": "main.py의 메모리 누수를 해결해줘 (PINNED)"},
  {"role": "user", "content": "1번째 파일 탐색 결과 (TRIMMED / DELETED)"},
  {"role": "assistant", "content": "2번째 분석 진행 중 (TRIMMED / DELETED)"},
  {"role": "user", "content": "최근 3턴 메시지 (PROTECTED)"},
  {"role": "assistant", "content": "최근 3턴 메시지 (PROTECTED)"}
]
```

### 3. 하이브리드 메시지 요약 (Summarization & Compaction)

전체 컨텍스트 토큰이 임계치(예: 최대 허용 윈도우의 70%)에 다다르면, 하네스는 메인 작업 루프를 잠시 멈추고 **요약 전용 소형/고속 LLM(예: GPT-4o-mini, Claude 3 Haiku)**을 호출합니다.

이전의 중간 대화 이력들을 읽고 **"지금까지 탐색한 정보, 완료된 작업, 현재 직면한 문제, 남아있는 목표"**를 정형화된 요약문으로 작성합니다. 작성된 요약문은 단 하나의 `system` 또는 `user` 메시지로 변환되어 기존 중간 메시지 10~30개를 대체합니다.

- **계층적 요약 (Hierarchical Summarization)**: 요약본이 지속적으로 늘어날 경우, '요약본들'을 다시 종합 요약하는 방식을 사용합니다.

### 4. 구조화 상태 추출 (Structured State Extraction)

텍스트 중심의 요약이 가지는 모호함을 극복하기 위해, 에이전트 대화 내역 자체를 버리고 **JSON 형태의 '상태 메모리 객체(State Schema)'만 관리**하는 전략입니다. LangGraph나 AutoGPT 계열의 최신 하네스 구조에서 채택하는 방식입니다.

하네스는 매 턴마다 또는 특정 시점마다 LLM에게 메시지 이력을 바탕으로 현재 프로젝트의 상태(State)를 업데이트하도록 요청합니다.

```json
{
  "project_goal": "Python Flask 앱의 DB 커넥션 풀 누수 수정",
  "analyzed_files": ["app.py", "db/connection.py"],
  "identified_bugs": [
    {
      "file": "db/connection.py",
      "line": 42,
      "issue": "cursor.close() 누락"
    }
  ],
  "completed_tasks": ["의존성 패키지 확인", "버그 위치 특정"],
  "pending_tasks": ["커넥션 닫기 코드 추가", "pytest 실행"]
}
```
프롬프트 전송 시 이전의 수십 개 메시지는 모두 버리고, 위의 JSON 구조체 하나만 시스템 프롬프트 하단에 삽입하여 실행합니다.

---

### 컨텍스트 압축 전략 4종 비교표

| 압축 전략 | 압축율 (Compression Rate) | 지연 시간 영향 (Latency Impact) | 정보 손실 위험 (Information Loss Risk) | 구현 난이도 | 적합한 사용 케이스 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Observation Trimming** | 중 (30~50%) | 즉시 (No LLM Call) | 낮음 (단순 로그 절단) | 하 | CLI 명령 실행 결과, 대용량 소스파일 읽기 |
| **2. Sliding Window** | 고 (50~80%) | 즉시 (No LLM Call) | 높음 (중간 맥락 단절) | 미진한 짝 검증 시 위험 | 단발성 단순 Q&A, 연속성 낮은 탐색 작업 |
| **3. LLM Summarization** | 매우 고 (70~90%) | 높음 (요약 API 호출 필요) | 보통 (환각 및 추론 오차 가능) | 중 | 다단계 코딩 루프, 장기 텍스트 리서치 |
| **4. Structured State** | 극대 (80~95%) | 중간 (State Update 호출) | 매우 낮음 (정형 데이터 유지) | 상 | 자율 주행, 복잡한 에이전트 시스템 |

![단순 자르기 대 요약 압축 비교](./images/AI/context-compression-in-ai-harness-2.png)

---

## 파이썬 하네스로 컨텍스트 압축 구현해 보기

아래 코드는 실제 프로덕션 하네스 구축 시 활용되는 **메시지 토큰 계산, 도구 호출 짝(Tool Call Pair) 유지 validation, Observation 절단, 그리고 슬라이딩 요약 파이프라인**을 구현한 파이썬 예제입니다.

```python
import tiktoken
from typing import List, Dict, Any, Optional

class AgentContextHarness:
    def __init__(
        self,
        model_name: str = "gpt-4o",
        max_budget_tokens: int = 3000,
        trigger_threshold_ratio: float = 0.8,
        max_observation_chars: int = 1500
    ):
        self.model_name = model_name
        self.max_budget_tokens = max_budget_tokens
        self.trigger_threshold = int(max_budget_tokens * trigger_threshold_ratio)
        self.max_observation_chars = max_observation_chars
        
        try:
            self.encoder = tiktoken.encoding_for_model(model_name)
        except KeyError:
            self.encoder = tiktoken.get_encoding("cl100k_base")
            
        self.messages: List[Dict[str, Any]] = []

    def count_text_tokens(self, text: str) -> int:
        """텍스트의 정확한 토큰 수 계산"""
        if not text:
            return 0
        return len(self.encoder.encode(text))

    def count_message_tokens((self, message: Dict[str, Any]) -> int:
        """메시지 객체 1개의 토큰 계산 (Role, Content, Tool Calls 포함)"""
        num_tokens = 4  # message format overhead
        for key, value in message.items():
            if key == "content" and value:
                num_tokens += self.count_text_tokens(str(value))
            elif key == "role":
                num_tokens += self.count_text_tokens(str(value))
            elif key == "tool_calls":
                for tc in value:
                    num_tokens += self.count_text_tokens(tc["function"]["name"])
                    num_tokens += self.count_text_tokens(tc["function"]["arguments"])
        return num_tokens

    def get_total_tokens(self) -> int:
        return sum(self.count_message_tokens(m) for m in self.messages)

    def add_message(self, role: str, content: str, tool_calls: Optional[List] = None, tool_call_id: Optional[str] = None):
        """메시지 추가 시 Observation 선제 절단 및 압축 체크 실행"""
        # 1. Observation Trimming
        if role == "tool" and content:
            content = self._trim_observation(content)

        msg = {"role": role, "content": content}
        if tool_calls:
            msg["tool_calls"] = tool_calls
        if tool_call_id:
            msg["tool_call_id"] = tool_call_id

        self.messages.append(msg)
        self._enforce_context_budget()

    def _trim_observation(self, text: str) -> str:
        """1단계: Observation 절단 기법"""
        if len(text) <= self.max_observation_chars:
            return text
        
        half = self.max_observation_chars // 2
        omitted = len(text) - self.max_observation_chars
        return f"{text[:half]}\n\n[... 하네스: {omitted}자 생략됨 ...]\n\n{text[-half:]}"

    def _enforce_context_budget(self):
        """2단계 및 3단계: 임계치 도달 시 압축 파이프라인 작동"""
        current_tokens = self.get_total_tokens()
        if current_tokens < self.trigger_threshold:
            return

        print(f"\n⚠️  [Harness Alert] 토큰 임계치 초과 ({current_tokens} / {self.trigger_threshold} tokens). 압축을 개시합니다.")

        # 고정 영역(System 및 Initial User Request) 분리
        system_idx = -1
        initial_user_idx = -1
        for idx, m in enumerate(self.messages):
            if m["role"] == "system" and system_idx == -1:
                system_idx = idx
            elif m["role"] == "user" and initial_user_idx == -1:
                initial_user_idx = idx

        pinned_indices = set(filter(lambda x: x != -1, [system_idx, initial_user_idx]))
        
        # 최근 4개 메시지는 보호 (Protected Zone)
        protected_limit = max(0, len(self.messages) - 4)
        
        compress_candidates = []
        for i in range(len(self.messages)):
            if i not in pinned_indices and i < protected_limit:
                compress_candidates.append(i)

        if not compress_candidates:
            print("❌ [Harness Error] 압축 대상 메시지가 없습니다. 최근 메시지가 너무 큽니다.")
            return

        # 압축 유효성 검사: tool_calls와 tool 응답 짝(Pair) 깨짐 방지
        valid_cut_point = self._find_safe_cut_point(compress_candidates)
        
        target_to_compress = self.messages[:valid_cut_point]
        targets_actually_compressed = [m for i, m in enumerate(target_to_compress) if i not in pinned_indices]
        
        if not targets_actually_compressed:
            return

        # 요약 수행 (실무에서는 소형 LLM API 호출)
        summary_text = self._mock_llm_summarize(targets_actually_compressed)

        # 메시지 큐 재구제
        pinned_messages = [self.messages[i] for i in sorted(list(pinned_indices)) if i < valid_cut_point]
        remaining_messages = self.messages[valid_cut_point:]
        
        summary_msg = {
            "role": "system",
            "content": f"📋 [이전 작업 요약 및 메모리 압축본]\n{summary_text}"
        }

        self.messages = pinned_messages + [summary_msg] + remaining_messages
        print(f"✅ [Harness Success] 압축 완료! 새 토큰 수: {self.get_total_tokens()} tokens\n")

    def _find_safe_cut_point(self, candidates: List[int]) -> int:
        """tool_calls 메시지와 tool 메시지 간의 의존성을 파악하여 안전한 자르기 인덱스를 구함"""
        cut_point = candidates[-1] + 1
        # 잘라내려는 마지막 지점이 tool 메시지이거나, tool_calls가 분리되는 지점인지 확인
        while cut_point < len(self.messages):
            msg = self.messages[cut_point - 1]
            # 만약 직전 메시지가 assistant의 tool_calls라면 해당 tool 응답까지 포함해야 함
            if msg.get("role") == "assistant" and "tool_calls" in msg:
                cut_point += 1
            else:
                break
        return cut_point

    def _mock_llm_summarize(self, target_messages: List[Dict[str, Any]]) -> str:
        """LLM 기반 요약 흉내 (실제 운영 시 openai.ChatCompletion 호출)"""
        action_count = len(target_messages)
        return (
            f"- 중간 메시지 {action_count}개가 요약되었습니다.\n"
            "- 수행된 주요 작업: 소스코드 구조 분석 및 디버깅 로그 확인 완료\n"
            "- 핵심 발견 사항: DB 연결부 커넥션 풀 누수 가능성 확인\n"
            "- 상태: 원본 지시사항과 최신 메시지 문맥은 완벽 유지됨."
        )

# ==========================================
# 실행 테스트 코드
# ==========================================
if __name__ == "__main__":
    harness = AgentContextHarness(max_budget_tokens=500, trigger_threshold_ratio=0.7)

    # 1. 시스템 프롬프트 및 사용자 초기 지시
    harness.add_message("system", "당신은 백엔드 시스템 자율 리팩토링 에이전트입니다.")
    harness.add_message("user", "src/server.py 파일의 메모리 누수 버그를 찾아서 고쳐주세요.")

    # 2. 루프를 돌며 많은 양의 도구 실행 및 대화 누적
    for i in range(1, 4):
        print(f"--- 턴 {i} 진행 중 (현재 토큰: {harness.get_total_tokens()}) ---")
        
        # Assistant의 Tool Call
        harness.add_message(
            role="assistant",
            content=f"{i}번째 파일 탐색을 위해 스크립트를 실행합니다.",
            tool_calls=[{
                "id": f"call_abc_{i}",
                "type": "function",
                "function": {"name": "read_file", "arguments": f'{{"path": "src/module_{i}.py"}}'}
            }]
        )
        
        # Tool의 실행 결과 (비대함)
        big_log = f"def process_{i}():\n" + ("    print('processing data...')\n" * 30) + f"    # end of module {i}"
        harness.add_message(
            role="tool",
            content=big_log,
            tool_call_id=f"call_abc_{i}"
        )

    print(f"최종 최종 남아있는 메시지 개수: {len(harness.messages)}")
```

---

## 여기서 많이 막힌다: 하네스 압축 구현 시 주의할 실무 함정

에이전트 하네스의 컨텍스트 압축 메커니즘을 설계할 때 현업에서 가장 자주 조우하며 실작동을 멈추게 만드는 5가지 실무 함정입니다.

### 1. 정확한 파일 경로와 라인 번호가 요약 과정에서 유실됨

- **현상**: LLM 요약 모델이 대화 내용을 축약할 때 `src/auth/jwt_provider.py`와 같은 명확한 경로를 "인증 관련 소스 파일"처럼 모호한 텍스트로 치환해 버립니다. 압축 직후 에이전트는 파일의 위치를 잊어버리고 대상 파일을 재탐색하거나 잘못된 위치에 파일을 새로 생성하는 환각(Hallucination)에 빠집니다.
- **해결책**:
  요약 프롬프트에 **절대적 불변 파싱 규칙(Immutable Extraction Rule)**을 지정해야 합니다.
  ```markdown
  [요약 지시사항]
  다음 대화를 요약하되, 아래의 요소는 절대로 축약하거나 생략하지 말고 
  원본 문자열 그대로 <KEEP> 태그 안에 유지하십시오:
  1. 파일 경로 및 디렉토리명 (예: src/config.py)
  2. 함수명, 클래스명, 변수명 (예: calculate_hash())
  3. 에러 코드 및 정확한 행 번호 (예: Line 142)
  ```

### 2. 도구 호출 ID(Tool Call ID)의 유출로 인한 스키마 에러

- **현상**: OpenAI / Anthropic 등의 Function Calling 규격에서는 `assistant` 메시지가 `tool_calls` 필드를 포함하고 있으면, 바로 다음 메시지는 반드시 해당 `tool_call_id`에 대응하는 `tool` role 메시지여야 합니다. 
  만약 단순 슬라이딩 윈도우나 어설픈 요약 로직이 `assistant (tool_calls)`만 남겨두고 뒤의 `tool` 응답을 삭제하거나, 반대로 `tool` 응답만 남겨두면 LLM API는 즉각 `400 Bad Request (Invalid message sequence)` 에러를 뱉으며 전체 에이전트 루프가 붕괴됩니다.
- **해결책**:
  메시지 삭제 및 압축 범위를 정할 때 **[Assistant Tool Call - Tool Response]**를 하나의 불가분 원자 단위(Atomic Unit)로 그룹화하여 처리해야 합니다. 그룹의 일부만 삭제 대상에 포함된다면 해당 그룹 전체를 요약 영역으로 밀어 넣거나 잘라내어야 합니다.

### 3. 반복되는 요약으로 인한 정보 왜곡 (Recursive Degradation)

- **현상**: 긴 에이전트 루프에서 압축이 3회, 4회 지속적으로 누적 발생하면 "요약본의 요약본의 요약본"이 생성됩니다. 이는 '복사본의 복사본'을 만드는 것과 같아서, 회차가 거듭될수록 왜곡이 증폭되고 처음의 핵심 지시사항이 심각하게 마모(Context Rot)됩니다.
- **해결책**:
  - **계층적 상태 동기화**: 요약문을 다시 요약하지 않고, **초기 사용자 목표 + 지속 업데이트되는 JSON State Memory + 최근 5개 메시지** 구조를 고정 유지합니다.
  - **Checkpoint 기반 복원**: 5~10턴마다 에이전트 상태의 스냅샷(Checkpoint)을 DB에 저장하고, 압축 시 시스템 프롬프트를 재동기화하는 방식을 취합니다.

### 4. 토큰 계산기의 미스매치 (Tokenizer Mismatch)

- **현상**: Python에서 `len(text.split())`이나 글자 수 기반(`len(text)/4`)으로 단순 계산하여 토큰 한계치를 관리하다가, 실제 API 서버의 BPE(Byte Pair Encoding) 토크나이저 계산 결과와 차이가 발생하여 버젯 한계 직전에 `ContextWindowExceeded` 파탈 에러가 발생합니다. 특히 한국어, 일본어 및 JSON 특수문자는 글자 수 대비 토큰 비율이 영문보다 2~3배 높습니다.
- **해결책**:
  타겟 LLM에 맞는 정확한 토크나이저 라이브러리(`tiktoken`, `@anthropic-ai/tokenizer` 등)를 의존성에 포함해야 하며, API 모델의 Max Context가 128k(131,072 토큰)일 경우 하네스의 내부 임계치 버젯은 항상 **10~15%의 안전 마진(Safety Buffer)**을 둔 110k 토큰 수준에서 압축 작업을 트리거하도록 설정해야 합니다.

### 5. 비동기 도구 실행 및 하네스 상태 경합 (State Race Condition)

- **현상**: 멀티스레드 또는 비동기(`asyncio`) 환경에서 에이전트가 여러 도구를 동시에(Parallel Tool Calling) 수행하고 있을 때 하네스 압축 노드가 개입하면, 아직 결과를 반환하지 않은 도구의 `tool_call_id` 메시지가 상태에서 지워지는 경합 조건(Race Condition)이 발생합니다.
- **해결책**:
  하네스 내에 메시지 변형(Mutation) Lock을 걸어두고, 실행 중인 모든 비동기 도구 호출이 완수되어 `tool` 응답 메시지가 메시지 큐에 완전히 수신 처리된 정적 상태(Quiescent State)에서만 압축 파이프라인을 구동하도록 보장해야 합니다.

---

## 정리

하네스 기반의 효율적인 컨텍스트 압축 시스템 구축을 위한 **3대 황금 규칙**입니다.

1. **무거운 도구 출력(Observation)부터 절단하라**: 에이전트와 LLM 간 대화 흐름을 건드리는 요약(Summarization)보다는, raw logs, raw response text를 먼저 잘라내는 것이 환각 및 스키마 깨짐 위험을 크게 줄여줍니다.
2. **시스템 프롬프트, 최초 지시, 최신 턴은 절대 보호하라**: 프롬프트의 맨 앞(Goal)과 맨 뒤(Current Context)는 모델의 어텐션이 가장 높은 구간입니다. 슬라이딩 윈도우 및 요약을 적용할 때 이 구간은 락(Pinning/Protected)을 걸어야 작업의 연속성을 확보할 수 있습니다.
3. **텍스트 요약에만 의존하지 말고 정형 상태(Structured State)를 관리하라**: 파일 경로, 수정 목록, 남아있는 퀘스트 큐 등 정밀함이 요구되는 데이터는 자연어 요약에 맡기지 말고, JSON schema 기반 상태 구조체에 보존하여 프롬프트로 주입해야 합니다.

---

## 참고 자료

- [LangChain Documentation - Trimming & Filtering Messages](https://python.langchain.com/docs/how_to/trim_messages/)
- [Anthropic Prompt Engineering - Context Window & Prompt Caching Optimization](https://docs.anthropic.com/en/docs/build-with-claude/prompt-engineering/overview)
- [OpenAI API Reference - Function Calling & Message Structures](https://platform.openai.com/docs/guides/function-calling)
- [Lost in the Middle: How Language Models Use Long Contexts (Liu et al., 2023)](https://arxiv.org/abs/2307.03172)
