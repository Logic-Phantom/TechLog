---
date: '2026-12-25'
title: 'AI에게 문서를 줄 때 어떻게 잘라야 검색이 잘될까'
categories: ['AI', 'RAG']
summary: '자르는 방식이 RAG 답변 품질을 결정한다'
thumbnail: './images/AI/rag-document-chunking-strategies-comparison.png'
comments: true
---
# AI에게 문서를 줄 때 어떻게 잘라야 검색이 잘될까

> 문서 분할(Chunking)은 검색 증강 생성(RAG) 파이프라인에서 검색 정확도와 모델 답변의 품질을 결정짓는 핵심 설계 단계입니다.

## 30초 요약
- **무엇인가요**: 청킹(Chunking)은 방대한 원본 문서를 임베딩 모델의 벡터 표현 한계와 거대 언어 모델(LLM)의 컨텍스트 윈도우에 맞춰 최적의 의미 단위(Semantic Chunk)로 분할하는 엔지니어링 작업입니다.
- **왜 필요한가요**: 문서를 통째로 넣으면 임베딩 벡터 공간에서 고유 정보가 평균화(Averaging)되어 검색 정확도가 급감하고, 지나치게 잘게 쪼개면 대명사나 서술어의 전후 문맥이 소실되어 LLM이 환각(Hallucination)을 유발합니다.
- **언제 쓰나요**: 사내 규정집, 복합 서식 PDF, API 레퍼런스, 기술 명세서 등 다양한 포맷의 정형·비정형 문서를 RAG 벡터 데이터베이스에 적재할 때 데이터 특성에 따라 전략을 조합해 적용합니다.
- **핵심 수치 가이드**: 일반 텍스트는 500~1,000 토큰(오버랩 10~20%), 미세 질의 검색은 200~400 토큰, 계층형 검색(Parent-Child)은 자식 100~200 토큰 / 부모 1,000~2,000 토큰이 표준 시작점입니다.

---

## 긴 문서를 그냥 넣으면 왜 검색이 망가질까

검색 증강 생성(RAG, Retrieval-Augmented Generation) 시스템을 구축하는 엔지니어들이 흔히 범하는 실수가 있습니다. 최신 고성능 임베딩 모델(`text-embedding-3-large`, `bge-m3` 등)을 도입하고도, 정작 사용자가 질문을 던졌을 때 엉뚱한 문서 조각이 검색되거나 답변이 빗나가는 현상입니다. 대부분 모델 탓을 하며 파인튜닝을 고민하지만, 프로덕션 환경에서 발생하는 검색 실패의 80% 이상은 **문서 분할(Chunking) 단계의 설계 결함**에서 비롯됩니다.

### 1. 벡터 희석(Vector Dilution)과 정보 손실
임베딩(Embedding)은 가변 길이의 텍스트 덩어리를 고정 차원(예: 1536차원, 3072차원)의 단일 수치 벡터로 압축 투영하는 과정입니다. 50페이지짜리 사내 취업규칙 전체를 단 하나의 벡터로 변환한다고 가정해 보겠습니다. 

수학적으로 임베딩 모델의 내부 트랜스포머 레이어는 문서 전반의 어휘와 주의 집중(Self-Attention) 가중치를 압축합니다. 그 결과, 문서의 거시적 주제(예: "이 문서는 인사 규정에 관한 문서이다")는 벡터 공간에 보존되지만, "육아휴직 3개월 차의 급여 지급률은 통상임금의 80%이다"와 같은 미세 조항과 수치는 다른 수만 개의 단어 신호에 파묻혀 완전히 희석됩니다. 

사용자가 **"육아휴직 3개월 차 급여는 얼마인가요?"**라는 구체적이고 날카로운 쿼리를 던지면, 쿼리 벡터와 전체 문서 벡터 간의 코사인 유사도(Cosine Similarity)는 극히 낮게 측정됩니다. 쿼리의 국소적 의미가 거대한 문서의 평균 벡터와 멀어지기 때문입니다.

### 2. 문맥 단절(Context Loss)과 고립 조각
희석 현상을 방지하고자 문서를 단순히 한두 문장(예: 50자~100자) 단위로 극단적으로 잘게 자르면 정반대의 문제가 발생합니다. 문맥 단절 현상입니다.

- **조각 A**: "제14조(지급 예외) 전조의 규정에도 불구하고 다음 각 호에 해당하는 자에게는 이를 지급하지 아니한다."
- **조각 B**: "1. 근속연수가 3개월 미만인 자. 2. 징계 절차가 진행 중인 자."

사용자가 "징계 절차 중인 직원에게도 상여금이 지급되나요?"라고 검색했을 때 검색기가 '조각 B'를 상위로 끌어올리는 데 성공하더라도, '조각 B'에는 '전조의 규정'이나 '상여금'이라는 단어가 전혀 등장하지 않습니다. 상위 개념과 주어가 누락된 조각을 입력받은 LLM은 "해당 문서만으로는 어떤 항목이 지급되지 않는지 알 수 없습니다"라고 답하거나, 그럴싸한 거짓말(Hallucination)을 지어냅니다.

### 3. 'Lost in the Middle' 현상
LLM의 컨텍스트 윈도우가 128k, 1M 토큰으로 확장되었으니 자르지 않고 통째로 프롬프트에 넣으면 된다는 주장도 있습니다. 그러나 학술 연구와 벤치마크를 통해 입증되었듯, 언어 모델은 프롬프트의 맨 앞과 맨 뒤에 위치한 정보에 집중하고, 중간(Middle)에 배치된 정보는 인출하지 못하는 'Lost in the Middle' 취약점을 지속적으로 보입니다. 

또한 10만 토큰을 매번 프롬프트에 실어 나르는 방식은 API 레이턴시를 5~10초 이상 증가시키며, 토큰 비용을 수십 배 폭증시켜 실시간 프로덕션 서비스에 적합하지 않습니다.

따라서 청킹의 본질은 **"임베딩 벡터가 세부 팩트를 놓치지 않는 최소 크기"**와 **"LLM이 문맥을 온전히 이해할 수 있는 최대 크기"** 사이의 완벽한 기술적 타협점을 찾는 엔지니어링입니다.

![글자 수 기반 분할과 문맥 의미 기반 청킹의 비교 다이어그램](./images/AI/rag-document-chunking-strategies-comparison-1.png)

---

## 대표적인 네 가지 청킹 전략 비교

문서를 자르는 방식은 단순 분할부터 언어적 의미 구조를 연산하는 고급 분할까지 다양합니다. 실무에서 가장 널리 쓰이는 4가지 전략의 아키텍처와 구현 방식을 비교합니다.

---

### 1. 고정 크기 분할 (Fixed-Size Chunking)

텍스트의 언어적 특성을 고려하지 않고, 사전 정의된 토큰 수나 글자 수를 기준으로 기계적으로 절단하는 기법입니다. 문맥 단절을 완화하기 위해 청크와 청크 사이에 일정 비율의 데이터를 중복시키는 오버랩(Overlap)을 적용합니다.

```
[--- Chunk 1 (1~500자) ---]
                [--- Chunk 2 (400~900자) ---] (100자 오버랩)
                                [--- Chunk 3 (800~1300자) ---]
```

- **장점**: 분할 연산 속도가 O(N)으로 매우 빠르며, 메모리 소모가 적어 대규모 로그 데이터나 비구조화 덤프 텍스트를 파이프라인에 즉시 밀어 넣을 때 유리합니다.
- **단점**: 문장 한가운데, 단어 음절 중간, 마크다운 표 내부가 무작위로 잘려 나가 검색 색인 품질이 저하됩니다.

실무에서는 글자 수(`len`) 기준 분할 시 다국어 환경에서 치명적인 토큰 불일치가 발생하므로, 반드시 모델의 토크나이저를 직접 연동해 토큰 단위로 계측해야 합니다.

```python
import tiktoken
from langchain_text_splitters import CharacterTextSplitter

raw_document = """인공지능의 발전은 자연어 처리 기술의 비약적인 도약을 이끌어냈습니다.
특히 검색 증강 생성(RAG) 시스템은 거대 언어 모델이 가진 최신성 부족과 환각 현상을 보완하는 핵심 기술로 자리 잡았습니다.
문서 분할 파이프라인은 이 구조에서 가장 중요한 첫 관문입니다."""

# OpenAI의 cl100k_base(GPT-4, text-embedding-3 계열) 토크나이저 기준으로 자르기
tokenizer = tiktoken.get_encoding("cl100k_base")

text_splitter = CharacterTextSplitter.from_tiktoken_encoder(
    encoding_name="cl100k_base",
    chunk_size=100,        # 토큰 기준
    chunk_overlap=20,      # 20% 오버랩
    separator="\n"
)

chunks = text_splitter.split_text(raw_document)
for idx, chunk in enumerate(chunks):
    token_count = len(tokenizer.encode(chunk))
    print(f"[청크 {idx + 1}] 토큰 수: {token_count} | 내용: {chunk.strip()}")
```

---

### 2. 재귀적 문자 분할 (Recursive Character Chunking)

프로덕션 RAG 시스템의 표준 '기본값(Default)'으로 채택되는 분할 방식입니다. 구분자 우선순위 리스트를 순차적으로 탐색하면서, 텍스트가 지정한 청크 크기 이하로 줄어들 때까지 문단, 문장, 단어 단위로 재귀적으로 나누어 내려갑니다.

기본 구분자 목록은 보통 `["\n\n", "\n", " ", ""]` 형태입니다. 
1. 먼저 문단 단위(`\n\n`)로 분할을 시도합니다.
2. 어떤 문단이 여전히 지정된 `chunk_size`를 초과하면, 그 문단에 한해 줄바꿈(`\n`) 단위로 2차 분할합니다.
3. 그래도 넘치면 마침표나 공백(` `) 단위로 쪼개며, 최후의 수단으로 글자 단위(`""`)로 쪼갭니다.

한국어 환경에서는 마침표 뒤에 공백이 붙는 형태(`. `)나 개행 패턴을 세밀하게 조정해야 한국어 문장 구조가 보존됩니다.

```python
from langchain_text_splitters import RecursiveCharacterTextSplitter

korean_separators = [
    "\n\n",       # 1순위: 완전한 문단 구분
    "\n",         # 2순위: 줄바꿈
    ". ",         # 3순위: 한국어 문장 종결
    "? ",         # 4순위: 의문형 문장 종결
    "! ",         # 5순위: 감탄형 문장 종결
    ", ",         # 6순위: 절/구 단위 구분
    " ",          # 7순위: 단어 공백
    ""            # 8순위: 글자 단위 강제 절단
]

recursive_splitter = RecursiveCharacterTextSplitter(
    chunk_size=300,
    chunk_overlap=50,
    length_function=len,
    separators=korean_separators,
    is_separator_regex=False
)

korean_text = """
클라우드 네이티브 아키텍처에서 마이크로서비스는 독립적으로 배포 가능한 작은 서비스 단위로 구성됩니다.
각 서비스는 고유한 비즈니스 경계를 가지며, REST API나 gRPC를 통해 상호 통신합니다.

하지만 분산 시스템은 데이터 일관성 유지라는 본질적인 문제를 안고 있습니다.
이를 해결하기 위해 2단계 커밋(2PC) 대신 사가(Saga) 패턴이 널리 활용됩니다.
사가 패턴은 일련의 로컬 트랜잭션을 순차적으로 실행하며, 실패 시 보상 트랜잭션을 트리거합니다.
"""

chunks = recursive_splitter.split_text(korean_text)
for i, c in enumerate(chunks):
    print(f"--- 청크 {i+1} ({len(c)}자) ---")
    print(c.strip())
```

---

### 3. 문서 구조 기반 분할 (Markdown / HTML Header Chunking)

문서 고유의 시각적·문법적 위계 구조(Hierarchy)를 활용하는 방식입니다. 기술 블로그, API 문서, Notion 백업, GitHub 위키 등은 마크다운 헤더(`#`, `##`, `###`)를 통해 명확한 상하 종속 관계를 지닙니다.

이 전략의 핵심은 단순히 텍스트만 나누는 것이 아니라, 상위 헤더의 정보를 **청크의 메타데이터(Metadata)**로 승계시키는 데 있습니다.

```markdown
# 1. 인프라 운영 정책
## 1.1 계정 보안 규정
모든 엔지니어는 MFA를 의무적으로 활성화해야 한다.
```

위 문서를 구조 기반으로 자르면 본문은 `"모든 엔지니어는 MFA를 의무적으로 활성화해야 한다."` 단 한 줄이지만, 메타데이터에 `{"Header_1": "1. 인프라 운영 정책", "Header_2": "1.1 계정 보안 규정"}`이 자동 주입됩니다. 검색 시 메타데이터 필터링(`where Header_1 == '인프라 운영 정책'`)을 걸 수 있으며, 임베딩 벡터 생성 시 헤더 경로를 텍스트 앞에 합성하여 검색 품질을 획기적으로 개선합니다.

```python
from langchain_text_splitters import MarkdownHeaderTextSplitter

markdown_document = """
# 엔터프라이즈 결제 모듈 가이드

본 문서는 결제 연동 파이프라인의 명세를 다룹니다.

## 1. 인증 및 키 관리
API 키는 주기적으로 순환(Rotation)되어야 합니다.
테스트 키는 실제 결제 승인을 유발하지 않으며 가상 응답만을 반환합니다.

### 1.1 HMAC 서명 검증
모든 웹훅 요청은 헤더에 포함된 `X-Signature` 값을 검증해야 합니다.
공개키 기반 검증 실패 시 `401 Unauthorized`를 즉시 반환하십시오.

## 2. 장애 복구 및 재시도 정책
결제 대행사(PG) 타임아웃 발생 시 클라이언트는 지수 백오프(Exponential Backoff)를 적용합니다.
"""

headers_to_split_on = [
    ("#", "H1"),
    ("##", "H2"),
    ("###", "H3"),
]

markdown_splitter = MarkdownHeaderTextSplitter(
    headers_to_split_on=headers_to_split_on,
    strip_headers=False  # 본문 내에 헤더 텍스트를 보존할지 여부
)

md_docs = markdown_splitter.split_text(markdown_document)

for doc in md_docs:
    print(f"메타데이터: {doc.metadata}")
    print(f"본문: {doc.page_content.strip()}")
    print("-" * 40)
```

---

### 4. 시맨틱 청킹 (Semantic Chunking)

고정된 글자 수나 서식 규칙 대신, 인접한 문장 간의 **임베딩 벡터 거리(Distance) 차이**를 측정해 '주제가 급변하는 지점'을 컴퓨터가 스스로 찾아내어 분할선을 긋는 고급 기법입니다.

#### 시맨틱 분할의 내부 동작 원리
1. 문서를 문장 단위로 분할합니다 ($S_1, S_2, S_3, \dots, S_n$).
2. 연속성을 유지하기 위해 버퍼 크기(Buffer Size)만큼 문장을 윈도우 단위로 묶어 결합합니다.
3. 각 문장(또는 윈도우)의 임베딩 벡터를 구한 뒤, 인접한 문장 쌍 ($S_i, S_{i+1}$) 사이의 코사인 거리(Cosine Distance)를 순차적으로 계산합니다.
4. 전체 거리 값의 분포를 분석하여 분할 임계값(Threshold)을 초과하는 스파이크(Spike) 지점을 분할 경계선으로 판정합니다.

```
거리(Distance)
  ^
  |                  [분할 지점] (주제 급변)
  |                     /\
  |     /\             /  \
  |====/==\===========/====\===== 임계값 (Threshold)
  |  /      \  /\   /        \
  +----------------------------------> 문장 진행 순서
    S1  S2   S3  S4  S5   S6  S7
```

- **임계값 결정 모드**:
  - `percentile` (백분위수): 거리가 상위 X% 이상 튀는 지점을 자름 (예: 95th 백분위수).
  - `standard_deviation` (표준편차): 평균 거리 + (X × 표준편차) 지점을 자름.
  - `interquartile` (사분위수 범위): IQR 기반 이상치 탐지 기법으로 자름.

```python
from langchain_experimental.text_splitter import SemanticChunker
from langchain_openai.embeddings import OpenAIEmbeddings

# 실제 실행 시 OPENAI_API_KEY 환경변수가 필요합니다.
embeddings = OpenAIEmbeddings(model="text-embedding-3-small")

semantic_splitter = SemanticChunker(
    embeddings=embeddings,
    breakpoint_threshold_type="percentile",  # percentile, standard_deviation, interquartile
    breakpoint_threshold_amount=90           # 90백분위수 이상 유사도가 떨어질 때 분할
)

narrative_text = """
도커(Docker) 컨테이너 기술은 애플리케이션과 환경 의존성을 격리하는 경량 가상화 기술입니다.
가상머신(VM)과 달리 하이퍼바이저와 게스트 OS가 필요 없어 기동 속도가 빠르고 리소스 오버헤드가 적습니다.
컨테이너 이미지는 계층화된 파일시스템(Layered FS) 구조로 설계되어 캐싱 효율을 극대화합니다.

한편, 르네상스 시대의 미술은 인간 중심적 세계관의 부활을 알리는 신호탄이었습니다.
레오나르도 다빈치와 미켈란젤로는 원근법과 해부학을 정교하게 결합하여 회화와 조각의 패러다임을 바꾸었습니다.
이탈리아 피렌체는 메디치 가문의 전폭적인 재정 후원을 받으며 예술 혁신의 중심지로 번영했습니다.
"""

# semantic_splitter는 문맥 급변 지점(도커 기술 설명 -> 르네상스 미술 설명)을 감지해 2개의 청크로 분리합니다.
chunks = semantic_splitter.create_documents([narrative_text])

for i, chunk in enumerate(chunks):
    print(f"--- [시맨틱 청크 {i + 1}] ---")
    print(chunk.page_content.strip())
```

---

### 청킹 전략 종합 비교표

| 평가 항목 | 고정 크기 (Fixed-Size) | 재귀적 분할 (Recursive) | 구조 기반 (Markdown/HTML) | 시맨틱 분할 (Semantic) |
|---|---|---|---|---|
| **분할 기준** | 고정 토큰/글자 수 | 구분자 우선순위 계층 | 헤더(`H1~H6`), 태그 식별자 | 문장 간 코사인 거리 급변 지점 |
| **연산 속도** | 극도로 빠름 (< 1ms) | 매우 빠름 (~ 5ms) | 빠름 (~ 10ms) | 느림 (임베딩 API 호출 병목) |
| **추가 비용** | 없음 | 없음 | 없음 | 임베딩 API 호출 비용 발생 |
| **문맥 보존력** | 매우 낮음 (문장 절단) | 보통~높음 (문단/문장 보존) | 매우 높음 (상하 계층 보존) | 극대 (의미적 완결성 일치) |
| **표/코드 보존** | 완전 파괴 | 주의하지 않으면 파괴 | 구조 보존 가능 | 의미에 따라 왜곡 가능성 있음 |
| **추천 데이터** | 단순 로그, 균일 텍스트 | 일반 줄글, 블로그, 기사 | API 문서, 기술 규격서, 위키 | 서술형 수필, 복합 리포트, 논문 |
| **권장 시작 파라미터** | 500 토큰 / 50 토큰 오버랩 | 600 토큰 / 100 토큰 오버랩 | 섹션별 1차 후 재귀적 2차 분할 | Percentile 90~95 |

---

## 검색용 조각과 답변용 조각을 분리하는 계층적 청킹

RAG 엔지니어링의 가장 깊은 모순은 **"검색(Retrieval)에 최적인 크기"와 "생성(Generation)에 최적인 크기"가 정반대 방향을 가리킨다**는 데 있습니다.

- **검색의 관점 (Small Chunk)**: 청크가 100~200 토큰 수준으로 작고 간결할수록 벡터의 의미 초점이 선명해집니다. 노이즈 단어가 섞이지 않으므로 질문 벡터와의 코사인 유사도가 날카롭게 튀어 오릅니다.
- **생성의 관점 (Big Context)**: LLM이 정답을 추론하려면 최소 1,000~2,000 토큰에 달하는 넓은 문맥이 필요합니다. "앞서 언급한 계약에 따라", "전항의 규정을 제외하고"와 같은 조건절의 배경을 파악해야 환각을 방지할 수 있습니다.

작은 청크를 쓰면 검색은 잘 되지만 LLM이 헛소리를 하고, 큰 청크를 쓰면 LLM에게 줄 정보는 충분하지만 검색 단계에서 탈락해 버립니다. 이 딜레마를 해소하는 아키텍처가 바로 **계층적 청킹(Hierarchical Chunking)**, 업계 표준 용어로는 **부모 문서 검색기(Parent Document Retriever)** 기법입니다.

![계층적 청킹 파이프라인 흐름도](./images/AI/rag-document-chunking-strategies-comparison-2.png)

### 동작 파이프라인
1. **1차 분할 (Parent Chunks)**: 문서를 문맥이 충분히 살아 있는 1,000~2,000 토큰 크기의 큰 조각(Parent)으로 분할하여 Key-Value 형태의 문서 저장소(Document Store, e.g., Redis, SQLite, MongoDB)에 보관합니다.
2. **2차 분할 (Child Chunks)**: 각 부모 조각을 다시 150~250 토큰 크기의 작은 조각(Child)들로 잘게 쪼갭니다. 이때 각 자식 조각의 메타데이터에 부모 조각의 고유 식별자(`parent_id`)를 바인딩합니다.
3. **색인 (Vector Indexing)**: 벡터 DB에는 **자식 조각의 임베딩 벡터**만 등록합니다.
4. **검색 및 치환 (Retrieval & Swapping)**:
   - 사용자가 질문을 던지면 벡터 DB는 유사도가 가장 높은 **자식 조각 Top-K**를 인출합니다.
   - 검색 파이프라인은 자식 조각을 LLM에 넘기기 직전, 메타데이터의 `parent_id`를 역추적하여 **부모 문서 저장소에서 원본 부모 조각 전체를 조회**합니다.
   - LLM 프롬프트 컨텍스트에는 자식 조각 대신 풍부한 문맥을 가진 **부모 조각**이 최종 주입됩니다. 중복되는 부모 조각은 자동으로 단일화(Deduplication)됩니다.

### Parent Document Retriever 완전 구현 예제

```python
from langchain.retrievers import ParentDocumentRetriever
from langchain.storage import InMemoryStore
from langchain_community.vectorstores import Chroma
from langchain_core.documents import Document
from langchain_openai import OpenAIEmbeddings
from langchain_text_splitters import RecursiveCharacterTextSplitter

# 1. 원본 대형 문서 정의
sample_legal_doc = """
제1장 총칙
제1조(목적) 본 규정은 주식회사 넥스트코어(이하 "회사") 임직원의 업무상 발생한 여비 및 출장 경비의 정산 기준을 확립함을 목적으로 한다.
제2조(적용 범위) 본 규정은 정직원, 수습직원 및 파견 계약직원 전원에게 동일하게 적용한다. 단, 등기임원의 경우 별도의 임원 여비 규정을 따른다.

제2장 국내 출장
제3조(교통비) 1. KTX 및 SRT 철도 이용 시 일반실 실비 지원을 원칙으로 한다. 특실 이용은 이동 시간이 편도 3시간 이상인 경우에 한해 본부장 전결로 승인할 수 있다.
2. 자차 이용 시 유류비 지원 기준은 한국도로공사 기준 유류 단가와 하이패스 통행료 실비를 합산하여 지급한다. 단, 사적 용도의 경유지 방문이 확인될 경우 전액 환수 조치한다.
제4조(숙박비) 숙박비 상한은 서울특별시 및 광역시 기준 1박당 120,000원, 기타 시·군 지역은 1박당 90,000원으로 제한한다. 성수기 시즌 요금 상승 시 최대 30% 범위 내에서 실비 예외 청구가 가능하다.
"""

# 2. 임베딩 모델 및 저장소 구성
embeddings = OpenAIEmbeddings(model="text-embedding-3-small")

# 자식 벡터가 저장될 VectorStore
vectorstore = Chroma(
    collection_name="split_parents", 
    embedding_function=embeddings
)

# 부모 원문 텍스트가 저장될 Key-Value Store
store = InMemoryStore()

# 3. 계층형 스플리터 설계
# 부모: 800자 단위 (풍부한 문맥)
parent_splitter = RecursiveCharacterTextSplitter(chunk_size=800, chunk_overlap=0)
# 자식: 150자 단위 (날카로운 검색 타격)
child_splitter = RecursiveCharacterTextSplitter(chunk_size=150, chunk_overlap=20)

# 4. 리트리버 초기화
retriever = ParentDocumentRetriever(
    vectorstore=vectorstore,
    docstore=store,
    child_splitter=child_splitter,
    parent_splitter=parent_splitter,
)

# 5. 문서 파이프라인 적재
docs = [Document(page_content=sample_legal_doc, metadata={"source": "사내_여비_규정_2024.pdf"})]
retriever.add_documents(docs, ids=None)

# 6. 검색 테스트: 좁고 국소적인 질문 수행
query = "자차 타고 출장 갈 때 기름값 청구 어떻게 하나요?"
retrieved_docs = retriever.invoke(query)

print(f"검색된 문서 수: {len(retrieved_docs)}")
print("--- [LLM으로 최종 전달되는 부모 청크 원문] ---")
print(retrieved_docs[0].page_content)
```

이 방식을 적용하면 자식 조각의 예리함 덕분에 코사인 유사도 점수가 높아져 인출 누락이 발생하지 않으며, LLM은 '제3조 전체'와 '제4조 숙박비' 문맥까지 한눈에 파악해 정확하고 논리적인 답변을 생성합니다.

---

## 직접 해보기: 문서 구조를 살려 자르고 메타데이터 붙이기

실무에서 접하는 복합 문서를 다루기 위한 하이브리드 청킹 파이프라인 실습입니다. 마크다운의 구조적 헤더 계층을 파싱하여 메타데이터를 추출하고, 헤더 하부의 긴 텍스트만 재귀적으로 세분화한 뒤, 검색 성능을 극대화하기 위해 본문 앞에 '메타데이터 경로(Breadcrumb Context)'를 동적으로 삽입하는 프로덕션 테크닉입니다.

### 환경 구성
```bash
pip install -q langchain-text-splitters tiktoken
```

### 프로덕션 하이브리드 파이프라인 코드

```python
import tiktoken
from langchain_text_splitters import (
    MarkdownHeaderTextSplitter,
    RecursiveCharacterTextSplitter
)
from langchain_core.documents import Document

# 실무형 복합 규정 문서 원본
enterprise_manual = """
# 클라우드 인프라 보안 지침

본 지침은 프로덕션 AWS 및 쿠버네티스 환경에 대한 접근 제어 표준을 정의합니다.

## 1. IAM 계정 및 권한 정책
모든 엔지니어링 인력은 1인 1계정 원칙을 준수해야 합니다.
루트(Root) 계정의 액세스 키는 발급이 엄격히 금지되며, 비상 복구용 루트 비밀번호는 1password 볼트에 이원화 보관합니다.

### 1.1 임시 자격 증명 (STS)
프로덕션 환경 접근 시 영구 IAM User 키 사용은 전면 차단됩니다.
반드시 AWS IAM Identity Center를 경유하여 최대 4시간 유효 기간의 STS 임시 토큰을 발급받아야 합니다.
세션 종료 10분 전 알림이 전송되며 자동 연장은 허용되지 않습니다.

### 1.2 서비스 어카운트 권한
EKS 클러스터 내부의 Pod는 노드의 인스턴스 프로파일을 상속받아서는 안 됩니다.
반드시 IRSA(IAM Roles for Service Accounts)를 구성하여 해당 Pod의 네임스페이스와 서비스 어카운트에만 바인딩된 최소 권한을 부여해야 합니다.

## 2. 네트워크 격리 기준
VPC 서브넷은 Public, Private, Isolated의 3단계로 엄격히 분리 운영합니다.
데이터베이스(RDS) 및 캐시 클러스터(ElastiCache)는 외부 인터넷 게이트웨이 라우팅이 원천 차단된 Isolated 서브넷에 배치되어야 합니다.
"""

# STEP 1: 마크다운 계층 구조 기반 1차 분할
headers_to_split = [
    ("#", "대분류"),
    ("##", "중분류"),
    ("###", "소분류")
]

markdown_splitter = MarkdownHeaderTextSplitter(
    headers_to_split_on=headers_to_split,
    strip_headers=False  # 본문 내 마크다운 헤더 기호 보존
)
header_divided_docs = markdown_splitter.split_text(enterprise_manual)

# STEP 2: 토크나이저 기반의 정밀 2차 재귀 분할
# OpenAI 토크나이저를 length_function으로 연동
enc = tiktoken.get_encoding("cl100k_base")

def tiktoken_len(text: str) -> int:
    return len(enc.encode(text))

text_splitter = RecursiveCharacterTextSplitter(
    chunk_size=120,         # 토큰 수 기준 작은 단위 분할
    chunk_overlap=20,       # 20 토큰 오버랩
    length_function=tiktoken_len,
    separators=["\n\n", "\n", ". ", " ", ""]
)

# 1차 구조화된 문서를 순회하며 2차 정밀 분할 수행
final_processed_chunks = []

for doc in header_divided_docs:
    sub_chunks = text_splitter.split_documents([doc])
    for sub_chunk in sub_chunks:
        # STEP 3: Contextual Prefix 주입 (검색 적중률 향상 테크닉)
        # 메타데이터 경로(Breadcrumbs)를 텍스트 맨 앞에 명시적 힌트로 삽입
        meta = sub_chunk.metadata
        breadcrumb = f"[{meta.get('대분류', '')} > {meta.get('중분류', '')} > {meta.get('소분류', '')}]"
        
        # 주입된 새로운 텍스트 구성
        enriched_content = f"문맥 경로: {breadcrumb}\n내용: {sub_chunk.page_content.strip()}"
        
        enriched_doc = Document(
            page_content=enriched_content,
            metadata=sub_chunk.metadata
        )
        final_processed_chunks.append(enriched_doc)

# STEP 4: 최종 분할 결과물 검증 출력
print(f"총 생성된 청크 수: {len(final_processed_chunks)}\n")

for i, chunk in enumerate(final_processed_chunks):
    token_len = tiktoken_len(chunk.page_content)
    print(f"=== [청크 ID: {i + 1}] (토큰 수: {token_len}) ===")
    print(f"메타데이터: {chunk.metadata}")
    print(f"저장 내용:\n{chunk.page_content}")
    print("=" * 60 + "\n")
```

### 결과 분석
위 파이프라인을 거치면, 원래는 `"반드시 IRSA(IAM Roles for Service Accounts)를 구성하여..."`처럼 단편적이었던 청크가 다음과 같이 바뀝니다:

```text
문맥 경로: [클라우드 인프라 보안 지침 > 1. IAM 계정 및 권한 정책 > 1.2 서비스 어카운트 권한]
내용: 반드시 IRSA(IAM Roles for Service Accounts)를 구성하여 해당 Pod의 네임스페이스와 서비스 어카운트에만 바인딩된 최소 권한을 부여해야 합니다.
```

사용자가 **"EKS 쿠버네티스 파드 권한 보안 지침 알려줘"**라고 모호하게 질의해도, 본문뿐 아니라 머리글 경로에 포함된 `클라우드 인프라 보안 지침`, `서비스 어카운트 권한` 키워드가 임베딩 공간에서 강력하게 반응하여 정확도가 비약적으로 향상됩니다.

---

## 여기서 많이 막힌다: 실무에서 겪는 청킹 함정

이론상 완벽해 보이는 파이프라인도 실무 프로덕션 데이터와 충돌하면 예외를 쏟아냅니다. 엔지니어들이 가장 빈번하게 마주치는 5대 함정과 해결책을 정리합니다.

---

### 함정 1. 글자 수(Characters)와 토큰 수(Tokens)의 괴리

파이썬의 기본 내장 함수 `len()`은 문자열의 '글자 수(Length)'를 반환합니다. 그러나 모든 상용 임베딩 모델과 LLM은 '토큰(Token)' 단위로 연산합니다.

- **영문**: 1단어가 약 1~1.3 토큰으로 글자 수와 큰 차이가 없습니다.
- **한국어/다국어**: 바이트 페어 인코딩(BPE) 방식에 따라 한국어 1글자는 1~3개 이상의 토큰으로 잘게 쪼개집니다. 특히 유니코드 분해가 발생하면 1글자가 4토큰을 초과하기도 합니다.

```python
import tiktoken

text = "검색 증강 생성 파이프라인 구축"
print("글자 수 (len):", len(text))  # 18자

enc = tiktoken.get_encoding("cl100k_base")
print("토큰 수 (tiktoken):", len(enc.encode(text)))  # 32토큰 (거의 1.8배 폭증)
```

#### 해결책
`chunk_size=1000`을 글자 수로 설정했을 때, 한국어 문서는 1,500~2,500 토큰으로 부풀어 올라 임베딩 모델의 컨텍스트 제한을 초과해 뒷부분이 잘려 나갈 수 있습니다. **청크 크기 계산 시 반드시 사용하는 임베딩 모델과 동일한 토크나이저 함수를 `length_function` 인자로 넘겨야 합니다.**

---

### 함정 2. 표(Table)와 정형 서식의 잔혹한 절단

마크다운이나 HTML 문서에서 표(Table)는 행과 열의 2차원 관계망을 이룹니다. 그러나 문자열 기반 스플리터는 줄바꿈(`\n`)을 만나는 순간 표를 가차 없이 잘라버립니다.

```markdown
| 제품명 | 규격 | 정기 점검 주기 | 교체 비용 |
| A-10 | 대형 | 3개월 | 1,500,000원 |
| B-20 | 소형 | 6개월 | 450,000원 |  <--- 여기서 청크가 끊김 --->
| C-30 | 중형 | 12개월 | 800,000원 |
```

두 번째 청크로 넘어간 `| C-30 | 중형 | 12개월 | 800,000원 |` 행에는 헤더 행(`| 제품명 | 규격... |`) 정보가 없습니다. 임베딩 모델은 '800,000원'이 교체 비용인지, 판매가인지, 위약금인지 전혀 해석할 수 없습니다.

#### 해결책
1. **표 격리 분할(Table Preservation)**: 전처리 정규식을 통해 표 구조를 감지하고, 표 전체를 단일 청크로 유지합니다.
2. **Key-Value 직렬화**: 표가 너무 커서 쪼개야 한다면 행 단위로 분할하되, 헤더 정보를 각 행에 합쳐 자연어로 풀어씁니다.
   - 변환 예: `"제품명 C-30의 규격은 중형이며, 정기 점검 주기는 12개월이고, 교체 비용은 800,000원이다."`

---

### 함정 3. 과도한 오버랩(Overlap)의 역습

"오버랩은 문맥 단절을 막아주니 크면 클수록 좋은 것 아닌가?"라는 오해로 오버랩 비율을 40~50% 이상 높게 잡는 경우가 있습니다. 이는 치명적인 부작용을 낳습니다.

1. **벡터 DB 용량 및 인덱싱 비용 폭증**: 동일한 원본 텍스트가 2~3배 많은 청크로 증폭되어 스토리지와 임베딩 비용이 비례해 증가합니다.
2. **검색 다양성 파괴 (Rank Redundancy)**: 사용자가 질문했을 때 Top-5 결과 중 1~3위가 사실상 80% 이상 내용이 겹치는 동일한 쌍둥이 청크로 채워집니다. LLM 컨텍스트 공간이 똑같은 말의 반복으로 낭비되어, 다른 관점의 중요한 문서 조각이 순위권 밖으로 밀려납니다.

#### 권장 비율
오버랩은 청크 크기의 **10%~20%** 범위가 골디락스 존(Goldilocks Zone)입니다. 500토큰 청크라면 50~100토큰 오버랩으로 충분하며, 유사 조각 독식 현상은 검색 파이프라인에 **MMR(Maximal Marginal Relevance)** 알고리즘을 도입해 중복도를 억제해야 합니다.

---

### 함정 4. 지시 대명사와 상호 참조의 증발

한국어 문서에는 "이 법률은", "해당 조항에 명시된 바와 같이", "동 규칙 제4조는"과 같은 조응 표현(Anaphora)이 가득합니다. 이전 문맥과 단절된 채 청크가 분리되면 지시 대명사가 가리키는 실체(Entity)가 사라집니다.

#### 해결책: 문맥 보강 검색 (Contextual Retrieval)
Anthropic에서 제안한 Contextual Retrieval 기법처럼, 청킹을 마친 뒤 소형 LLM(GPT-4o-mini 등)을 파이프라인에 배치하여 각 청크의 머리글에 **"이 청크는 [전체 문서명]의 [상위 주제]에서 [선행 조항]을 설명하는 부분이다"**라는 1~2문장의 배경 요약 컨텍스트를 프롬프트로 생성해 주입하는 것이 최선의 엔지니어링 해법입니다.

---

### 함정 5. PDF 파싱 쓰레기(Noise)의 청크 오염

PDF 문서를 텍스트로 추출할 때 페이지 상단의 머리말(Header), 하단의 페이지 번호(Page 12/84), 워터마크가 본문 문장 중간에 불규칙하게 끼어듭니다.

```text
회사는 본 계약 체결일로부터 14일 이내에
-- [Page 15 of 80 / 사내 대외비] --
계약 이행 보증금을 지정된 에스크로 계좌에 예치하여야 한다.
```

스플리터는 이 중간 노이즈를 정상적인 문장 경계로 착각해 문장을 찢어놓고, 검색 쿼리는 워터마크 텍스트에 교란당합니다.

#### 해결책
청킹 단계로 진입하기 전, 반드시 정규표현식(Regex) 기반의 **정제(Sanitization) 파이프라인**을 통과시켜 고정 반복 머리말, 바닥글, 페이지 번호를 완전 삭제한 뒤 순수 텍스트 본문만 스플리터로 전달해야 합니다.

---

## 정리: 최적의 청킹 파이프라인 설계 공식

성공적인 RAG 아키텍처 구축을 위한 의사결정 프로세스는 다음과 같습니다.

### 의사결정 체크리스트
```
[데이터 포맷 확인]
  ├── Markdown / HTML / Notion -> MarkdownHeaderTextSplitter로 위계 메타데이터 우선 확보
  ├── 단편적 대화 / 소셜 로그 -> Fixed-Size 또는 단순 Recursive Splitter
  └── 일반 줄글 보고서 / 법률 문서 
        ├── 예산/리소스 충분 -> Semantic Chunking 또는 Parent Document Retrieval 도입
        └── 범용 프로덕션 환경 -> RecursiveCharacterTextSplitter (토큰 기반, 500~800 토큰, 오버랩 15%)
```

1. **구조를 우선 존중하십시오**: 헤더와 메타데이터가 보존된 청크는 검색기에서 필터링과 벡터 랭킹 모두를 만족시킵니다.
2. **검색과 생성의 크기를 분리하십시오**: 단일 청크 크기로 타협하지 말고, 작은 단위로 검색하여 큰 단위(Parent Document)로 답변하는 계층 구조를 최우선으로 검토하십시오.
3. **토큰 단위로 계측하십시오**: 문자열 길이(`len`) 함수에 의존하지 말고, 실제 배포 타깃 임베딩 모델의 토크나이저를 스플리터에 명시적으로 주입하십시오.
4. **청크 전처리에 투자하십시오**: 분할기가 작동하기 전 머리말/바닥글 노이즈를 걷어내고 표 구조를 보호하는 것이 수백만 원짜리 모델을 바꾸는 것보다 훨씬 높은 ROI를 제공합니다.

---

## 참고 자료
- [LangChain Text Splitters 공식 가이드](https://python.langchain.com/docs/how_to/#text-splitters)
- [LlamaIndex Node Parser & Ingestion Documentation](https://docs.llamaindex.ai/en/stable/module_guides/loading/node_parsers/)
- [Anthropic Research: Introducing Contextual Retrieval](https://www.anthropic.com/news/contextual-retrieval)
- [OpenAI Embeddings API Reference & Best Practices](https://platform.openai.com/docs/guides/embeddings)
- [ChromaDB Vector Store Documentation](https://docs.trychroma.com/)
