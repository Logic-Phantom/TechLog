---
date: '2026-12-07'
title: 'AI는 왜 대화가 길어지면 앞말을 잊어버릴까'
categories: ['AI', 'LLM']
summary: '글자를 숫자로 세는 토큰과 창문의 한계'
thumbnail: './images/AI/token-and-context-window-limits.png'
comments: true
---
# AI는 왜 대화가 길어지면 앞말을 잊어버릴까

> 거대 언어 모델이 글자를 인식하는 최소 단위인 토큰과, 한 번에 기억할 수 있는 시야의 한계인 컨텍스트 윈도우를 살펴봅니다.

## 30초 요약
- 인공지능(LLM)은 문맥과 글자를 인간처럼 연속적으로 기억하지 않으며, 바이트 단위로 쪼개진 정수 번호인 **'토큰(Token)'**의 나열로만 세상을 인식합니다.
- 모델이 한 번의 추론 연산에서 동시에 조망할 수 있는 입력과 출력 토큰의 총합을 **'컨텍스트 윈도우(Context Window)'**라고 부릅니다.
- 트랜스포머의 셀프 어텐션(Self-Attention)은 토큰 수 $N$에 대해 $O(N^2)$의 연산량과 메모리(KV 캐시)를 요구하므로 윈도우를 무한정 늘릴 수 없습니다.
- 대화가 누적되어 윈도우 한도를 초과하면 하네스(제어 레이어)가 과거 토큰을 삭제하므로, AI는 과거 지침을 '망각'하는 것이 아니라 물리적으로 '전달받지 못해' 잊어버립니다.
- 긴 대화 환경에서도 정체성을 유지하려면 슬라이딩 윈도우, 시스템 프롬프트 고정, 롤링 요약, RAG 기반 외부 메모리 분리 기법을 적절히 결합해야 합니다.

## 긴 대화를 나누다 보면 AI가 바보가 되는 순간
AI 챗봇과 복잡한 리팩터링 작업을 진행하거나 수십 페이지에 달하는 제품 요구사항 명세서(PRD)를 검토하다 보면 당혹스러운 순간을 겪게 됩니다. 분명 세 턴 전에 "모든 응답은 반드시 사내 공통 카멜케이스(camelCase) 규칙을 준수하고 타입스크립트로 작성해줘"라고 엄격한 지침을 내렸음에도, 대화가 대여섯 차례 더 오간 뒤에는 스네이크케이스(snake_case)로 작성된 파이썬 코드를 덤덤하게 내놓기 일쑤입니다.

사용자는 종종 AI를 살아있는 지성체처럼 상상하여, 한 번 주입된 지침이 머릿속 장기 기억 영역에 차곡차곡 쌓여 이어지는 대화 전체를 지배할 것이라 기대합니다. 그러나 **현존하는 상용 거대 언어 모델(LLM)은 내부 상태를 유지하지 않는 완전한 무상태(Stateless) 시스템**으로 동작합니다. 

사용자가 웹 브라우저나 API 콘솔에서 새 메시지를 전송할 때, 모델의 백엔드 하네스는 이전 대화의 기억을 조회하는 것이 아닙니다. 지금까지 누적된 모든 시스템 지시어, 사용자 입력, 모델의 직전 응답 텍스트를 통째로 긁어모아 거대한 단일 배열(Payload)을 만든 뒤, 모델의 추론 엔진에 매번 완전히 새로운 문맥으로 통째로 밀어 넣습니다.

```json
{
  "model": "gpt-4o",
  "messages": [
    {"role": "system", "content": "당신은 프론트엔드 전문 아키텍트입니다. camelCase만 사용하세요."},
    {"role": "user", "content": "유저 프로필 컴포넌트 구조를 설계해줘."},
    {"role": "assistant", "content": "interface UserProfileProps { ... }"},
    {"role": "user", "content": "여기에 팔로워 수 표시 배지도 추가해줘."},
    {"role": "assistant", "content": "const followerCountBadge = ..."},
    {"role": "user", "content": "스타일링 코드를 작성해줘."}
  ]
}
```

이 요청 배열의 전체 크기가 모델에 물리적으로 할당된 가용 시야, 즉 **컨텍스트 윈도우(Context Window)**를 넘어서는 순간 시스템은 가장 오래된 메시지부터 차례대로 잘라내어 버립니다. 결국 AI가 변덕을 부려 규칙을 어긴 것이 아니라, "camelCase만 사용하라"는 최초의 시스템 메시지나 초기 지침이 모델의 추론 계산기 안에 아예 입력값으로 투입조차 되지 못한 것입니다.

이 현상을 정확히 제어하고 실무 시스템을 안정화하려면, 텍스트가 모델 안에서 수치화되는 단위인 '토큰(Token)'의 처리 원리와, 어텐션 행렬의 하드웨어 한계인 '컨텍스트 윈도우'의 수학적 배경을 이해해야 합니다.

![자연어 입력부터 BPE 토크나이저 분할, 정수 ID 변환, 컨텍스트 윈도우 적재까지의 순서도](./images/AI/token-and-context-window-limits-1.png)

## 글자도 단어도 아닌 토큰의 정체
자연어 처리 신경망은 한글의 닿소리·홀소리나 영문 알파벳의 형태를 직접 해석할 수 없습니다. 컴퓨터 신경망은 오직 고정된 크기의 실수 벡터와 행렬 곱셈만을 계산할 수 있기 때문에, 텍스트를 숫자로 치환하는 변환 장치가 반드시 선행되어야 합니다. 이 변환 장치를 **토크나이저(Tokenizer)**라 부르며, 쪼개진 텍스트의 기본 단위 조각을 **토큰(Token)**이라 부릅니다.

현대 LLM은 대부분 **BPE(Byte Pair Encoding)**나 **WordPiece** 계열의 서브워드(Subword) 분할 알고리즘을 사용합니다. BPE는 자주 함께 등장하는 바이트(Byte) 덩어리를 통계적으로 병합하여 고유한 정수 ID(Vocab ID)를 부여하는 방식입니다.

예를 들어 영문 텍스트에서 널리 쓰이는 `learning`이라는 단어는 단일 토큰으로 처리될 수 있지만, 드물게 쓰이는 합성어나 전문 용어인 `hyperparameterization`은 `["hyper", "parameter", "ization"]`처럼 여러 개의 서브워드 토큰 조각으로 나뉩니다.

### 한국어와 다국어 토크나이징의 오버헤드
영문권 데이터셋을 주축으로 구축된 토크나이저 어휘 사전(Vocab Size 32,000 ~ 100,000개 수준)을 사용할 경우, 한국어와 같은 비라틴어권 문자는 극심한 토큰 팽창을 겪게 됩니다.

한글 한 글자는 UTF-8 규격에서 3바이트를 차지합니다. 어휘 사전에 특정 한글 음절이나 복합 형태소가 충분히 등재되어 있지 않으면, 토크나이저는 한 글자를 여러 바이트 단위로 쪼개어 인식하게 됩니다.

| 텍스트 샘플 | 문자 수 | cl100k_base (GPT-4) 토큰 수 | o200k_base (GPT-4o) 토큰 수 | 텍스트 대비 토큰 팽창 비율 |
| :--- | :--- | :--- | :--- | :--- |
| `"Hello, world!"` | 13자 | 4 토큰 | 4 토큰 | 0.31 토큰/글자 |
| `"안녕하세요, 세상!"` | 11자 | 8 토큰 | 5 토큰 | 0.45 ~ 0.72 토큰/글자 |
| `"컨텍스트 윈도우 최적화 기법"` | 15자 | 19 토큰 | 10 토큰 | 0.66 ~ 1.26 토큰/글자 |
| `"def process_data(user_id):"` | 26자 | 7 토큰 | 7 토큰 | 0.27 토큰/글자 |

위 표에서 볼 수 있듯, 어휘집 크기를 20만 개로 확장한 최신 `o200k_base` 토크나이저에 와서야 한국어 토큰 효율이 크게 개선되었습니다. 구형 토크나이저(`cl100k_base` 등)에서는 동일한 정보량을 전달함에도 영문에 비해 2~3배 이상의 토큰을 소모했습니다. 이는 곧 2~3배 빠른 컨텍스트 윈도우 고갈과 API 비용 청구로 직결됩니다.

다음은 파이썬의 `tiktoken` 라이브러리를 활용해 실제로 문자열이 어떤 정수 배열로 인코딩되고 디코딩되는지 분석하는 실무 예제 코드입니다.

```python
import tiktoken

def analyze_token_breakdown(text: str, encoding_name: str = "o200k_base"):
    """
    주어진 텍스트를 지정된 토크나이저로 인코딩하여 토큰별 상세 내역을 출력합니다.
    """
    enc = tiktoken.get_encoding(encoding_name)
    token_ids = enc.encode(text)
    
    print(f"=== 토큰화 분석: {encoding_name} ===")
    print(f"입력 문자열: '{text}' (문자 길이: {len(text)}자)")
    print(f"총 토큰 수: {len(token_ids)}개")
    print("-" * 50)
    print(f"{'Token ID':<12} | {'Decoded Piece':<20} | {'Byte Length'}")
    print("-" * 50)
    
    for tid in token_ids:
        # 각 토큰 ID를 실제 바이트 스트링 및 문자열로 디코딩
        raw_bytes = enc.decode_single_token_bytes(tid)
        decoded_piece = enc.decode([tid])
        print(f"{tid:<12} | {repr(decoded_piece):<20} | {len(raw_bytes)} bytes")
        
    # 글자 수 대비 토큰 비율 계산
    ratio = len(token_ids) / len(text) if len(text) > 0 else 0
    print(f"\n글자당 토큰 비율: {ratio:.2f} tokens/char")

if __name__ == "__main__":
    sample_text = "API 비용과 컨텍스트 한계"
    analyze_token_breakdown(sample_text)
```

이 코드를 실행해 보면, 공백과 조사가 분합되는 형태에 따라 각 한글 낱말이 어떻게 정수 ID 매핑 테이블로 잘게 분해되는지 눈으로 확인할 수 있습니다. 인공지능에게 텍스트 입력이란 곧 이러한 정수 벡터가 고차원 임베딩 공간에 투영되는 시발점입니다.

## 윈도우는 왜 무한히 커질 수 없을까
모델이 단일 추론 주기에서 동시에 처리할 수 있는 최대 토큰 한도를 **컨텍스트 윈도우(Context Window)**라고 합니다. 여기에는 사용자가 전달한 입력(Prompt) 토큰뿐 아니라, 모델이 생성해야 하는 응답(Completion) 토큰의 길이까지 모두 합산되어 상한선 규칙이 적용됩니다.

최근의 LLM들은 128k(약 13만 토큰), 1M(약 100만 토큰), 나아가 2M 토큰의 컨텍스트를 지원한다고 발표하고 있습니다. 책 수십 권 분량의 텍스트를 통째로 집어넣을 수 있는 사양입니다. 그렇다면 엔지니어링 기술을 고도화하여 1억 토큰, 10억 토큰짜리 윈도우를 만들면 대화의 망각 현상을 영구히 해결할 수 있을까요?

여기에는 트랜스포머 아키텍처 특유의 **$O(N^2)$ 계산 복잡도**와 **GPU 메모리(VRAM)의 물리적 한계**라는 근본적인 장벽이 가로막고 있습니다.

### 1. 셀프 어텐션(Self-Attention)의 계산 비용
트랜스포머의 핵심 엔진은 모든 입력 토큰이 서로 다른 모든 토큰을 교차 참조하는 스케일드 닷 프로덕트 어텐션(Scaled Dot-Product Attention)입니다.

$$\text{Attention}(Q, K, V) = \text{softmax}\left(\frac{QK^T}{\sqrt{d_k}}\right)V$$

여기서 시퀀스 길이가 $N$일 때, Query 행렬($N \times d_k$)과 Key 행렬의 전치($d_k \times N$)를 곱하는 과정에서 필연적으로 $N \times N$ 크기의 어텐션 가중치 맵이 생성됩니다.

- 토큰 수가 $N = 4,000$일 때: $4,000^2 = 1.6 \times 10^7$ 연산 요소
- 토큰 수가 $N = 32,000$일 때: $32,000^2 \approx 1.02 \times 10^9$ 연산 요소 (약 64배 증가)
- 토큰 수가 $N = 128,000$일 때: $128,000^2 \approx 1.63 \times 10^{10}$ 연산 요소 (약 1,024배 증가)

FlashAttention과 같은 타일링(Tiling) 기반 커널 최적화 기술 덕분에 $N \times N$ 전체 행렬을 HBM(고대역폭 메모리)에 매번 쓰지 않고 SRAM 안에서 온라인 소프트맥스로 연산할 수 있게 되었지만, 근본적인 연산 플롭스(FLOPs)의 이차함수적 증가는 피할 수 없습니다.

### 2. KV 캐시(Key-Value Cache) 메모리 폭증
더 심각한 실무적 병목은 자기회귀(Autoregressive) 생성 단계에서 발생하는 **KV 캐시**입니다. LLM은 한 번에 한 토큰씩 단어를 생성하므로, 매 스텝마다 이전 토큰들의 Key와 Value 행렬을 다시 계산하지 않도록 GPU VRAM에 캐싱해 둡니다.

단일 요청에 대해 필요한 KV 캐시 메모리 크기는 다음 공식으로 계산할 수 있습니다.

$$\text{KV Cache Memory (Bytes)} = 2 \times 2 \times n_{\text{layers}} \times n_{\text{heads}} \times d_{\text{head}} \times N \times \text{Bytes per Parameter}$$

예를 들어 Llama-3-70B 모델(80개 레이어, GQA 적용으로 8개의 KV 헤드, 헤드 차원 128, FP16 2바이트)을 기준으로 128k 컨텍스트 윈도우를 가득 채운 단 하나의 요청이 발생시킬 때 필요한 KV 캐시 메모리를 계산해 보겠습니다.

```text
2 * 2 * 80 (레이어) * 8 (KV 헤드) * 128 (헤드 차원) * 131,072 (토큰) * 2 (바이트)
= 85,899,345,920 바이트 ≈ 약 80 GB
```

놀랍게도 단 **한 명의 사용자**가 128k 토큰을 가득 채워 대화를 요청하는 순간, 오직 KV 캐시를 적재하는 데에만 80GB VRAM을 갖춘 최고급 서버용 GPU(A100/H100) 1장이 온전히 소진됩니다. 

동시 접속자 수가 100명, 1,000명으로 늘어나면 인프라 비용은 기하급수적으로 폭증합니다. 클라우드 서비스 제공자들이 컨텍스트 윈도우를 무작정 열어두지 못하고 입력 토큰당 과금을 세밀하게 측정하거나 동시 컨텍스트 크기에 제동을 거는 이유가 여기에 있습니다.

| 모델 명칭 | 공식 컨텍스트 윈도우 | 최대 생성 토큰(Completion) | 1M 토큰 입력 시 대략적 비용(API 기준) |
| :--- | :--- | :--- | :--- |
| GPT-4o | 128,000 토큰 | 16,384 토큰 | 약 $2.50 ~ $5.00 |
| Claude 3.5 Sonnet | 200,000 토큰 | 8,192 토큰 | 약 $3.00 |
| Gemini 1.5 Pro | 2,097,152 토큰 | 8,192 토큰 | 약 $3.50 (128k 초과 시 2배 가산) |
| Llama-3.1-70B (Self-hosted) | 128,000 토큰 | 모델 서빙 설정 종속 | H100 80GB GPU 2~4대 클러스터 필요 |

## 건초더미 속 바늘 찾기: 크다고 다 읽는 것은 아니다
컨텍스트 윈도우 수치가 1M이나 2M 토큰에 도달했다고 해서 모델이 그 안에 담긴 모든 정보를 완벽하게 소화할 수 있는 것은 아닙니다. 여기서 엔지니어들이 반드시 맞닥뜨리는 현상이 바로 **Lost in the Middle(중간 실종)** 문제입니다.

스탠포드 대학교 연구진(Liu et al., 2023)은 수만 개의 단어가 포함된 긴 문맥 중간에 특정 사실("건초더미 속의 바늘")을 무작위 위치에 끼워 넣고 정답 회수율을 측정하는 **Needle In A Haystack(NIAH)** 벤치마크를 수행했습니다.

실험 결과, 대부분의 트랜스포머 모델은 텍스트의 앞부분(0~10% 지점)과 가장 뒷부분(90~100% 지점)에 위치한 단서는 매우 높은 확률로 회수했지만, 전체 컨텍스트의 **중앙 부근(30%~70% 지점)**에 삽입된 데이터는 급격한 성능 저하를 보이며 건너뛰거나 망각하는 경향을 나타냈습니다.

```text
검색 정확도(%)
 100 | =====                                     =====
  80 |       ==                                 ==
  60 |         ==                             ==
  40 |           ====                     ====
  20 |               =====================   <- "Lost in the Middle" 구역
   0 +-----------------------------------------
     0% (문서 맨 앞)         50% (문맥 정중앙)        100% (문서 맨 뒤)
```

이와 같은 U자형 성능 곡선이 발생하는 원인은 크게 세 가지로 요약됩니다.

1. **초두 효과(Primacy Effect)**: 모델은 대화의 맨 첫머리에 위치한 시스템 프롬프트(System Prompt)에 높은 어텐션 가중치를 부여하도록 사전 훈련되어 있습니다.
2. **최신 편향(Recency Bias)**: 자기회귀 모델의 특성상 바로 직전에 생성된 토큰 및 최근 발화(Prompt의 마지막 턴)와 높은 상관관계를 유지하려는 경향이 강합니다.
3. **어텐션 점수의 엔트로피 확산**: 시퀀스가 수만 토큰을 넘어가면 소프트맥스 분모가 커지면서 어텐션 가중치가 전체적으로 희석됩니다. 중앙부에 위치한 핵심 제약 조건이나 세부 지침은 배경 노이즈에 파묻혀 버립니다.

대화가 길어지면 초기에 설정했던 중요한 비즈니스 규칙("반드시 한국어로 답할 것", "특정 라이브러리는 import하지 말 것")은 자연스럽게 윈도우의 '중간 영역'으로 밀려납니다. 결과적으로 AI는 그 지침을 잊어버린 것처럼 행동하게 됩니다.

![컨텍스트 윈도우 한계 도달 시 슬라이딩 윈도우 잘라내기와 시스템 요약 유지 비교](./images/AI/token-and-context-window-limits-2.png)

## 대화가 길어질 때 실무에서 컨텍스트를 다루는 법
운영 환경에서 LLM 기반 챗봇이나 자율 에이전트(Agent)를 구축할 때, 단순히 사용자와의 대화 기록을 `messages.append()`로 무한정 늘려 전송하는 것은 시스템 장애를 초래하는 지름길입니다. 실무에서 널리 검증된 3가지 컨텍스트 관리 아키텍처 패턴을 소개합니다.

### 1. 슬라이딩 윈도우와 시스템 프롬프트 고정 (Sliding Window with Pinned System)
가장 보편적이면서도 강력한 기본 패턴입니다. 전체 대화 배열 중 핵심 정체성과 도메인 규칙이 담긴 시스템 메시지(`system`)는 인덱스 0번에 단단히 잠가두고(Pinned), 과거 대화 로그는 가장 최근 발화부터 역순으로 계산하여 허용된 토큰 예산 내에 들어오는 메시지만 슬라이싱합니다.

이때 중요한 것은 **'사용자(user)-어시스턴트(assistant)' 발화 쌍의 정합성**을 깨뜨리지 않고, 도구 호출(Tool Calls) 메시지가 고아(Orphaned) 상태가 되지 않도록 안전하게 잘라내는 로직입니다.

```python
import tiktoken
from typing import List, Dict, Any

def prune_messages_sliding_window(
    messages: List[Dict[str, Any]],
    max_context_tokens: int,
    reserved_output_tokens: int = 2000,
    model_encoding: str = "o200k_base"
) -> List[Dict[str, Any]]:
    """
    시스템 프롬프트를 고정하고, 토큰 한도에 맞추어 최근 대화 위주로 슬라이딩 윈도우를 적용합니다.
    """
    enc = tiktoken.get_encoding(model_encoding)
    allowed_input_budget = max_context_tokens - reserved_output_tokens
    
    # 시스템 메시지와 일반 대화 분리
    system_messages = [m for m in messages if m.get("role") == "system"]
    conversation = [m for m in messages if m.get("role") != "system"]
    
    # 시스템 메시지 토큰 계산 (최소 1개 시스템 프롬프트가 존재한다고 가정)
    system_tokens = 0
    for sm in system_messages:
        system_tokens += len(enc.encode(sm["content"])) + 4 # 메시지 메타데이터 오버헤드 감안
        
    if system_tokens >= allowed_input_budget:
        raise ValueError("시스템 프롬프트 크기가 전체 입력 토큰 예산을 초과합니다.")
        
    remaining_budget = allowed_input_budget - system_tokens
    accumulated_tokens = 0
    selected_conversation = []
    
    # 가장 최근 대화부터 역순으로 거슬러 올라가며 토큰 예산 내에 적재
    for msg in reversed(conversation):
        # 텍스트 콘텐츠 토큰 계산
        content = msg.get("content", "")
        # role, name 등 ChatML 포맷팅 오버헤드로 통상 메시지당 4토큰 가산
        msg_token_cost = len(enc.encode(content)) + 4 
        
        if accumulated_tokens + msg_token_cost > remaining_budget:
            break
            
        selected_conversation.append(msg)
        accumulated_tokens += msg_token_cost
        
    # 역순으로 수집했으므로 시간 순서대로 재정렬
    selected_conversation.reverse()
    
    # 대화의 시작이 assistant 발화로 시작하여 문맥이 어색해지는 현상 방지 (선택적)
    if selected_conversation and selected_conversation[0]["role"] == "assistant":
        selected_conversation.pop(0)
        
    return system_messages + selected_conversation
```

### 2. 중간 요약(Summarization)과 롤링 메모리 (Hierarchical Compaction)
단순 슬라이딩 윈도우는 오래된 대화를 완전히 삭제하므로, 20턴 전에 결정된 "사용자의 계좌번호"나 "목표 마감일" 같은 핵심 파라미터가 소실됩니다.

이를 방지하기 위해 컨텍스트 누적량이 특정 임계치(예: 윈도우 한도의 70%)에 도달할 때마다, 탈락 대상이 되는 오래된 발화 10~20턴을 경량 모델(GPT-4o-mini 등)에 비동기로 전달하여 **구조화된 요약 블록(State Summary)**으로 압축합니다.

```text
[초기 상태]
[시스템 프롬프트] + [대화 1...20턴] -> (토큰 한도 근접)

[압축 후 상태]
[시스템 프롬프트] 
+ [대화 상태 요약: 프로젝트는 React 기반, 사용자 선호 색상은 다크 테마로 확정됨]
+ [최근 대화 21...25턴]
```

```python
from openai import OpenAI

client = OpenAI()

def compress_old_turns_to_summary(
    existing_summary: str,
    turns_to_compress: List[Dict[str, str]]
) -> str:
    """
    오래된 대화 턴들을 분석하여 단일 요약 텍스트로 압축 갱신합니다.
    """
    formatted_dialogue = "\n".join(
        [f"{m['role'].upper()}: {m['content']}" for m in turns_to_compress]
    )
    
    compression_prompt = f"""
    당신은 대화 맥락 압축 전문가입니다.
    기존 대화 요약본과 새롭게 지나간 대화 로그를 검토하여,
    향후 업무 처리에 반드시 필요한 핵심 사실, 결정 사항, 기술적 제약 조건만을 유지한 
    '업데이트된 최신 상태 요약'을 작성하세요.

    [기존 대화 요약본]:
    {existing_summary if existing_summary else "(기존 요약 없음)"}

    [신규 완료된 대화 로그]:
    {formatted_dialogue}

    불필요한 인사말은 제거하고 간결한 글머리 기호(Bullet points) 형식으로 출력하세요.
    """
    
    response = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[{"role": "user", "content": compression_prompt}],
        temperature=0.0
    )
    return response.choices[0].message.content
```

### 3. 외부 저장소 분리와 의미론적 검색 (Semantic Memory / RAG)
대화 세션이 며칠 혹은 몇 달 단위로 지속되는 고도화된 에이전트 시스템에서는 모든 내용을 프롬프트에 담는 방식이 불가능합니다. 이때는 과거 대화 발화들을 임베딩 벡터로 변환하여 벡터 데이터베이스(Chroma, Pinecone, pgvector 등)나 NoSQL 저장소에 기록합니다.

사용자가 새로운 질문을 던졌을 때, 현재 질문과 코사인 유사도(Cosine Similarity)가 높은 과거 대화 기록 3~5개만 핀포인트로 인출(Retrieve)하여 컨텍스트에 '관련 과거 기억'이라는 메타데이터 블록으로 주입합니다.

| 전략 | 장점 | 단점 | 권장 사용 시나리오 |
| :--- | :--- | :--- | :--- |
| **슬라이딩 윈도우** | 구현이 매우 단순하고 지연 시간(Latency) 오버헤드가 없음 | 과거 결정 사항이나 고유 명사가 영구 소실됨 | 단순 Q&A, 짧은 고객 지원 세션 |
| **롤링 요약 (Summary)** | 이전 세션의 주요 맥락을 높은 압축률로 보존 | 요약 과정에서 추가 API 비용 및 호출 지연 발생 | 코딩 어시스턴트, 장시간 기획 회의 |
| **RAG / 외부 저장소** | 수개월 전 나눈 무제한 대화도 검색하여 복원 가능 | 인프라 복잡도 증가 및 검색 실패 시 환각 가능성 | 장기 기억 개인 비서, 사내 지식 에이전트 |

## 여기서 많이 막힌다: 실무 함정

### 1. 문자열 길이(`len()`)로 토큰 수를 어림잡는 실수
개발 초기에 흔히 저지르는 실수는 영문 기준 속설인 `1토큰 ≈ 4글자` 공식을 맹신하고 파이썬 코드를 다음과 같이 작성하는 것입니다.

```python
# [위험한 안티패턴]
if len(prompt_text) > 4000:
    prompt_text = prompt_text[:4000]
```

한국어 문장이나, 특수 기호(`{`, `}`, `[`, `]`, `\n`) 및 들여쓰기가 반복되는 JSON, SQL, YAML 코드는 글자 수 대비 토큰 소모량이 급격히 폭증합니다. 

실제로 4,000글자의 복잡한 파이썬 판다스 전처리 코드는 토크나이저에 따라 6,000~8,000 토큰을 훌쩍 넘길 수 있습니다. 이로 인해 운영 환경에서 모델이 허용하는 최대 입력 한도를 초과하여 예기치 못한 API 런타임 에러(`context_length_exceeded`)를 유발하게 됩니다. 

토큰 한도 검사는 반드시 전용 토크나이저 라이브러리(`tiktoken`, `transformers` 등)를 통해 정수형 토큰 길이를 실측해야 합니다.

### 2. 답변 생성 공간(`max_tokens`) 예산을 윈도우에서 빼두지 않는 문제
컨텍스트 윈도우가 8,192 토큰인 모델에 프롬프트 입력을 8,100 토큰으로 꽉 채워 전달했다고 가정해 보겠습니다. 이 경우 모델이 정상적으로 동작할까요?

아닙니다. 모델이 생성할 수 있는 남은 답변 공간은 고작 92 토큰에 불과합니다. 모델은 문장을 전개하다가 92번째 토큰에서 강제로 답변이 잘려 나가며(`finish_reason: "length"`), 결과물은 불완전한 JSON 형식이 되어 파싱 오류를 일으킵니다.

프롬프트 배열을 구성할 때는 항상 **"모델 총 컨텍스트 한도 - 모델 최대 출력 토큰(max_tokens 설정치) = 실제 허용 가능한 최대 프롬프트 크기"**라는 공식을 엄격히 적용해 안전 마진을 사전에 확보해야 합니다.

```python
# [안전한 컨텍스트 예산 산정 예시]
MODEL_TOTAL_CONTEXT = 128000
MAX_OUTPUT_RESERVED = 4096
SAFETY_MARGIN = 500

# 실제 프롬프트 구성에 할당할 수 있는 최대 상한선
MAX_PROMPT_BUDGET = MODEL_TOTAL_CONTEXT - MAX_OUTPUT_RESERVED - SAFETY_MARGIN
# -> 123,404 토큰 이하로만 메시지 히스토리를 슬라이싱해야 함
```

### 3. 도구 호출(Function / Tool Calling) 스키마 누적으로 인한 윈도우 잠식
현대적인 LLM 에이전트는 날씨 조회, 데이터베이스 쿼리, 이메일 전송 등 수십 개의 도구를 바인딩하여 사용합니다. 그러나 많은 개발자가 **도구의 JSON Schema 명세 자체가 매 요청마다 시스템 프롬프트의 일부로 합산되어 컨텍스트 윈도우를 차지한다**는 사실을 간과합니다.

OpenAPI 스펙이나 복잡한 파라미터 유효성 검사 규칙이 포함된 10개의 도구를 등록하면, 사용자가 "안녕" 한마디만 입력해도 백그라운드에서는 3,000~5,000 토큰의 스키마 명세가 소비됩니다. 

대화 턴이 누적되기도 전에 이미 윈도우의 상당 부분이 도구 스키마로 가득 차버리는 것입니다. 이 문제를 해결하려면 질문의 의도를 먼저 파악하여 연관된 도구 2~3개만 동적으로 프롬프트에 주입하는 **도구 라우팅(Tool Routing)** 설계가 수반되어야 합니다.

### 4. 고아 도구 응답(Orphaned Tool Call)으로 인한 API 오류
컨텍스트를 줄이기 위해 오래된 메시지를 단순히 앞에서부터 잘라내다 보면, 모델이 이전에 생성한 `tool_calls` 요청 메시지는 지워지고 외부 도구가 반환한 `tool` 역할의 결과값 메시지만 히스토리에 덩그러니 남는 상황이 발생합니다.

OpenAI나 Anthropic 등의 표준 API는 `tool` 역할의 메시지 바로 앞에 해당 도구를 호출한 일치하는 `id`의 `tool_calls`가 존재하지 않으면 `400 InvalidRequestError`를 반환합니다. 대화 이력을 트리밍할 때는 단순 인덱스 슬라이싱이 아니라, 함수 호출과 응답 쌍이 온전하게 묶여서 탈락하도록 상태 머신을 점검해야 합니다.

## 정리
1. AI는 인간처럼 뇌 속에 영구적인 대화 기억을 축적하지 않으며, 매번 전체 대화 히스토리를 정수화된 '토큰' 배열로 통째로 재전송받아 연산하는 무상태(Stateless) 구조입니다.
2. 트랜스포머의 셀프 어텐션은 $O(N^2)$의 연산량과 막대한 KV 캐시 메모리를 요구하므로, 물리적 하드웨어 한계로 인해 '컨텍스트 윈도우' 상한선이 제한됩니다.
3. 윈도우가 1M 토큰 이상으로 커지더라도 '중간 실종(Lost in the Middle)' 현상으로 인해 문맥 중앙에 위치한 규칙은 쉽게 망각됩니다.
4. 긴 대화에서도 안정적인 서비스를 제공하려면 시스템 프롬프트를 견고하게 고정하고, 슬라이딩 윈도우, 계층형 롤링 요약, RAG 외부 저장소를 조합해 문맥을 능동적으로 정제해야 합니다.

## 참고 자료
- [OpenAI 공식 가이드: Managing Context and Tokens](https://platform.openai.com/docs/guides/text-generation)
- [Lost in the Middle: How Language Models Use Long Contexts (arXiv:2307.03172)](https://arxiv.org/abs/2307.03172)
- [FlashAttention-2: Faster Attention with Better Parallelism and Work Partitioning (arXiv:2307.08691)](https://arxiv.org/abs/2307.08691)
- [tiktoken: Fast BPE Tokenizer for OpenAI Models (GitHub)](https://github.com/openai/tiktoken)
