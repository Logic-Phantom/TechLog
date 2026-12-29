---
date: '2026-12-30'
title: '에이전트는 어떻게 지난 대화를 기억하고 활용할까'
categories: ['AI', 'Agent']
summary: '대화가 길어져도 잊지 않는 에이전트 설계법'
thumbnail: './images/AI/agent-short-term-and-long-term-memory.png'
comments: true
---
# 에이전트는 어떻게 지난 대화를 기억하고 활용할까

> 대화가 길어지면 앞 내용을 잊어버리는 AI 에이전트에게 단기 기억과 장기 기억을 부여하는 아키텍처 패턴을 알아봅니다.

## 30초 요약
- **단기 기억(Short-term Memory)**은 현재 진행 중인 세션 안의 대화 맥락과 컨텍스트 윈도우를 의미하며, 세션이 끝나면 사라집니다.
- **장기 기억(Long-term Memory)**은 외부 데이터베이스에 핵심 정보를 저장하고 필요할 때 검색하여 다시 불러오는 구조입니다.
- 두 기억 체계를 결합해야 에이전트가 긴 작업을 수행할 때 문맥을 잃지 않고 사용자 개인화 서비스를 지속할 수 있습니다.

## 왜 단순 대화 목록 전달로는 한계가 올까

거대 언어 모델(LLM) 자체는 이전 대화를 스스로 기억하지 않는 **무상태(Stateless)** 시스템입니다. 우리가 흔히 사용하는 챗봇은 지금까지 주고받은 메시지 목록을 매 요청마다 프롬프트에 담아 다시 보내는 방식으로 '기억하는 척'을 합니다.

하지만 대화가 길어지거나 에이전트가 수십 차례 도구(Tool)를 호출하는 복잡한 태스크를 수행할 때, 이 단순 직렬화 방식은 심각한 엔지니어링 병목에 직면합니다.

```math
\text{Total Tokens} = \sum_{i=1}^{N} \left( T_{\text{system}} + T_{\text{tools}} + \sum_{j=1}^{i} (T_{\text{user}, j} + T_{\text{assistant}, j}) \right)
```

위 공식처럼 $N$번째 턴(Turn)까지 대화가 누적될 때 전달되는 전체 토큰 수는 대화 턴 수에 따라 이차 함수($O(N^2)$) 형태로 비대해집니다.

1. **토큰 비용 폭증**: 대화 턴 수가 늘어날수록 입력 토큰(Input Tokens) 수 가 급격하게 증가합니다. 예를 들어, 턴당 평균 1,000토큰이 발생하는 도구 호출 기반 대화에서 50번째 턴에 다다르면 단 한 번의 모델 요청에만 50,000토큰 이상이 소모되며 이는 고스란히 API 비용 부담으로 이어집니다.
2. **컨텍스트 윈도우 초과 (Context Window Overflow)**: 모델이 처리할 수 있는 최대 토큰 입력을 초과하면 HTTP 400 오류가 발생하거나, 애플리케이션 임의로 이전 기록을 절삭(Truncate)하면서 가장 중요한 초기 지침(System Prompt)이나 핵심 제약 조건이 손실됩니다.
3. **정보의 혼선 (Lost in the Middle 현상)**: Stanford 연구팀(Liu et al., 2023)의 실험에 따르면, LLM은 컨텍스트 윈도우의 시작 부분(Head)과 끝 부분(Tail)에 있는 정보는 잘 기억하지만, 긴 컨텍스트의 **중간(Middle) 영역에 위치한 정보의 인출 정확도는 최대 50% 이상 급락**합니다.

| 비교 항목 | 단순 대화 목록 전달 (Naive History Append) | 메모리 계층화 관리 (Tiered Memory Architecture) |
| :--- | :--- | :--- |
| **토큰 복잡도** | $O(N^2)$ (턴 수 비례 기하급수적 증가) | $O(1)$ 또는 $O(K)$ (상수 범위 내 제어) |
| **추론 지연 시간 (Latency)** | 턴 수 증가에 따라 TTFT(First Token Time) 증가 | 최적화된 컨텍스트 크기로 일정 수준 유지 |
| **세션 간 지속성** | 세션 종료 시 기억 파기 (Stateless) | 외부 저장소를 통해 영구 보존 (Stateful) |
| **정보 정확도** | 컨텍스트 중간 정보 유실 (Lost in the Middle) | 시맨틱 검색 기반으로 핵심 정보 정확히 주입 |
| **최대 대화 가능 턴** | 제한적 (보통 20~30턴 이내 한계) | 이론상 무제한 (장기 저장소 연동) |

![단기 기억 전용 아키텍처와 장기 기억 결합 아키텍처의 비교 도식](./images/AI/agent-short-term-and-long-term-memory-1.png)

## 인간의 두뇌를 닮은 기억 시스템 구분

AI 에이전트 아키텍처에서 기억은 뇌과학과 컴퓨터 운영체제(RAM/SSD) 구조를 벤치마킹하여 크게 세 가지 유형으로 나뉩니다.

```
+-----------------------------------------------------------------------+
|                         Agent Memory Engine                           |
+-----------------------------------------------------------------------+
        |                                   |
        v                                   v
+-----------------------+   +-------------------------------------------+
| Short-term Memory     |   | Long-term Memory                          |
| (RAM / In-Context)    |   | (Disk / Vector DB & Relational DB)        |
| - Sliding Window      |   +-------------------------------------------+
| - Summarization       |           |                           |
+-----------------------+           v                           v
                            +-------------------+   +-------------------+
                            | Episodic Memory   |   | Semantic Memory   |
                            | (Past Execution)  |   | (Facts / Profile) |
                            +-------------------+   +-------------------+
```

### 1. 단기 기억 (Short-term Memory / Working Memory)
- **역할**: 현재 진행 중인 작업의 바로 직전 맥락, 최근 주고받은 몇 개의 대화 메시지, 도구 실행 결과.
- **저장 위치**: LLM의 컨텍스트 윈도우 (메모리 버퍼 및 인메모리 세션 state).
- **특징**: 빠른 접근 속도를 가지지만 capacity(용량) 한계가 존재하며 세션이 종료되면 지워집니다.

### 2. 일화적 장기 기억 (Episodic Long-term Memory)
- **역할**: 과거에 에이전트가 경험했던 이벤트, 에러 해결 과정, 작업 실행의 시퀀스 로그.
- **예시**: "지난주 사용자가 PostgreSQL 15 버전에서 레퍼런스 무결성 에러를 해결하기 위해 실행했던 SQL 튜닝 시나리오".
- **저장 위치**: Vector DB (Chroma, Pinecone, Qdrant 등) 또는 Document Database.
- **특징**: "어떤 일이 언제 어떤 순서로 발생했는가"에 대한 시간적/맥락적 추적 정보 보관.

### 3. 의미적 장기 기억 (Semantic Long-term Memory)
- **역할**: 정제된 사실(Facts), 일반화된 지식, 사용자 개인화 프로필 및 선호도.
- **예시**: "사용자는 파이썬보다 타입스크립트를 선호함", "운영 DB 서버의 포트는 5432임".
- **저장 위치**: Relational DB(PostgreSQL), Key-Value Store(Redis), Knowledge Graph(Neo4j).
- **특징**: 대화의 맥락 문장을 털어내고 명제(Fact Statement) 형태로 추출되어 원자적으로 저장됨.

| 기억 구분 | 접근 속도 (Latency) | 저장 매체 (Storage) | 생명 주기 (Lifespan) | 주요 데이터 구조 (Schema Example) |
| :--- | :--- | :--- | :--- | :--- |
| **단기 기억** | $< 1\text{ms}$ | In-Memory (RAM / LLM Prompt) | 단일 세션 내 | `List[ChatMessage]` |
| **일화적 장기 기억** | $10\sim 50\text{ms}$ | Vector DB / Log Store | 영구적 | `Embedding Vector + Task Log Metadata` |
| **의미적 장기 기억** | $5\sim 20\text{ms}$ | RDB / KV Store / Graph DB | 영구적 (명시적 삭제 시까지) | `Key-Value`, `Entity-Relation Triple` |

다음은 의미적 장기 기억과 일화적 장기 기억의 데이터베이스 저장 스키마 예시입니다.

```sql
-- 의미적 장기 기억 (Semantic Memory) 테이블 스키마 예시
CREATE TABLE agent_semantic_memory (
    memory_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id VARCHAR(64) NOT NULL,
    entity_subject VARCHAR(100) NOT NULL, -- 예: "user_preference"
    predicate VARCHAR(100) NOT NULL,      -- 예: "preferred_language"
    object_value TEXT NOT NULL,           -- 예: "TypeScript"
    confidence_score FLOAT NOT NULL DEFAULT 1.0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 일화적 장기 기억 (Episodic Memory) Payload Schema (JSON)
{
  "episode_id": "ep_8921a9f0",
  "session_id": "sess_20241024_01",
  "timestamp": "2024-10-24T14:32:00Z",
  "task_goal": "PostgreSQL DB 접속 타임아웃 오류 수정",
  "action_sequence": [
    {"step": 1, "action": "check_config", "result": "max_connections reached"},
    {"step": 2, "action": "restart_pool", "result": "success"}
  ],
  "outcome_summary": "DB 연결 풀 최대 수치 증설 및 접속 풀 재설정으로 타임아웃 해결",
  "embedding": [-0.0124, 0.0891, "... (1536 dimensions)"]
}
```

## 단기 기억 관리 패턴: 무거워지는 컨텍스트 다이어트하기

단기 기억을 효율적으로 다스리기 위해서는 컨텍스트 윈도우 한계 내에서 토큰 예산(Token Budget)을 체계적으로 분배해야 합니다. 일반적으로 추천하는 토큰 예산 구조는 다음과 같습니다.

- **System Prompt & Tool Definitions**: 20%
- **Short-term Memory (Window/Summary)**: 50%
- **Retrieved Long-term Context**: 15%
- **Output Generation Margin**: 15%

```
+-------------------------------------------------------------------+
| Total Context Window (e.g., 8,192 Tokens)                        |
+-------------------------------------------------------------------+
| [System & Tools: 20%] | [Short-term: 50%] | [LTM: 15%] | [Out:15%] |
+-------------------------------------------------------------------+
```

### 슬라이딩 윈도우 (Sliding Window)
가장 최근의 $N$개 메시지만 남기고 이전 대화를 삭제하는 방식입니다. 단순하고 빠르게 동작하지만, 초기 시스템 프롬프트나 치명적인 제약사항이 밀려나지 않도록 보호하는 로직이 추가되어야 합니다.

### 대화 요약 (Conversation Summarization)
대화가 일정 토큰 한계(예: 컨텍스트 용량의 70%)를 초과하면 이전 대화 내역을 소형/고속 LLM(예: GPT-4o-mini, Claude 3 Haiku)에 전달하여 핵심 내용으로 압축합니다.

다음은 시스템 프롬프트와 최신 메시지를 보호하면서 토큰 예산 초과 시 이전 메시지들을 자동 요약하고 관리하는 파이썬 코드 예시입니다.

```python
import tiktoken
from typing import List, Dict, Any

class ManagedShortTermMemory:
    def __init__(self, max_token_limit: int = 4096, summary_trigger_ratio: float = 0.75):
        self.max_token_limit = max_token_limit
        self.trigger_threshold = int(max_token_limit * summary_trigger_ratio)
        self.tokenizer = tiktoken.get_encoding("cl100k_base")
        self.system_prompt: Dict[str, str] = {
            "role": "system",
            "content": "너는 유능한 개발 보조 에이전트이다. 사용자의 요구사항을 정확히 수행하라."
        }
        self.summary_context: str = ""
        self.messages: List[Dict[str, str]] = []

    def count_tokens(self, text: str) -> int:
        return len(self.tokenizer.encode(text))

    def get_total_tokens(self) -> int:
        total = self.count_tokens(self.system_prompt["content"])
        if self.summary_context:
            total += self.count_tokens(f"이전 대화 요약: {self.summary_context}")
        for msg in self.messages:
            total += self.count_tokens(msg["content"])
        return total

    def mock_llm_summarize(self, old_messages: List[Dict[str, str]]) -> str:
        """이전 메시지들을 하나의 요약문으로 압축하는 LLM 호출 (가상 구현)"""
        raw_text = " ".join([m["content"] for m in old_messages])
        # 실무에서는 LLM API를 호출하여 요약문 생성
        return f"[압축됨] 사용자와 개발 관련 대화를 진행함. 주요 언급 내용: {raw_text[:100]}..."

    def add_message(self, role: str, content: str):
        self.messages.append({"role": role, "content": content})
        
        # 토큰 임계값 초과 시 요약 실행
        if self.get_total_tokens() > self.trigger_threshold:
            self._compress_memory()

    def _compress_memory(self):
        # 최신 4개 메시지는 원본 그대로 보존 (Recent Window Preservation)
        if len(self.messages) <= 4:
            return
            
        messages_to_summarize = self.messages[:-4]
        self.messages = self.messages[-4:]
        
        new_summary = self.mock_llm_summarize(messages_to_summarize)
        if self.summary_context:
            self.summary_context += f" | {new_summary}"
        else:
            self.summary_context = new_summary
            
        print(f"[Memory System] 대화 요약 완료. 현재 소모 토큰: {self.get_total_tokens()}")

    def get_context_for_llm(self) -> List[Dict[str, str]]:
        final_payload = [self.system_prompt]
        if self.summary_context:
            final_payload.append({
                "role": "system", 
                "content": f"[이전 대화 맥락 요약]: {self.summary_context}"
            })
        final_payload.extend(self.messages)
        return final_payload
```

## 장기 기억 시스템 아키텍처 구현

장기 기억 아키텍처는 단기 기억의 윈도우 범위를 벗어난 정보를 수집, 저장 및 인출하는 파이프라인으로 구축됩니다.

![장기 기억 검색과 저장 프로세스를 보여주는 흐름도](./images/AI/agent-short-term-and-long-term-memory-2.png)

### 1. 관찰 및 추출 (Observation & Extraction)
에이전트 턴이 종료될 때마다 배경에서 **Fact Extractor Engine**이 작동합니다. 사용자 입력과 에이전트 응답 쌍을 분석하여 지속적인 보존 가치가 있는 지식(Fact)을 JSON 구조로 추출합니다.

```json
{
  "should_store": true,
  "memories": [
    {
      "category": "user_preference",
      "fact": "사용자는 테일윈드 CSS(Tailwind CSS) 사용을 선호함",
      "importance_score": 0.85
    }
  ]
}
```

### 2. 저장 및 임베딩 (Storage & Embedding)
추출된 메모리는 텍스트 임베딩 모델(예: `text-embedding-3-small`)을 거쳐 벡터화되며, 메타데이터와 함께 Vector DB 및 RDB에 동시에 저장됩니다.

검색 정확도를 높이기 위해 지열 감쇄(Recency Decay) 공식을 적용한 중요도 점수($Score$)를 실시간으로 계산할 수도 있습니다.

```math
Score = Similarity(q, d) \times \mathrm{e}^{-\lambda \cdot \Delta t} \times Importance
```

- $Similarity(q, d)$: 코사인 유사도
- $\lambda$: 시간에 따른 기억 감쇄율 상수 (예: 0.01)
- $\Delta t$: 기억 저장 후 경과 시간(시간 단위)
- $Importance$: 추출 시 부여된 중요도 점수 ($0.0 \sim 1.0$)

### 3. 회상 및 검색 (Recall & Retrieval)
사용자로부터 새로운 요청이 진입하면, 단기 기억에 올리기 전 **Memory Retriever**가 진입 질문을 쿼리로 변환하여 장기 기억 DB에서 상위 $K$개의 관련 기억(Relevant Memories)을 인출합니다. 인출된 기억은 컨텍스트 프롬프트의 `[참조 장기 기억]` 섹션에 주입됩니다.

## 직접 해보기: 메모리 계층을 갖춘 에이전트 루프

단기 기억(슬라이딩 요약 버퍼)과 장기 기억(키-값 및 시맨틱 매칭)을 결합하여 대화 맥락을 완벽하게 다스리는 실전 파이썬 에이전트 클래스를 구현해 봅니다.

```python
import json
import math
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional

class VectorAndFactMemoryStore:
    """장기 기억 저장소 (In-Memory Mock Vector/Fact Store)"""
    def __init__(self):
        self.store: List[Dict[str, Any]] = []

    def save(self, fact: str, category: str, importance: float = 0.5):
        entry = {
            "id": f"mem_{len(self.store) + 1}",
            "fact": fact,
            "category": category,
            "importance": importance,
            "created_at": datetime.now(timezone.utc)
        }
        self.store.append(entry)
        print(f" -> [LTM Storage Saved] [{category}] {fact} (Importance: {importance})")

    def search(self, query: str, top_k: int = 2) -> List[Dict[str, Any]]:
        results = []
        query_words = set(query.split())
        
        for item in self.store:
            fact_words = set(item["fact"].split())
            overlap = len(query_words.intersection(fact_words))
            
            # 시간 감쇄 계산 (Recency Decay)
            hours_passed = (datetime.now(timezone.utc) - item["created_at"]).total_seconds() / 3600.0
            recency_decay = math.exp(-0.01 * hours_passed)
            
            # 단순 유사도 점수 계산
            sim_score = (overlap + 0.1) * item["importance"] * recency_decay
            results.append((sim_score, item))

        results.sort(key=lambda x: x[0], reverse=True)
        return [doc for score, doc in results[:top_k] if score > 0.1]

class AdvancedMemoryAgent:
    def __init__(self):
        self.short_term_memory: List[Dict[str, str]] = []
        self.long_term_store = VectorAndFactMemoryStore()
        self.system_prompt = "너는 사용자의 개인 설정을 기억하고 도밍 작업을 지원하는 전문 에이전트이다."

    def extract_and_store_long_term_facts(self, user_input: str):
        """특정 패턴 감지 및 명제 추출 로직"""
        keywords_pref = ["선호해", "좋아해", "써", "사용해", "파이썬", "타입스크립트"]
        if any(kw in user_input for kw in keywords_pref):
            if "타입스크립트" in user_input or "TypeScript" in user_input:
                self.long_term_store.save("사용자는 주 언어로 TypeScript 사용을 강력히 선호함", "preference", 0.9)
            elif "파이썬" in user_input or "Python" in user_input:
                self.long_term_store.save("사용자는 백엔드 언어로 Python을 선호함", "preference", 0.8)

    def process_turn(self, user_input: str) -> str:
        print(f"\n[User Input]: {user_input}")

        # 1. 배경 명제 추출 로직 수행
        self.extract_and_store_long_term_facts(user_input)

        # 2. 질문 관련 장기 기억 검색 (Recall)
        retrieved_memories = self.long_term_store.search(user_input, top_k=2)
        ltm_context = ""
        if retrieved_memories:
            facts_str = "\n".join([f"- {m['fact']}" for m in retrieved_memories])
            ltm_context = f"\n\n[회상된 장기 기억 정보]:\n{facts_str}"

        # 3. 프롬프트 동적 조립 (Dynamic Prompt Construction)
        prompt_payload = f"System: {self.system_prompt}{ltm_context}\n"
        
        # 단기 기억 최근 3턴 결합
        for msg in self.short_term_memory[-6:]:
            prompt_payload += f"{msg['role']}: {msg['content']}\n"
        prompt_payload += f"user: {user_input}\nassistant:"

        # 4. 가상 LLM 응답 생성
        if "언어" in user_input or "기억" in user_input:
            if retrieved_memories:
                response = f"네, 주 기억에 따르면 {retrieved_memories[0]['fact']}라는 점을 잘 알고 있습니다."
            else:
                response = "이전에 말씀해 주신 관련 기억이 아직 존재하지 않습니다."
        else:
            response = f"'{user_input}' 메시지를 정상 처리했습니다."

        # 5. 단기 기억 세션 버퍼 업데이트
        self.short_term_memory.append({"role": "user", "content": user_input})
        self.short_term_memory.append({"role": "assistant", "content": response})

        return response

# Execution Example
if __name__ == "__main__":
    agent = AdvancedMemoryAgent()
    
    # 턴 1: 장기 기억에 저장될 파이프라인 자극
    agent.process_turn("나는 개발 언어로 TypeScript를 주력으로 선호해.")

    # 턴 2: 일반 대화 (단기 기억 축적)
    agent.process_turn("오늘 날씨가 참 좋네.")

    # 턴 3: 장기 기억 인출 테스트
    response = agent.process_turn("내가 어떤 프로그래밍 언어 좋아한다고 했었지?")
    print(f"[Agent Response]: {response}")
```

## 여기서 많이 막힌다: 실무 개발 시 빠지기 쉬운 함정

### 1. 모호한 정보를 장기 기억에 다 넣는 문제
사용자의 단순 감정 표현("아 오늘 피곤하네", "안녕")까지 Vector DB에 저장하면 검색 노이즈(Search Noise)가 늘어나 정작 중요한 요구사항 인출을 방해합니다.

- **해결책**: 정보 평가 프롬프트(Importance Rating Evaluator)를 둬서 중요도 점수가 **0.7 이상**인 정보만 장기 기억에 파싱하여 저장합니다.

```python
# 중요도 평가 프롬프트 예시
EVALUATION_PROMPT = """
다음 대화 내용에서 향후 대화 및 작업 수행 시 지속적으로 참조해야 할 중요한 가치가 있는 사실(Fact)이 포함되어 있는지 평가하라.
Score 범주는 0.0 ~ 1.0 이다. 0.7 이상인 경우에만 should_store를 true로 하라.

대화: "{user_input}"
JSON 형식으로만 응답하라: {"should_store": boolean, "score": float, "extracted_fact": string}
"""
```

### 2. 모순되는 기억의 업데이트 실패 (Memory Conflict & Staleness)
사용자가 과거에는 "Vue.js 써요"라고 했다가, 몇 달 후 "이제 React로 완전히 전향했어요"라고 말할 때 두 기억이 모두 Vector DB에 존재하면 시맨틱 검색 시 충돌(Conflict)이 일어납니다.

- **해결책**: **기억 갱신/반추(Memory Reflection & CRU)** 알고리즘을 도입해야 합니다. 새로 저장하려는 기억이 기존 기억과 모순되는지 검증하고, 기존 기억의 상태를 `is_active=False`로 변경하거나 삭제 처리합니다.

```python
def resolve_memory_conflict(existing_memories: List[Dict], new_fact: str):
    """기존 기억과 신규 기억 간 충돌 검증 및 업데이트 알고리즘"""
    for memory in existing_memories:
        # LLM을 활용한 모순 여부 확인 (Contradiction Detection)
        is_contradictory = check_contradiction(memory["fact"], new_fact)
        if is_contradictory:
            print(f"[Conflict Resolved] 기존 기억 무효화: {memory['fact']}")
            memory["is_active"] = False
            memory["invalidated_at"] = datetime.now(timezone.utc)
```

### 3. 과도한 벡터 검색 비용과 지연 (Latency & Token Cost Overhead)
사용자의 매 입력 마다 Vector DB 검색 및 텍스트 임베딩을 수행하면 네트워크 Round-Trip으로 인해 지연 시간(Latency)이 200~500ms 이상 추가됩니다.

- **해결책**: **조건부 인출(Conditional Retrieval / Memory Router)**을 도입합니다. 단기 기억만으로 대화 흐름을 이어갈 수 있는 일반 대화에는 장기 기억 검색을 건너뛰고, "이전", "기억", "지난번 설정", "내 프로필" 등의 키워드가 포함되거나 의도 분류기(Intent Classifier)가 장기 참조가 필요하다고 판정한 경우에만 Vector Search를 트리거합니다.

| 프레임워크 / 솔루션 | 단기 기억 지원 | 장기 기억(Vector/Semantic) 지원 | 메모리 충돌 해결 (Reflection) | 특징 및 적합한 유즈케이스 |
| :--- | :--- | :--- | :--- | :--- |
| **LangChain Memory** | `ConversationBufferWindowMemory` | `VectorStoreRetrieverMemory` | 직접 구현 필요 | 빠른 프로토타이핑 및 표준 래퍼 제공 |
| **MemGPT (AutoGPT/Letta)** | OS 계층형 (RAM/Disk) 모사 | 지원 (Paging 기법) | 자체 내장 (Self-Editing) | 독립적 장기 임무 수행 에이전트 구축 |
| **Zep (Mem0)** | 자동 세션 다이제스트 | 지원 (Fact Extraction) | 자동 갱신 (Automatic Update) | 프로덕션 환경의 고성능 외장 메모리 서버 |

## 정리

- **단기 기억**은 작업 세션 동안 유지되는 컨텍스트 윈도우이며, 토큰 예산 관리와 슬라이딩 요약 기법으로 정제해야 합니다.
- **장기 기억**은 에이전트의 경험과 지식을 외부 저장소(Vector DB, RDB)에 보관하고 검색하여 재사용하는 메커니즘입니다.
- 오염된 기억 저장 방지(Importance Thresholding), 모순 기억 갱신(Reflection), 조건부 인출 로직을 적용해야 안정적인 실무 에이전트를 구축할 수 있습니다.

## 참고 자료
- [LangChain Conceptual Guide - Memory](https://python.langchain.com/docs/concepts/memory/)
- [LlamaIndex Memory Modules](https://docs.llamaindex.ai/en/stable/module_guides/deploying/agents/)
- [MemGPT: Towards LLMs as Operating Systems (Packer et al., 2023)](https://arxiv.org/abs/2310.08560)
- [Lost in the Middle: How Language Models Use Long Contexts (Liu et al., 2023)](https://arxiv.org/abs/2307.03172)
