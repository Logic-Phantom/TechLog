---
date: '2026-12-24'
title: 'AI 에이전트가 긴 작업 도중 멈춰도 처음부터 다시 하지 않으려면 어떻게 해야 할까'
categories: ['AI', 'Harness']
summary: '중단된 에이전트 작업을 상태 복원으로 이어받는 하네스 설계'
thumbnail: './images/AI/harness-checkpoint-and-progress-logging.png'
comments: true
---
# AI 에이전트가 긴 작업 도중 멈춰도 처음부터 다시 하지 않으려면 어떻게 해야 할까

> 복잡하고 긴 연산을 수행하는 AI 에이전트가 네트워크 오류나 토큰 한계로 중단되어도, 체크포인트와 진행 기록을 활용해 이전 상태부터 바로 이어 실행하도록 하네스를 구성하는 원리를 파악합니다.

## 30초 요약
- **무엇인가요?**: 에이전트의 내부 변수, 함수 호출 이력, 컨텍스트 상태를 중간마다 파일이나 DB에 기록해 두고 오류 시 그 시점부터 복원하는 구조입니다.
- **왜 필요한가요?**: 단일 도구 호출 오류나 타임아웃 때문에 10분 넘게 수행한 대규모 작업을 처음부터 다시 실행하는 비용과 시간 낭비를 막기 위함입니다.
- **언제 쓰나요?**: 코드베이스 전체 리팩터링, 대량의 문서 분석 및 RAG 파이프라인 등 여러 단계를 거치는 긴 작업을 에이전트에 위임할 때 쓰입니다.
- **핵심 이점**: 평균 API 토큰 비용 75~90% 절감, 네트워크 끊김 시 실패 지점 재개(Resume) 가능, 스텝별 멱등성(Idempotency)을 통한 부가 효과 중복 방지.

## 긴 작업을 하다가 AI가 중단되면 왜 난감할까

AI 에이전트에 소스 코드 전체 분석이나 50개 파일 문서 정리 같은 긴 작업을 요청해 본 적이 있나요? 보통 에이전트는 사용자의 요청을 받아 루프를 돌며 필요한 도구를 호출하고 결과를 관찰하는 방식을 취합니다.

하지만 작업이 20단계를 넘어가면 여러 문제가 발생합니다. 중간에 API 네트워크 트래픽 오류가 나거나, 브라우저 연동 샌드박스가 타임아웃을 내거나, 토큰 한도(Context Window)를 초과해 프로세스가 강제 종료될 수 있습니다. 이때 하네스(Harness)에 상태 기록 장치가 없다면 프로세스가 종료되는 순간 메모리에 있던 대화 이력과 중간 결과물도 모두 사라집니다.

사용자는 처음부터 동일한 질문을 다시 던져야 하고, 이미 성공적으로 마쳤던 앞선 19단계의 도구 호출을 똑같이 반복하게 됩니다. 이는 API 비용의 불필요한 지출과 직결되며 전체 작업의 성공률을 낮추는 원인이 됩니다.

### 실제 장애가 발생하는 4가지 주요 원인

1. **API 일시적 네트워크 에러 및 Rate Limit (HTTP 429, 502, 504)**
   - 대규모 언어 모델 API는 순간적인 트래픽 폭주나 서버 내부 처리 지연으로 HTTP 504 Gateway Timeout 또는 HTTP 429 Rate Limit 오류를 반환합니다. exponential backoff 재시도가 하네스 레벨에 구축되어 있지 않으면 통신 단절 시 전체 프로세스가 즉시 붕괴합니다.

2. **토큰 컨텍스트 윈도우 폭발과 비선형적 비용 증가**
   - 50개 이상의 파일 수정 작업을 진행하면서 도구 실행 결과(예: git diff, 수백 줄의 파일 읽기)를 컨텍스트 메모리에 지속해서 쌓으면 128k 토큰 한도를 빠르게 낭비하게 됩니다. 스텝이 진행될수록 1회 LLM 호출당 입력 토큰 비용이 기하급수적으로 증가(Quadratic Cost Growth)하다가 결국 `context_length_exceeded` 에러로 실패합니다.

3. **운영 환경의 샌드박스 및 컨테이너 OOM(Out of Memory) Kills**
   - 에이전트가 로컬 파일 시스템 조작이나 브라우저 자동화(Playwright, Puppeteer)를 병행할 때 메모리 누수가 발생하거나 Docker 컨테이너 메모리 제한(예: 2GB)을 초과하여 프로세스가 `SIGKILL` 신호를 받고 돌연 종료될 수 있습니다.

4. **비결정론적 도구 호출 중단 (Non-deterministic Tool Failures)**
   - 외부 REST API 응답 포맷이 바뀌거나, SSH 세션 연결이 끊기거나, 파일 잠금(File Lock) 경쟁 상태가 발생하는 등 LLM 외부의 인프라 이슈로 특정 스텝의 실행이 영구 무한 루프(Deadlock)에 빠질 수 있습니다.

### 비용 및 시간 손실 구체화 분석

100개 파일 데이터 파이프라인 리팩터링 작업을 45분 동안 실행한 에이전트가 80번째 스텝에서 중단된 상황을 가정해 보겠습니다.

| 항목 | 하네스 미적용 (처음부터 재시작) | 하네스 적용 (체크포인트 재개) | 절감 및 개선 효과 |
| :--- | :--- | :--- | :--- |
| **누적 프롬프트 토큰** | 약 4,800,000 Tokens (전체 재전송) | 약 350,000 Tokens (복원 상태만 전송) | **토큰 소비량 92.7% 감소** |
| **추정 API 비용 (Claude 3.5 Sonnet 기준)** | 약 $14.40 USD / 1회 실패당 | 약 $1.05 USD / 1회 실패당 | **비용 92.7% 절감** |
| **작업 완료까지 소요 시간** | 45분(실패) + 50분(재시도) = 95분 | 45분(실패) + 10분(81~100스텝) = 55분 | **소요 시간 42.1% 단축** |
| **부가 효과 중복 실행 위험** | DB 중복 insert, 이메일 중복 발송 위험 100% | 실행 이력 검증을 통해 부가 효과 중복 차단 | **데이터 정합성 및 안전성 확보** |

![체크포인트 유무에 따른 에이전트 작업 재개 방식 비교 도식](./images/AI/harness-checkpoint-and-progress-logging-1.png)

## 하네스가 상태를 기억하고 복원하는 방식

하네스 레이어에서 에이전트의 상태를 기억하고 복원하기 위해서는 크게 **체크포인트(Checkpoint)**와 **진행 기록(Execution Log)** 두 가지 개념이 함께 작동해야 합니다.

### 1. 상태 스냅샷(State Snapshot)
에이전트가 1회 실행(Micro-step)을 끝낼 때마다 현재 상태를 스냅샷으로 캡처합니다. 상태에는 다음 요소들이 포함됩니다.

- **메모리 및 프롬프트 히스토리**: 모델과 주고받은 메시지 목록 (`system`, `user`, `assistant`, `tool` 역할의 구조화된 JSON 데이터 배열)
- **현재 도구 실행 상태**: 작업에 필요한 로컬 변수, 작업 대상 파일 경로 목록, 임시 작업 버퍼 데이터
- **스킬 및 플래그**: 현재 전체 작업 중 몇 번째 단계(예: 3/10)를 수행 중인지 나타내는 상태 포인터 및 DAG(Directed Acyclic Graph) 진행 그래프 위치 정보

### 2. 진행 기록(Execution Log)
단순히 마지막 상태만 저장하는 것에 그치지 않고, 지금까지 에이전트가 어떤 도구를 어떤 인자로 호출해서 어떤 결과를 받았는지를 부가 효과(Side Effect)와 함께 부기합니다. 외부 API 호출이나 디스크 변경 사항을 추적해야 복원 시 중복 실행을 피할 수 있기 때문입니다.

### 복원 메커니즘 comparison: 스냅샷 vs 이벤트 소싱

에이전트 하네스 구축 시 선택할 수 있는 두 가지 상태 저장 패러다임이 존재합니다.

| 비교 구분 | 스냅샷 방식 (State Snapshotting) | 이벤트 소싱 방식 (Event Sourcing / Execution Log) |
| :--- | :--- | :--- |
| **저장 방식** | 매 스텝 종료 시점의 전체 메모리 객체 통째 직렬화 | 스텝마다 발생한 Delta 이벤트(도구 입력, 도구 출력)만 순차적 Append |
| **저장 용량** | 대화가 길어질수록 파일 크기가 선형/이차함수로 증가 | 개별 이벤트의 크기만 저장하므로 효율적 |
| **복원 속도** | $O(1)$ - 파일 읽기 후 즉시 메모리 복구 | $O(N)$ - 최악의 경우 Step 1부터 모든 이벤트를 재실행(Replay)해야 함 |
| **디버깅 용이성** | 특정 시점의 최종 상태 확인이 용이함 | 에이전트의 타임라인별 의사결정 추론 과정을 완벽 추적 가능 |
| **권장 실무 패턴** | **혼합형(Hybrid)**: 10스텝마다 스냅샷 생성 + 스텝별 이벤트 로그 Append |

![하네스 상태 저장 및 복원 프로세스 흐름도](./images/AI/harness-checkpoint-and-progress-logging-2.png)

## 직접 구현해보는 체크포인트 하네스

Python 환경에서 데이터베이스 연결 없이 표준 라이브러리(`sqlite3`, `json`, `hashlib`) 및 원자적 파일 쓰기 메커니즘을 기반으로, 멱등성과 상태 복원 기능을 완벽히 지원하는 실무형 체크포인트 하네스 코드 예제입니다.

```python harness_runner.py
import sqlite3
import json
import os
import time
import hashlib
from typing import Dict, Any, List, Optional, Callable
from dataclasses import dataclass, asdict

# -------------------------------------------------------------------
# 1. 상태 및 도구 구조 정의
# -------------------------------------------------------------------

@dataclass
class AgentState:
    session_id: str
    current_step: int
    completed_steps: List[str]
    context_window: List[Dict[str, str]]
    variables: Dict[str, Any]
    is_finished: bool = False

class HarnessCheckpointEngine:
    def __init__(self, db_path: str = "harness_checkpoint.db"):
        self.db_path = db_path
        self._init_db()

    def _get_conn(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.execute("PRAGMA journal_mode=WAL;")  # 원자성 및 동시성 향상을 위한 WAL 모드
        return conn

    def _init_db(self):
        with self._get_conn() as conn:
            # 상태 스냅샷 테이블
            conn.execute("""
                CREATE TABLE IF NOT EXISTS agent_snapshots (
                    session_id TEXT PRIMARY KEY,
                    step INTEGER NOT NULL,
                    state_json TEXT NOT NULL,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                );
            """)
            # 도구 호출 멱등성 기록 테이블 (Execution Log)
            conn.execute("""
                CREATE TABLE IF NOT EXISTS tool_execution_logs (
                    execution_hash TEXT PRIMARY KEY,
                    session_id TEXT NOT NULL,
                    tool_name TEXT NOT NULL,
                    inputs_json TEXT NOT NULL,
                    output_json TEXT NOT NULL,
                    executed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                );
            """)
            conn.commit()

    def save_snapshot(self, state: AgentState):
        state_data = json.dumps(asdict(state), ensure_ascii=False, indent=2)
        with self._get_conn() as conn:
            conn.execute("""
                INSERT INTO agent_snapshots (session_id, step, state_json, updated_at)
                VALUES (?, ?, ?, CURRENT_TIMESTAMP)
                ON CONFLICT(session_id) DO UPDATE SET
                    step = excluded.step,
                    state_json = excluded.state_json,
                    updated_at = CURRENT_TIMESTAMP;
            """, (state.session_id, state.current_step, state_data))
            conn.commit()

    def load_snapshot(self, session_id: str) -> Optional[AgentState]:
        with self._get_conn() as conn:
            cursor = conn.execute(
                "SELECT state_json FROM agent_snapshots WHERE session_id = ?", 
                (session_id,)
            )
            row = cursor.fetchone()
            if row:
                data = json.loads(row[0])
                return AgentState(**data)
        return None

    def record_tool_execution(self, session_id: str, tool_name: str, inputs: dict, output: dict) -> str:
        exec_hash = self.generate_execution_hash(session_id, tool_name, inputs)
        with self._get_conn() as conn:
            conn.execute("""
                INSERT INTO tool_execution_logs (execution_hash, session_id, tool_name, inputs_json, output_json)
                VALUES (?, ?, ?, ?, ?);
            """, (exec_hash, session_id, tool_name, json.dumps(inputs), json.dumps(output)))
            conn.commit()
        return exec_hash

    def get_tool_execution(self, session_id: str, tool_name: str, inputs: dict) -> Optional[dict]:
        exec_hash = self.generate_execution_hash(session_id, tool_name, inputs)
        with self._get_conn() as conn:
            cursor = conn.execute(
                "SELECT output_json FROM tool_execution_logs WHERE execution_hash = ?", 
                (exec_hash,)
            )
            row = cursor.fetchone()
            if row:
                return json.loads(row[0])
        return None

    @staticmethod
    def generate_execution_hash(session_id: str, tool_name: str, inputs: dict) -> str:
        raw_str = f"{session_id}:{tool_name}:{json.dumps(inputs, sort_keys=True)}"
        return hashlib.sha256(raw_str.encode("utf-8")).hexdigest()

# -------------------------------------------------------------------
# 2. 하네스 실행기 및 에이전트 루프
# -------------------------------------------------------------------

class AgentHarness:
    def __init__(self, session_id: str, engine: HarnessCheckpointEngine):
        self.session_id = session_id
        self.engine = engine
        self.state = self._restore_or_init_state()

    def _restore_or_init_state(self) -> AgentState:
        loaded = self.engine.load_snapshot(self.session_id)
        if loaded:
            print(f"[Harness] 기존 체크포인트 복원 완료. (현재 스텝: {loaded.current_step})")
            return loaded
        print(f"[Harness] 신규 세션을 생성합니다. (ID: {self.session_id})")
        return AgentState(
            session_id=self.session_id,
            current_step=0,
            completed_steps=[],
            context_window=[{"role": "system", "content": "You are a robust code refactoring agent."}],
            variables={"processed_files": []}
        )

    def execute_tool_idempotent(self, tool_name: str, inputs: dict, tool_func: Callable[[dict], dict]) -> dict:
        """멱등성이 보장된 도구 실행 메소드"""
        cached_result = self.engine.get_tool_execution(self.session_id, tool_name, inputs)
        if cached_result is not None:
            print(f"[Harness Cache] 이미 실행된 도구 호출입니다: {tool_name}({inputs}) -> 캐시된 결과 반환")
            return cached_result

        # 부가 효과가 발생하는 실용 도구 직접 실행
        print(f"[Harness Exec] 도구 실제 실행 중: {tool_name}({inputs})")
        result = tool_func(inputs)
        
        # 로그 기록
        self.engine.record_tool_execution(self.session_id, tool_name, inputs, result)
        return result

    def run_pipeline(self, task_list: List[Dict[str, Any]]):
        try:
            start_idx = self.state.current_step
            for i in range(start_idx, len(task_list)):
                task = task_list[i]
                print(f"\n--- Step {i + 1}/{len(task_list)} 시작: {task['name']} ---")

                # 시뮬레이션용 외부 툴 함수
                def dummy_tool_body(inp):
                    time.sleep(0.5)
                    return {"status": "SUCCESS", "target": inp.get("file"), "written_bytes": 1024}

                # 멱등성 도구 호출 처리
                tool_output = self.execute_tool_idempotent(
                    tool_name="file_writer",
                    inputs={"file": task["file"], "action": task["action"]},
                    tool_func=dummy_tool_body
                )

                # 실패 강제 시뮬레이션 (3번 스텝에서 시스템 다운 상황 연출)
                if i == 2 and self.state.variables.get("simulated_crash_done") is not True:
                    self.state.variables["simulated_crash_done"] = True
                    self.engine.save_snapshot(self.state)
                    raise ConnectionError("[CRASH TEST] 네트워크 통신 장애 발생! 에이전트 프로세스가 멈춥니다.")

                # 상태 업데이트
                self.state.current_step = i + 1
                self.state.completed_steps.append(task["name"])
                self.state.variables["processed_files"].append(task["file"])
                self.state.context_window.append({
                    "role": "assistant",
                    "content": f"Step {i+1} completed with output {tool_output}"
                })

                # 매 Micro-step 종료 시점 원자적 체크포인트 저장
                self.engine.save_snapshot(self.state)
                print(f"[Harness Checkpoint] 스텝 {i + 1} 원자적 저장 완료.")

            self.state.is_finished = True
            self.engine.save_snapshot(self.state)
            print("\n[Harness] 모든 파이프라인 작업이 성공적으로 종료되었습니다.")

        except Exception as e:
            print(f"\n[Harness Alert] 예외 발생으로 실행 중단: {e}")
            print("[Harness] 상태가 안전하게 체크포인트에 저장되었습니다. 재실행하면 이 지점부터 복원됩니다.")

# -------------------------------------------------------------------
# 3. 테스트 실행 (중단 후 복원 데모)
# -------------------------------------------------------------------

if __name__ == "__main__":
    SESSION_KEY = "refactor_job_001"
    db_engine = HarnessCheckpointEngine("agent_harness.db")

    tasks = [
        {"name": "의존성 파싱", "file": "package.json", "action": "read"},
        {"name": "설정 파일 리팩터링", "file": "config.py", "action": "update"},
        {"name": "메인 모듈 리팩터링", "file": "main.py", "action": "rewrite"},
        {"name": "단위 테스트 생성", "file": "test_main.py", "action": "create"}
    ]

    print("=== [1회차 실행: 인위적 크래시 발생 테스트] ===")
    harness_run_1 = AgentHarness(SESSION_KEY, db_engine)
    harness_run_1.run_pipeline(tasks)

    print("\n" + "="*50 + "\n")

    print("=== [2회차 실행: 이전 중단 지점 복원 테스트] ===")
    harness_run_2 = AgentHarness(SESSION_KEY, db_engine)
    harness_run_2.run_pipeline(tasks)
```

### 상운영 환경용 설정 권장 파라미터

- **`WAL (Write-Ahead Logging)` 설정**: SQLite 사용 시 `PRAGMA journal_mode=WAL;` 설정으로 쓰기 잠금 분리를 보장하여 비동기 하네스에서 IO 지연을 80% 이상 줄입니다.
- **체크포인트 저장 주기(Interval)**: 기본값 1 Micro-step (1회 Tool Call 완료 시점). 비용/성능 타협이 필요할 경우 최소 도구 execution 단위로 설정합니다.
- **Retry Exponential Backoff**: API 실패 시 `[1s, 2s, 4s, 8s, 16s]` 간격으로 최대 5회까지 하네스 자체 재시도를 수행한 후 체크포인트를 남기고 중단합니다.

## 여기서 많이 막힌다: 체크포인트 설계 시의 함정

실무에서 하네스에 체크포인트 기능을 도입할 때 자주 겪는 문제점 네 가지와 해결책을 구체화합니다.

### 1. 멱등성(Idempotency)이 깨지는 부가 효과(Side Effect)
이미 3단계에서 외부 파트너 REST API로 결제 전송 웹훅을 쏘거나, AWS S3에 동영상 파일을 업로드했는데, 4단계 실패 후 재시작 시 3단계 상태 복원 지점이 잘못되어 외부 API를 중복 호출하는 경우가 발생합니다.

- **실제 실패 사례**: Git Commit을 수행하는 툴이 체크포인트 복원 재실행 시 동일한 커밋 메시지로 중복 커밋을 계속 생성하여 저장소를 오염시키는 현상.
- **해결 패턴**: 도구 실행 전 입력 인자들의 SHA-256 해시값과 Session ID를 조합하여 `Idempotency-Key`를 생성합니다. 도구 실행 전에 DB 로그를 조회하여 동일 키의 성공 이력이 존재하면 실제 실행을 건너뛰고 (Skip) 이전 반환값을 즉시 주입합니다.

```python
def safe_external_api_call(session_id: str, payload: dict):
    # 1. 인자 기반 멱등성 해시 계산
    idempotency_key = hashlib.sha256(
        f"{session_id}:{json.dumps(payload, sort_keys=True)}".encode()
    ).hexdigest()
    
    # 2. 이미 성공한 이력이 있다면 API 호출 없이 이전 반환값 리턴
    if check_execution_log(idempotency_key):
        return get_execution_result(idempotency_key)
        
    # 3. 실제 외부 부가 효과 수행 및 로그 기록
    response = call_stripe_or_aws_api(payload, headers={"Idempotency-Key": idempotency_key})
    save_execution_log(idempotency_key, response)
    return response
```

### 2. 컨텍스트 폭발과 무거운 상태 파일
에이전트의 대화 히스토리를 매 스텝마다 그대로 다 직렬화해 저장하면, 대화가 길어질수록 체크포인트 파일 용량이 수십 메가바이트로 늘어나고 저장·복원 속도가 급격히 느려집니다.

- **실제 실패 사례**: 도구 출력으로 1MB 크기의 JSON raw log가 들어왔는데 이를 메시지 히스토리에 그대로 축적하여 15스텝만에 체크포인트 파일 하나가 200MB를 넘어선 사례.
- **해결 패턴 (Sliding Window & Truncation)**: 메시지 데이터 크기가 임계치(예: 4,000자)를 넘어가면 하네스가 도구 응답을 디스크 파일로 빼내고(`storage/tool_out_step3.log`), 상태 객체에는 파일 참조 경로만 남깁니다. 대화 히스토리는 최근 5개 메시지만 유지하고 이전 메시지는 요약(Summary) 토큰으로 압축합니다.

```python
def truncate_context_for_snapshot(context_messages: list, max_tokens_limit: int = 8000) -> list:
    """체크포인트 크기 최적화를 위해 과거 히스토리를 요약본으로 교체"""
    if len(context_messages) <= 6:
        return context_messages
        
    system_msg = context_messages[0]
    recent_msgs = context_messages[-5:]
    old_msgs = context_messages[1:-5]
    
    # 과거 대화 메시지들을 요약 텍스트 하나로 묶음
    summary_content = f"[System Notice: {len(old_msgs)}개의 이전 대화가 압축되었습니다. 핵심 목표 유지 중]"
    summary_msg = {"role": "system", "content": summary_content}
    
    return [system_msg, summary_msg] + recent_msgs
```

### 3. 코드나 프롬프트 변경 시 호환성 문제 (Schema Migration Failure)
에이전트 코드의 버전이 업데이트되었는데 과거 버전에 생성된 체크포인트 파일로 작업을 복원하려 하면, 변수 구조가 달라져 `KeyError`나 `AttributeError`가 발생합니다.

- **실제 실패 사례**: v1.0에서는 `state["completed_files"]`가 `list[str]`이었으나 v1.1에서 `list[dict]` 포맷으로 변경됨. 기존 저장된 체크포인트를 읽어오다 에이전트가 즉시 멈추는 현상.
- **해결 패턴 (Schema Versioning)**: 상태 스냅샷에 `schema_version` 필드를 필수로 포함시키고, 하네스가 체크포인트를 로드할 때 버전 미치합 시 마이그레이션 함수를 자동으로 거치도록 작성합니다.

```python
CURRENT_SCHEMA_VERSION = 2

def migrate_state(raw_state: dict) -> dict:
    version = raw_state.get("schema_version", 1)
    
    if version == 1:
        # Version 1 -> Version 2 마이그레이션 로직
        new_files = [{"path": f, "status": "SUCCESS"} for f in raw_state.get("completed_files", [])]
        raw_state["completed_files"] = new_files
        raw_state["schema_version"] = 2
        print("[Harness Migration] 체크포인트 스키마를 v1에서 v2로 마이그레이션했습니다.")
        
    return raw_state
```

### 4. 하네스 저장소 엔진 비교 및 선택 가이드

체크포인트 데이터를 저장할 백엔드를 결정할 때 시스템 규모에 따라 다음 비교표를 참고할 수 있습니다.

| 저장소 백엔드 | 장점 | 단점 | 적합한 사용 환경 |
| :--- | :--- | :--- | :--- |
| **JSON / YAML 파일** | 외부 의존성 없음, human-readable | Atomic 쓰기 구현 필수, Concurrency에 약함 | 단일 개발자 로컬 스크립트, CLI 에이전트 |
| **SQLite (WAL 모드)** | 단일 파일로 동작하며 완전한 ACID 트랜잭션 보장 | 분산 서버 환경에서 파일 공유의 한계 | 단일 노드 프로덕션 에이전트 서버 |
| **Redis** | 극도로 빠른 I/O 속도, TTL(Auto Expiry) 관리 용이 | 메모리 기반이므로 영속성(Persistence) 설정 필수 | 대규모 무상태(Stateless) API 워커 환경 |
| **PostgreSQL (JSONB)** | 완벽한 동시성 제어, 분산 환경 지원, 복잡한 쿼리 가능 | 별도의 DB 인프라 관리 부담 | 엔터프라이즈급 멀티 에이전트 에코시스템 |

## 정리

1. 긴 작업을 수행하는 AI 에이전트의 안정성을 확보하려면 하네스 차원의 **체크포인트와 진행 기록** 저장이 필수적입니다.
2. 매 micro-step마다 상태를 **원자적(Atomic)**으로 저장하여 프로세스 다운 시에도 마지막 정상 상태부터 작업을 바로 재개할 수 있게 합니다.
3. 체크포인트 설계 시 **외부 API 중복 실행(멱등성)** 방지 조치와 **스냅샷 용량 최적화(Sliding Window/Truncation)**, **스키마 마이그레이션**을 함께 반영해야 실무 수준의 하네스를 완성할 수 있습니다.
4. SQLite WAL 모드나 Redis 기반 체크포인터를 구축함으로써 네트워크 불안정이나 API Rate Limit 발생 시에도 비용과 소요 시간을 최대 90% 이상 감축할 수 있습니다.

## 참고 자료
- [LangGraph Persistence Concepts](https://langchain-ai.github.io/langgraph/concepts/persistence/)
- [LlamaIndex Workflows & State Management](https://docs.llamaindex.ai/)
- [SQLite Write-Ahead Logging (WAL) Specification](https://www.sqlite.org/wal.html)
- [Temporal Workflow Execution Engine Architecture](https://docs.temporal.io/concepts/what-is-a-workflow)
