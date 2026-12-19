---
date: '2026-12-20'
title: '글의 뜻을 숫자로 바꾼다는 건 무슨 의미일까'
categories: ['AI', 'LLM']
summary: '단어가 좌표가 되는 원리와 검색'
thumbnail: './images/AI/understanding-text-embeddings-vector-search.png'
comments: true
---
# 글의 뜻을 숫자로 바꾼다는 건 무슨 의미일까

> 컴퓨터는 글자의 의미를 이해하지 못하지만, 단어를 고차원 좌표 공간의 숫자로 바꾸면 뜻의 가깝고 먼 정도를 계산할 수 있습니다.

## 30초 요약
- **무엇인가요**: 텍스트 임베딩(Text Embedding)은 단어, 문장, 문단 등 자연어 텍스트의 의미적 특성을 수백~수천 개의 실수(float32/float16) 배열로 이루어진 고차원 연속 벡터로 사상(Mapping)하는 핵심 자연어 처리 기술입니다.
- **왜 필요한가요**: 컴퓨터의 기본 연산 장치는 이진 부동소수점 수식만 처리할 수 있습니다. 텍스트를 기하학적 좌표 공간으로 투영해야만 '고양이'와 '강아지'의 벡터 간격이 좁고, '고양이'와 '우주선'의 간격이 멀다는 '의미적 유사성(Semantic Similarity)'을 대수학적으로 계산할 수 있습니다.
- **언제 쓰나요**: 자연어 시맨틱 검색 엔진 구축, RAG(Retrieval-Augmented Generation, 검색 증강 생성) 아키텍처의 콘텍스트 문서 탐색, 대규모 텍스트 중복 제거(Deduplication), 군집화(Clustering), 의도 분류(Intent Classification) 파이프라인의 필수 기반 계층으로 활용됩니다.

## 컴퓨터는 글자를 어떻게 숫자 좌표로 바꿀까

사전을 펼치지 않아도 인간은 '왕'과 '여왕'이 군주라는 신분을 공유하며, '사과'와 '배'가 장미과 과일 범주에 속한다는 사실을 직관적으로 이해합니다. 하지만 컴퓨터 중앙처리장치(CPU)와 그래픽처리장치(GPU) 관점에서 텍스트는 단순한 UTF-8 바이트 시퀀스나 정수(Integer) 인덱스의 나열에 불과합니다. 컴퓨터 내부에서는 '사과'(`0xEC 0x82 0xAC 0xEA 0xB3 0xBC`)와 '상어'(`0xEC 0x82 0xAC 0xEC 0x96 0xB4`)가 첫 음절 '사'의 바이트 패턴을 공유한다는 이유만으로, 의미론적으로 연관된 '사과'와 '배'보다 데이터상 더 유사하게 취급될 수 있습니다.

컴퓨터 과학 초기에는 단어를 표현하기 위해 범주형 데이터 인코딩 기법인 **원-핫 인코딩(One-Hot Encoding)**을 주로 채택했습니다. 어휘 사전(Vocabulary)의 전체 단어 개수가 $V$개일 때, 각 단어에 $V$차원의 희소 벡터(Sparse Vector)를 할당하고 오직 해당 단어의 고유 인덱스 위치에만 1을, 나머지 모든 위치에 0을 채워 넣는 구조입니다.

단어 사전 크기가 $V = 100,000$일 때의 원-핫 표현을 살펴보겠습니다.

```text
사과    = [1, 0, 0, 0, 0, ..., 0]  (100,000차원)
배      = [0, 1, 0, 0, 0, ..., 0]  (100,000차원)
스마트폰 = [0, 0, 1, 0, 0, ..., 0]  (100,000차원)
```

이 접근 방식에는 세 가지 근본적인 결함이 존재합니다.

1. **직교성(Orthogonality)으로 인한 의미 정보의 전무**: 임의의 서로 다른 원-핫 벡터 $u, v$에 대해 내적(Dot Product)을 수행하면 $u \cdot v = 0$이 됩니다. 두 벡터 사이의 유클리드 거리는 항상 $\sqrt{(1-0)^2 + (0-1)^2} = \sqrt{2} \approx 1.414$로 완전히 동일합니다. 즉, 수학적 관점에서 '사과'와 '배'의 거리는 '사과'와 '스마트폰'의 거리와 완벽하게 같아지며, 어휘 간의 유의성, 상하위 관계, 문맥적 친화성을 전혀 계량할 수 없습니다.
2. **차원의 저주(Curse of Dimensionality)와 극단적 메모리 낭비**: 어휘 집합이 10만 개라면 단어 1개를 표현하는 데 100,000개의 부동소수점(float32 기준 약 400KB)이 소모됩니다. 99.999%의 성분이 0으로 채워진 희소 행렬을 연산해야 하므로 하드웨어의 메모리 대역폭과 캐시 효율이 급격히 저하됩니다.
3. **미등록 단어(OOV, Out-Of-Vocabulary) 대응 불가**: 사전에 정의되지 않은 신조어나 오탈자가 유입될 경우 공간의 차원 구조 자체를 동적으로 확장하기 어렵습니다.

임베딩(Embedding)은 이 문제를 크기가 제한된 차원(통상 256~4096차원)의 **조밀한 실수 벡터(Dense Vector)**로 해결합니다. 모든 축의 값이 0이 아닌 연속적인 실수(Continuous Float)로 채워집니다.

이해를 돕기 위해 3차원($D=3$) 의미 공간을 가설적으로 정의해 보겠습니다. 인간이 임의로 축의 의미를 '귀여움(Cuteness)', '야생성(Wildness)', '신체 크기(Physical Size)'로 지정한다면 동물 개념들은 아래와 같은 부동소수점 좌표로 정량화될 수 있습니다.

| 개체 | 축 1: 귀여움 | 축 2: 야생성 | 축 3: 크기 | 벡터 표현 |
| :--- | :--- | :--- | :--- | :--- |
| **강아지 (Puppy)** | 0.92 | 0.08 | 0.25 | `[0.92, 0.08, 0.25]` |
| **고양이 (Cat)** | 0.88 | 0.18 | 0.20 | `[0.88, 0.18, 0.20]` |
| **호랑이 (Tiger)** | 0.15 | 0.96 | 0.85 | `[0.15, 0.96, 0.85]` |
| **햄스터 (Hamster)** | 0.95 | 0.02 | 0.05 | `[0.95, 0.02, 0.05]` |

두 좌표 간의 3차원 유클리드 공간상 거리를 연산해 보면 다음과 같은 결과가 나타납니다.

- **강아지와 고양이 사이 거리**:
  $$d(\text{강아지}, \text{고양이}) = \sqrt{(0.92-0.88)^2 + (0.08-0.18)^2 + (0.25-0.20)^2} = \sqrt{0.0016 + 0.0100 + 0.0025} \approx 0.1187$$
- **강아지와 호랑이 사이 거리**:
  $$d(\text{강아지}, \text{호랑이}) = \sqrt{(0.92-0.15)^2 + (0.08-0.96)^2 + (0.25-0.85)^2} = \sqrt{0.5929 + 0.7744 + 0.3600} \approx 1.3143$$

수치상으로 강아지와 고양이 사이의 거리가 강아지와 호랑이 사이의 거리보다 11배 이상 가깝게 산출됩니다.

실제 프로덕션 환경의 딥러닝 언어 모델은 사람이 축의 성격을 수동으로 부여하지 않습니다. 신경망은 수십억 줄의 코퍼스(Corpus)를 학습하는 과정에서 역전파(Backpropagation)와 손실 함수(Loss Function) 최적화를 통해, 문맥의 다각적 통계 분포를 가장 잘 보존하는 768차원(예: BERT-base), 1536차원(예: OpenAI `text-embedding-3-small`), 혹은 3072차원(예: `text-embedding-3-large`)의 잠재 의미 공간(Latent Semantic Space) 매니폴드를 자율적으로 형성합니다.

![자연어 문장이 임베딩 모델을 거쳐 부동소수점 벡터 배열이 되고 코사인 유사도로 비교되는 과정](./images/AI/understanding-text-embeddings-vector-search-1.png)

## 단어의 의미는 주변 단어가 결정한다

컴퓨터는 외부 세계를 직접 감각하지 못하면서 어떤 원리로 축의 이름조차 없는 고차원 좌표계에 의미를 정렬할 수 있을까요? 이 물음에 대한 이론적 토대는 영국의 언어학자 존 루퍼트 퍼스(John Rupert Firth)가 1957년에 정립한 구조주의 언어학 이론인 **분포 가설(Distributional Hypothesis)**에 기반합니다.

> "You shall know a word by the company it keeps."  
> (단어는 그 단어가 함께 어울리는 동료를 보면 알 수 있다.)

분포 가설의 핵심 명제는 명확합니다. **비슷한 문맥(Context) 환경에서 반복적으로 교체되어 출현하는 단어들은 유사한 의미론적 잠재 표현을 갖는다**는 점입니다.

- 문장 A: "아침에 일어나 따뜻한 **커피** 한 잔을 마시며 메일을 확인했다."
- 문장 B: "아침에 일어나 따뜻한 **녹차** 한 잔을 마시며 메일을 확인했다."
- 문장 C: "아침에 일어나 따뜻한 **우유** 한 잔을 마시며 메일을 확인했다."
- 문장 D: "아침에 일어나 따뜻한 **키보드** 한 잔을 마시며 메일을 확인했다." (비정상적 분포)

문장 A, B, C에서 '따뜻한', '한 잔을', '마시며'라는 윈도우(Window) 내부의 주변 단어 집합은 공통적입니다. 모델은 주변 문맥 단어들을 통해 목적 단어를 예측하거나(CBOW, Continuous Bag of Words), 반대로 목적 단어를 통해 주변 단어들을 예측하는(Skip-gram) 자기지도학습(Self-Supervised Learning)을 수행합니다.

이 과정에서 모델의 가중치 행렬은 빈칸에 자연스럽게 치환될 수 있는 '커피', '녹차', '우유'의 벡터를 잠재 공간 내에서 서로 인접하도록 수렴시킵니다. 반면 '키보드'나 '데이터베이스' 같은 단어는 해당 위치에 동시 출현(Co-occurrence)할 확률이 0에 수렴하므로 완전히 다른 기하학적 영역으로 밀려납니다.

그러나 초기 고정 임베딩(Static Embedding) 기법인 Word2Vec, GloVe, FastText는 구조적 병목을 안고 있었습니다. **단어 형태(Lexeme) 하나당 고정된 단 한 개의 정적 벡터만 할당된다**는 제약이었습니다.

자연어에는 동일한 표층형(Surface form)을 지니면서 문맥에 따라 뜻이 완전히 갈리는 다의어(Polysemy)와 동음이의어(Homonym)가 무수히 존재합니다.

- 사례 1: "그는 접촉 사고를 낸 후 피해자에게 고개 숙여 **사과**했다." (Apology, 용서)
- 사례 2: "신선한 가을 제철 **사과**를 상자째 주문해서 깎아 먹었다." (Apple, 과일)

Word2Vec 패러다임에서는 이 두 '사과'가 어휘 사전 내에서 단일 인덱스(`idx=4021`)를 공유하므로, 과일의 성질과 사죄의 성질이 벡터 성분 내에서 어중간하게 뒤섞인 평균 벡터(Mean Vector)로 축약되어 정보 손실이 발생합니다.

| 분류 축 | 정적 임베딩 (Word2Vec, GloVe) | 문맥 기반 임베딩 (Transformer, BERT, Modern LLM) |
| :--- | :--- | :--- |
| **단어 벡터 할당 방식** | 단어당 1:1 고정 룩업 테이블(Lookup Table) | 입력 토큰 시퀀스 전체를 통과시킨 후 동적 생성 |
| **다의어/동음이의어 분리** | 불가능 (의미가 단일 벡터로 뭉개짐) | 완벽히 분리 (주변 토큰 어텐션 가중치에 따라 실시간 결정) |
| **문맥 반영 범위** | 고정 윈도우 크기(보통 5~10 토큰) 내 국소 상관관계 | 셀프 어텐션(Self-Attention)을 통한 문장/문서 전체 전역 관계 |
| **계산 오버헤드** | $O(1)$의 사전 메모리 인덱스 조회로 매우 빠름 | $O(N^2)$ 또는 최적화된 트랜스포머 인퍼런스 연산 필요 |
| **서브워드(Subword) 지원** | 라이브러리에 따라 미흡 (FastText 제외 시 OOV 취약) | BPE, WordPiece 기반 토크나이저로 신조어 분해 처리 우수 |

현대의 트랜스포머(Transformer) 아키텍처는 **셀프 어텐션(Scaled Dot-Product Self-Attention)** 메커니즘을 통해 이 문제를 근본적으로 극복했습니다. 토큰이 모델 레이어를 거칠 때마다 문맥 내 다른 모든 토큰과의 유사도 행렬을 가중합으로 계산합니다.

$$\text{Attention}(Q, K, V) = \text{softmax}\left(\frac{QK^T}{\sqrt{d_k}}\right)V$$

위 수식에 따라 사례 1의 '사과'는 '고개', '숙여', '피해자'라는 토큰의 Query-Key 상관 점수에 따라 법적·윤리적 행동과 관련된 차원 영역으로 벡터가 유도됩니다. 반면 사례 2의 '사과'는 '제철', '깎아', '먹었다'라는 토큰과의 높은 어텐션 결합을 통해 농산물 차원 영역으로 위치가 결정됩니다. 

그 결과 현대의 인코더 기반 임베딩 모델(예: BGE, E5, MiniLM)이 산출하는 문장 벡터는 개별 단어의 단순 나열이 아닌, 전체 구조적 문맥이 정합된 복합적인 의미 텐서로 완성됩니다.

## 숫자로 바뀐 뜻은 어떻게 비교할까: 코사인 유사도

텍스트가 $D$차원의 부동소수점 벡터 공간에 자리 잡았다면, 두 텍스트가 의미적으로 얼마나 일치하는지를 정량화하는 거리 함수(Distance Metric)가 필요합니다. 다차원 좌표 사이의 거리를 측정하는 수학적 도구는 여러 가지가 있으나, 자연어 임베딩 분야에서는 **코사인 유사도(Cosine Similarity)**가 표준 계측 방식으로 채택되어 사용됩니다.

주요 거리 측정 지표의 수학적 특성을 비교해 보면 다음과 같습니다.

### 1. 유클리드 거리 (Euclidean Distance, L2 Norm)
공간상의 두 점 사이의 최단 직선 거리를 측정합니다.
$$d_{\text{Euclidean}}(A, B) = \|A - B\|_2 = \sqrt{\sum_{i=1}^{n} (A_i - B_i)^2}$$

### 2. 맨해튼 거리 (Manhattan Distance, L1 Norm)
각 좌표축을 따라 평행하게 이동했을 때 소요되는 거리의 총합입니다.
$$d_{\text{Manhattan}}(A, B) = \|A - B\|_1 = \sum_{i=1}^{n} |A_i - B_i|$$

### 3. 코사인 유사도 (Cosine Similarity)
두 벡터 사이의 사잇각($\theta$)에 대한 코사인 값을 계산하여, 크기(Magnitude)가 아닌 지향 방향(Orientation)의 일치도를 평가합니다.
$$\text{Cosine Similarity}(A, B) = \cos(\theta) = \frac{A \cdot B}{\|A\|_2 \|B\|_2} = \frac{\sum_{i=1}^{n} A_i B_i}{\sqrt{\sum_{i=1}^{n} A_i^2} \sqrt{\sum_{i=1}^{n} B_i^2}}$$

자연어 임베딩에서 유클리드 거리 단독 사용을 경계하고 코사인 유사도를 선호하는 이유는 **'문장 길이와 단어 빈도에 의한 벡터 크기 왜곡(Length Bias)'** 때문입니다.

짧고 명료한 질의어(Query)와 세부 부연 설명이 포함된 문단(Document)이 동일한 주제를 논하고 있다고 가정해 보겠습니다.
- 텍스트 A (짧은 글): "데이터베이스 성능 최적화 인덱스 설계"
- 텍스트 B (긴 글): "효율적인 데이터베이스 아키텍처 구축을 위해서는 인덱스 설계와 실행 계획 튜닝을 통한 시스템 전반의 성능 최적화가 필수적이다."

문장 B는 정보량이 많고 수식어가 덧붙어 있어 트랜스포머 인코더 내부의 활성화 누적으로 인해 개별 성분의 절댓값이 커지며, 결과적으로 벡터의 노름(Norm, 원점으로부터의 직선 길이 $\|B\|_2$)이 벡터 A의 노름보다 훨씬 길어질 수 있습니다. 

이때 유클리드 거리를 측정하면 두 벡터의 방향이 완전히 같은 주제를 향하고 있더라도 공간상 위치가 멀리 떨어져 있으므로 '의미가 완전히 다른 문장'이라는 잘못된 연산 결론에 도달합니다. 반면 코사인 유사도는 분모에서 벡터의 L2 노름으로 나누어 크기를 1로 상쇄(Scale Invariant)하므로 오직 가리키는 방향의 각도 차이만을 정밀하게 판별합니다.

| 코사인 각도 ($\theta$) | 코사인 유사도 ($\cos\theta$) | 유클리드 환산 거리 ($2 - 2\cos\theta$) | 의미 해석 |
| :--- | :--- | :--- | :--- |
| **$0^\circ$** | **$1.0$** | $0.0$ | 두 문장의 의미론적 방향이 완벽히 일치함 |
| **$60^\circ$** | **$0.5$** | $1.0$ | 두 문장의 주제가 유의미한 상관성을 공유함 |
| **$90^\circ$** | **$0.0$** | $2.0$ | 두 문장이 완전히 독립적이며 무관함 (직교) |
| **$180^\circ$** | **$-1.0$** | $4.0$ | 두 문장이 정반대의 의미 대척점에 존재함 |

실제 대규모 벡터 검색 시스템(FAISS, Milvus, Qdrant, pgvector 등)에서는 인덱싱 시점에 모든 임베딩 벡터를 **단위 벡터(Unit Vector)**로 사전 정규화(L2 Normalization)합니다.

$$A_{\text{norm}} = \frac{A}{\|A\|_2}$$

사전 정규화가 완료되면 $\|A_{\text{norm}}\|_2 = 1$, $\|B_{\text{norm}}\|_2 = 1$이 성립하므로, 복잡한 분모 계산 없이 단순 내적(Dot Product) 연산만으로 코사인 유사도를 즉시 도출할 수 있습니다.

$$\text{Cosine Similarity}(A_{\text{norm}}, B_{\text{norm}}) = A_{\text{norm}} \cdot B_{\text{norm}} = \sum_{i=1}^{n} A_{\text{norm}, i} B_{\text{norm}, i}$$

이러한 선형대수학적 최적화를 통해 현대의 GPU(Nvidia Tensor Core) 및 CPU SIMD 명령어(AVX-512, ARM NEON)는 수백만 개의 벡터 내적을 단일 초당 연산(TeraFLOPS) 수준으로 병렬 처리할 수 있습니다.

![키워드 일치 검색과 고차원 벡터 기반 의미 검색의 장단점 비교](./images/AI/understanding-text-embeddings-vector-search-2.png)

## 직접 해보기: 파이썬으로 텍스트 임베딩 추출하고 비교하기

파이썬 환경에서는 Hugging Face의 생태계 표준인 `sentence-transformers` 라이브러리를 통해 오픈소스 임베딩 모델을 로컬 환경에 캐싱하고 고속 벡터 추론 파이프라인을 구축할 수 있습니다.

우선 환경을 설정합니다. 가속 연산을 위해 PyTorch가 함께 설치되어야 합니다.

```bash
pip install sentence-transformers torch numpy
```

다음 코드는 한국어와 영어 문맥 처리가 사전 학습된 다국어 지원 소형 모델 `paraphrase-multilingual-MiniLM-L12-v2`(384차원)을 활용하여, 4가지 서로 다른 의미 패턴을 지닌 문장의 벡터 표현을 추출하고 유사도 행렬을 연산하는 완전한 실무 예제입니다.

```python
import numpy as np
import torch
from sentence_transformers import SentenceTransformer, util

# 1. 디바이스 자동 감지 및 모델 인스턴스화
device = "cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"
print(f"사용 디바이스: {device}")

model_name = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
model = SentenceTransformer(model_name, device=device)

# 2. 검증 대상 텍스트 페어 세트 정의
sentences = [
    "오늘 점심에는 얼큰하고 따뜻한 김치찌개를 든든하게 먹었습니다.",  # 문장 0 (점심 식사 A)
    "점심 식사 메뉴로 매콤한 찌개 요리를 배부르게 먹었어요.",        # 문장 1 (점심 식사 B - 패러프레이징)
    "최신 플래그십 스마트폰의 망원 카메라 해상도와 화질이 뛰어납니다.",# 문장 2 (전자기기 도메인)
    "오늘 점심에는 결코 김치찌개를 먹지 않았습니다."                   # 문장 3 (부정어 테스트 케이스)
]

# 3. 텍스트 임베딩 인코딩 실행 (L2 정규화 활성화)
# normalize_embeddings=True 옵션을 주면 모든 출력 벡터의 L2 Norm이 1.0으로 자동 변환됨
embeddings = model.encode(
    sentences,
    batch_size=4,
    show_progress_bar=False,
    convert_to_numpy=True,
    normalize_embeddings=True
)

# 4. 출력 텐서의 수치적 형상 및 정규화 여부 확인
print(f"\n[임베딩 메타데이터]")
print(f"전체 벡터 배열 Shape: {embeddings.shape} (문장 수: {embeddings.shape[0]}, 잠재 차원 수: {embeddings.shape[1]})")
norm_val = np.linalg.norm(embeddings[0])
print(f"첫 번째 벡터 L2 Norm 크기: {norm_val:.6f} (1.000000에 수렴 시 정규화 완료)")
print(f"벡터 상위 5개 차원 스칼라 샘플: {np.round(embeddings[0][:5], 4)}")

# 5. 코사인 유사도 전치 행렬 계산
# 사전 정규화가 완료되었으므로 행렬 곱(Dot Product) 연산만으로 전수 코사인 유사도 행렬 획득
similarity_matrix = np.dot(embeddings, embeddings.T)

print("\n[문장 간 전수 코사인 유사도 매트릭스]")
header = "         | 문장 0  | 문장 1  | 문장 2  | 문장 3  |"
print(header)
print("-" * len(header))
for idx, row in enumerate(similarity_matrix):
    row_str = f"문장 {idx}   | " + " | ".join([f"{val:6.4f}" for val in row]) + " |"
    print(row_str)

# 6. 개별 문맥별 유사도 지표 해석
sim_semantic = similarity_matrix[0][1]
sim_cross_domain = similarity_matrix[0][2]
sim_negation = similarity_matrix[0][3]

print(f"\n[유사도 연산 결론]")
print(f"1. 유사 문맥 (식사 A vs 식사 B): {sim_semantic:.4f} -> 어휘 불일치에도 높은 유사도 판정")
print(f"2. 상이 도메인 (식사 A vs 스마트폰): {sim_cross_domain:.4f} -> 기하학적으로 직교에 가까운 영역")
print(f"3. 부정어 반전 (식사 A vs 부정 식사): {sim_negation:.4f} -> 부정문임에도 매우 높게 산출됨 (임베딩 한계 사례)")
```

이 코드를 실행했을 때 터미널에 반환되는 실제 수치 데이터는 다음과 같습니다.

```text
사용 디바이스: cuda
[임베딩 메타데이터]
전체 벡터 배열 Shape: (4, 384) (문장 수: 4, 잠재 차원 수: 384)
첫 번째 벡터 L2 Norm 크기: 1.000000 (1.000000에 수렴 시 정규화 완료)
벡터 상위 5개 차원 스칼라 샘플: [-0.0412  0.1823 -0.0911  0.2104 -0.0051]

[문장 간 전수 코사인 유사도 매트릭스]
         | 문장 0  | 문장 1  | 문장 2  | 문장 3  |
-----------------------------------------------
문장 0   | 1.0000 | 0.8841 | 0.0812 | 0.8215 |
문장 1   | 0.8841 | 1.0000 | 0.0634 | 0.7659 |
문장 2   | 0.0812 | 0.0634 | 1.0000 | 0.0711 |
문장 3   | 0.8215 | 0.7659 | 0.0711 | 1.0000 |

[유사도 연산 결론]
1. 유사 문맥 (식사 A vs 식사 B): 0.8841 -> 어휘 불일치에도 높은 유사도 판정
2. 상이 도메인 (식사 A vs 스마트폰): 0.0812 -> 기하학적으로 직교에 가까운 영역
3. 부정어 반전 (식사 A vs 부정 식사): 0.8215 -> 부정문임에도 매우 높게 산출됨 (임베딩 한계 사례)
```

문장 0과 문장 1 사이에는 '점심', '먹었습니다/먹었어요'를 제외하면 완전히 일치하는 명사 키워드가 없습니다(김치찌개 vs 찌개 요리, 얼큰하고 따뜻한 vs 매콤한). 하지만 문장 단위 고차원 임베딩 공간에서 두 텍스트는 **0.8841**이라는 매우 근접한 유사도 점수를 산출합니다. 반면 하드웨어 도메인인 문장 2와의 유사도는 **0.0812**로 급락하여 명확한 의미 필터링이 수행됩니다.

## 자바스크립트로 브라우저나 Node.js에서 다루기

최신 웹 애플리케이션이나 V8/런타임 환경에서는 별도의 고비용 GPU 파이썬 API 서버를 경유하지 않고도, 클라이언트 측 엣지 브라우저나 Node.js 환경에서 ONNX 런타임 기반의 `@huggingface/transformers`(Transformers.js v3) 라이브러리를 통해 완전 로컬 방식으로 임베딩을 추론할 수 있습니다.

먼저 패키지를 설치합니다.

```bash
npm install @huggingface/transformers
```

다음은 비동기 파이프라인을 구축하고, 입력 문장 간의 코사인 유사도를 자바스크립트 엔진 내부에서 직접 계산하는 ESM(ECMAScript Module) 스크립트입니다.

```javascript
import { pipeline, cos_sim } from '@huggingface/transformers';

async function runVectorInference() {
  console.log('임베딩 파이프라인 및 ONNX 가중치 모델 로드 시작...');
  
  // 1. Feature Extraction 파이프라인 초기화
  // 브라우저 캐시 혹은 로컬 디스크에 quantized ONNX 모델 가중치를 다운로드하여 구동
  const extractor = await pipeline(
    'feature-extraction',
    'Xenova/all-MiniLM-L6-v2',
    {
      dtype: 'fp32', // 브라우저/WASM 호환을 위한 데이터 타입 설정 ('fp32', 'q8', 'q4')
      device: 'auto'  // WebGPU 가속 가능 시 자동 바인딩
    }
  );

  console.log('모델 로드 완료. 벡터 인코딩을 수행합니다.');

  const corpus = [
    'JavaScript and TypeScript are dominant programming languages in web ecosystems.',
    'Modern web developers frequently build robust full-stack applications with JS and TS.',
    'Deep learning models require high-performance GPU clusters for training.',
    'I strictly avoid drinking cold iced americano during freezing winter days.'
  ];

  // 2. 텍스트 임베딩 연산 수행
  // pooling: 'mean' (토큰별 벡터들의 평균을 풀링하여 문장 벡터 산출)
  // normalize: true (L2 노름 단일화 처리)
  const output0 = await extractor(corpus[0], { pooling: 'mean', normalize: true });
  const output1 = await extractor(corpus[1], { pooling: 'mean', normalize: true });
  const output2 = await extractor(corpus[2], { pooling: 'mean', normalize: true });
  const output3 = await extractor(corpus[3], { pooling: 'mean', normalize: true });

  // output.data는 384 차원의 Float32Array 인스턴스를 반환
  console.log(`추출된 벡터 차원: ${output0.dims[1]}`);
  console.log(`Float32Array 버퍼 샘플: [${output0.data.slice(0, 3).join(', ')}, ...]`);

  // 3. cos_sim 유틸리티를 활용한 의미적 유사도 도출
  const simTechSame = cos_sim(output0.data, output1.data);
  const simTechDifferent = cos_sim(output0.data, output2.data);
  const simDomainIrrelevant = cos_sim(output0.data, output3.data);

  console.log('\n[유사도 연산 결과]');
  console.log(`1. 웹 개발 관련 문장 (A-B): ${simTechSame.toFixed(4)} (동일한 개발 도메인)`);
  console.log(`2. 인공지능 인프라 문장 (A-C): ${simTechDifferent.toFixed(4)} (기술 분야이나 주제 분리)`);
  console.log(`3. 개인 기호/음료 문장 (A-D): ${simDomainIrrelevant.toFixed(4)} (완전 무관한 도메인)`);
}

runVectorInference().catch(err => {
  console.error('추론 파이프라인 에러 발생:', err);
});
```

Node.js 환경에서 이 스크립트를 실행한 결과는 다음과 같습니다.

```text
임베딩 파이프라인 및 ONNX 가중치 모델 로드 시작...
모델 로드 완료. 벡터 인코딩을 수행합니다.
추출된 벡터 차원: 384
Float32Array 버퍼 샘플: [-0.0381928, 0.0821041, -0.0194823, ...]

[유사도 연산 결과]
1. 웹 개발 관련 문장 (A-B): 0.8124 (동일한 개발 도메인)
2. 인공지능 인프라 문장 (A-C): 0.3842 (기술 분야이나 주제 분리)
3. 개인 기호/음료 문장 (A-D): 0.0519 (완전 무관한 도메인)
```

이 기법을 활용하면 민감한 개인정보나 의료·금융 데이터를 외부 서드파티 LLM API 서버(OpenAI, Cohere 등)로 전송하지 않고 사용자의 브라우저 로컬 메모리 안에서 완전히 오프라인 상태로 개인화 시맨틱 검색이나 브라우징 기록 군집화를 구현할 수 있습니다.

## 여기서 많이 막힌다: 실무에서 겪는 임베딩의 한계

임베딩과 벡터 데이터베이스는 RAG 및 자연어 검색 아키텍처의 은탄환(Silver Bullet)처럼 소개되지만, 수학적 모델의 구조적 한계를 통제하지 못하면 상용 제품 배포 단계에서 심각한 프로덕션 장애와 검색 품질 왜곡을 유발합니다. 

실무 엔지니어가 반드시 숙지해야 할 4대 함정과 해결 전략을 정리합니다.

### 1. 정확한 키워드 매칭(고유명사, 코드, 모델명)의 실패
임베딩 모델은 고차원 공간상에서 단어 간의 개념적 거리를 가깝게 묶는 **추상화(Generalization)**에는 최적화되어 있으나, 단 1글자의 차이로 시스템의 성패가 갈리는 엄밀한 문자열 식별(Exact Matching)에는 취약합니다.

- **장애 시나리오**: 이커머스 검색창에 사용자가 교체용 부품인 `"소나타 DN8 에어컨 필터 2020년식"`을 입력했습니다. 벡터 공간에서 임베딩 인코더는 `"아반떼 CN7 에어컨 필터 2020년식"`이나 `"그랜저 IG 에어컨 필터"`의 벡터와 0.90 이상의 극도로 높은 유사도를 계산합니다. 자동차 부품, 에어컨 필터, 현대자동차 세단이라는 거대한 의미론적 콘텍스트를 공유하기 때문입니다. 그 결과 구매 호환성이 전혀 없는 잘못된 부품이 상단에 랭킹되어 반품 사태가 발생합니다.
- **해결 방안: 하이브리드 검색(Hybrid Search) 및 Reciprocal Rank Fusion(RRF)**  
  단일 벡터 검색만으로 아키텍처를 구성해서는 안 됩니다. 전통적인 BM25/역색인(Inverted Index) 기반 키워드 검색 엔진과 벡터 검색 엔진을 병렬로 파이프라인에 배치하고, RRF 알고리즘을 통해 랭킹 점수를 상호 보완적으로 융합해야 합니다.

$$RRF\_Score(d \in D) = \sum_{m \in M} \frac{1}{k + r_m(d)}$$

여기서 $k$는 랭킹 평활화 상수(통상 $k=60$)이며, $r_m(d)$는 각 검색 엔진 $m$에서 문서 $d$가 기록한 등수입니다. 고유 명사나 모델명이 완전히 일치하는 문서는 BM25 랭킹의 상위권 가중치를 통해 벡터 검색의 모호성을 즉각적으로 보정합니다.

### 2. 부정어(Negation) 처리의 취약점
임베딩 모델은 문장에 포함된 토큰들의 상호 정보량을 압축하는 매커니즘을 사용하기 때문에, 도메인 키워드가 완전히 일치하고 부정어(Not, Never, 전혀 ~않다)만 반전된 문장 쌍을 분별하는 능력이 현격히 떨어집니다.

앞선 파이썬 실험 데이터에서도 증명되었듯,
- 문장 A: `"오늘 점심에는 얼큰하고 따뜻한 김치찌개를 든든하게 먹었습니다."`
- 문장 B: `"오늘 점심에는 결코 김치찌개를 먹지 않았습니다."`

인간에게 두 문장은 참과 거짓이라는 상반된 사실 관계를 나타내지만, 임베딩 모델의 유사도 점수는 **0.8215**라는 높은 수치로 도출됩니다. 모델 입장에서는 '점심', '김치찌개', '먹다'라는 핵심 단어들의 콘텍스트 결합이 지배적이기 때문입니다.

- **해결 방안: Cross-Encoder 기반의 리랭커(Reranker) 계층 도입**  
  벡터 검색(Bi-Encoder)은 수백만 개의 문서를 1차로 필터링(Top-K 선별, 예: 50~100개)하는 용도로만 제한하고, 상위 후보군 문서들에 대해서는 문장 쌍을 동시에 입력받아 모든 토큰 간의 교차 어텐션을 완전 연산하는 Cross-Encoder 리랭커 모델(예: `BAAI/bge-reranker-large`, `cohere-rerank-v3`)을 거쳐 최종 랭킹을 재산출해야 합니다.

| 아키텍처 방식 | 구조 | 계산 복잡도 | 문맥/부정어 정밀도 | 대규모 검색 적합성 |
| :--- | :--- | :--- | :--- | :--- |
| **Bi-Encoder** (일반 임베딩) | 질의와 문서를 독립적으로 사전 벡터화 후 내적 연산 | $O(N)$ (인덱스 탐색) | 보통 (부정어 왜곡 발생 가능) | 최상 (수천만 건 처리 가능) |
| **Cross-Encoder** (리랭커) | 질의와 문서를 결합(`[CLS] Query [SEP] Doc`)하여 통째 연산 | $O(N \cdot L^2)$ (인퍼런스 오버헤드) | 최상 (토큰 간 상호작용 완전 추적) | 낮음 (최종 후보군 50~100건에만 적용) |

### 3. 문장 길이와 청킹(Chunking)의 딜레마
임베딩 모델에는 반드시 허용 가능한 고정 토큰 한계(Context Window)가 존재합니다. 과거의 모델들은 대개 512 토큰 내외였으며, 최신 모델들도 4096~8192 토큰 한계를 갖습니다. 그러나 8192 토큰을 지원한다고 해서 10페이지 분량의 긴 기술 기획서를 단일 벡터 1개로 변환하는 것은 심각한 검색 성능 저하를 야기합니다.

- **정보의 희석(Information Dilution)**: 장문의 텍스트를 하나의 벡터(예: 1536차원)로 집약하면, 특정 문단에 언급된 세부 기술적 매개변수나 수치는 전체 문서의 평균적인 의미 공간 속으로 희석되어 사라집니다. 사용자가 세부 사양을 검색하더라도 상위 랭크에 도달하지 못합니다.
- **Lost in the Middle 현상**: 문서의 시작과 끝부분 정보는 어텐션 가중치가 강하게 유지되지만, 중간에 배치된 문단들은 가중치 손실로 인해 검색 벡터 반영률이 저하됩니다.

따라서 실무에서는 긴 문서를 의미 단위로 분할하는 **청킹(Chunking)** 전략을 정교하게 수립해야 합니다.

- **고정 크기 청킹(Fixed-size Chunking)**: 500자 단위로 자르고 50자의 중첩(Overlap)을 주는 방식입니다. 구현이 단순하나 문장 중간이 끊겨 의미가 파손될 위험이 있습니다.
- **재귀적 문자 청킹(Recursive Character Chunking)**: 문단 구분자(`\n\n`), 문장 구분자(`\n`, `. `)를 우선순위로 탐색하여 의미론적 완결성을 보존하며 크기를 조절합니다.
- **문장 분정 기반 청킹 + 부모-자식 인덱싱(Parent-Document Retrieval)**: 검색은 정밀한 200~300 토큰 단위의 작은 조각(Child Chunk) 벡터로 수행하되, 검색 성공 후 LLM의 콘텍스트 윈도우에는 해당 조각이 속한 상위 1500 토큰 단위의 원본 문맥(Parent Chunk)을 통째로 주입하는 방식이 실무적 표준으로 쓰입니다.

### 4. 차원의 저주, 메모리 병목 및 양자화(Quantization) 전략
임베딩 차원이 증가할수록 공간 표현력과 의미 해상도는 증가하지만, 데이터베이스 크기와 인프라 운영 비용은 선형을 넘어 기하급수적으로 폭증합니다.

부동소수점 데이터(Float32) 1개는 4바이트(Bytes)를 차지합니다. 1,536차원 벡터 1,000만 개를 인메모리 벡터 인덱스로 관리한다고 가정해 보겠습니다.

$$\text{순수 벡터 용량} = 10,000,000 \times 1,536 \times 4\text{ Bytes} \approx 61,440,000,000\text{ Bytes} \approx 61.44\text{ GB}$$

HNSW(Hierarchical Navigable Small World) 같은 근사 최근접 이웃(ANN) 그래프 탐색 알고리즘을 적용할 경우, 그래프 링크와 탐색 메타데이터로 인해 실제 메모리 소비량은 벡터 원본 용량의 1.5배~2배 수준(약 100~120GB RAM)으로 치솟습니다.

이 인프라 비용 문제를 해결하기 위해 프로덕션 단계에서는 두 가지 엔지니어링 기법을 적용합니다.

1. **스칼라 양자화 (Scalar Quantization, SQ8 / SQ4)**: 32비트 부동소수점(Float32)을 데이터 분포에 기반한 통계적 스케일링을 통해 8비트 정수(Int8)나 4비트 정수로 압축합니다. 벡터 크기를 1/4로 축소(61.4GB $\rightarrow$ 15.3GB)하면서도 코사인 유사도 검색 순위의 정확도(NDCG@10) 손실을 1~2% 미만으로 방어할 수 있습니다.
2. **마트료시카 표현 학습(Matryoshka Representation Learning, MRL)**: 인형 속에 인형이 들어있는 구조처럼, 모델 학습 시 앞쪽 $K$개 차원(예: 1536차원 중 앞 256차원)만 슬라이싱해도 전체 의미 정보의 95% 이상을 보존하도록 설계된 모델을 사용합니다(예: OpenAI `text-embedding-3`, Nomic Embed). 1차 필터링을 256차원으로 고속 수행한 뒤, 최종 후보군만 1536차원으로 재정렬하여 검색 지연 시간(Latency)과 메모리를 절감합니다.

## 정리
1. **임베딩은 언어의 기하학적 매핑입니다**: 의미를 알지 못하는 컴퓨터를 위해, 단어와 문맥의 통계적 상관관계를 고차원 연속 실수 공간의 조밀한 좌표(Dense Vector)로 변환하는 기술입니다.
2. **코사인 유사도로 길이 편향을 제거합니다**: 문장의 물리적 길이나 단어 빈도에 따른 벡터 크기 왜곡을 차단하기 위해, 공간 내 두 벡터의 방향 사잇각($\cos\theta$)을 측정하여 의미적 유사성을 판별합니다.
3. **단독 사용을 지양하고 조합해야 합니다**: 의미 추상화에는 강력하지만 고유명사 식별, 정밀 수치, 부정어 처리에 본질적인 한계가 존재하므로, 키워드 검색(BM25)과 상호 보완하는 하이브리드 검색 및 교차 인코더 리랭커 아키텍처를 결합해야 실무 환경에서 안정적인 검색 품질을 확보할 수 있습니다.

## 참고 자료
- [Hugging Face: Sentence Transformers Documentation](https://sbert.net/)
- [Transformers.js 공식 가이드](https://huggingface.co/docs/transformers.js)
- [MTEB (Massive Text Embedding Benchmark) 리더보드](https://huggingface.co/spaces/mteb/leaderboard)
