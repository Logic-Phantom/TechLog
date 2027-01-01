---
date: '2027-01-02'
title: 'AI 화면은 왜 모두 채팅창처럼 생겼을까: 생성형 UI의 원리'
categories: ['AI', 'AI Design']
summary: '말풍선 대신 맞춤형 컴포넌트가 뜨는 화면'
thumbnail: './images/AI/generative-ui-beyond-chat-interface.png'
comments: true
---
# AI 화면은 왜 모두 채팅창처럼 생겼을까: 생성형 UI의 원리

> 거대한 텍스트 덩어리를 읽는 대신, 지금 당장 필요한 버튼과 슬라이더가 화면에 직접 나타나도록 만드는 생성형 UI(Generative UI)의 구조를 살펴봅니다.

## 30초 요약
- **패러다임의 전환**: 생성형 UI(Generative UI, GenUI)는 AI 모델이 단순한 텍스트 토큰을 순차 출력하는 것을 넘어, 현재 대화 맥락에 최적화된 프론트엔드 컴포넌트(버튼, 차트, 데이터 테이블, 예약 폼 등)를 동적으로 선택하고 조합해 렌더링하는 기법입니다.
- **인지 부하 및 상호작용 비용 절감**: 수백 자에 달하는 마크다운 텍스트를 읽고 재입력하는 대신, 그래픽 인터페이스를 즉각 조작(One-click)할 수 있어 키스트로크 레벨 모델(KLM) 기준 작업 완료 시간을 60% 이상 단축합니다.
- **안전한 도구 호출(Tool Calling) 아키텍처**: 브라우저에서 위험한 임의 코드(`eval()`)를 실행하는 것이 아니라, 서버와 클라이언트에 사전 정의된 디자인 시스템 컴포넌트에 엄격한 스키마 검증(Zod)을 거친 JSON Props를 주입하는 방식으로 구동됩니다.
- **적용 대상**: 데이터 시각화, 파라미터 필터링, 결제 및 예약 승인, 다단계 설정 변경 등 사용자의 시각적 검증과 명시적 동의가 필수적인 고가치 워크플로에 최적화되어 있습니다.

## 긴 글을 읽느라 지치는 대화창의 한계

컴퓨터 인터페이스의 역사는 텍스트 기반의 CLI(명령줄 인터페이스)에서 직관적인 GUI(그래픽 사용자 인터페이스)로 진화해 왔습니다. 그러나 ChatGPT의 등장 이후 폭발적으로 확산된 대형 언어 모델(LLM) 서비스들은 역설적이게도 사용자들을 다시 1970년대의 단일 터미널 창과 유사한 '채팅 인터페이스'에 가두어 버렸습니다.

사용자가 "이번 주 금요일 서울에서 제주도로 가는 오후 2시 이후 항공권 중 저렴한 순서로 3개만 추천해 줘"라고 질문했을 때 전형적인 텍스트 챗봇이 반환하는 출력은 대략 다음과 같습니다.

```markdown
제주도 항공편 3곳을 안내해 드립니다.

1. **에어제주 705편**: 김포(GMP) 14:20 -> 제주(CJU) 15:30 (소요 시간 1시간 10분)
   - 정상 운임: 84,200원 / 유류할증료 및 세금 포함: 96,400원
   - 잔여 좌석: 3석 (할인석)
2. **한라항공 112편**: 김포(GMP) 15:05 -> 제주(CJU) 16:15 (소요 시간 1시간 10분)
   - 정상 운임: 89,000원 / 유류할증료 및 세금 포함: 101,200원
   - 잔여 좌석: 7석 (일반석)
3. **탐라에어 331편**: 김포(GMP) 16:40 -> 제주(CJU) 17:55 (소요 시간 1시간 15분)
   - 정상 운임: 76,500원 / 유류할증료 및 세금 포함: 88,700원
   - 잔여 좌석: 1석 (특가석)

어떤 항공권으로 예약을 진행해 드릴까요? 탑승객 정보와 원하시는 결제 수단을 입력해 주세요.
```

이 방식은 세 가지 심각한 인터랙션 병목을 유발합니다.

### 1. 인지 부하(Cognitive Load)의 급증
인간의 단기 작업 기억(Working Memory) 용량은 조지 밀러의 법칙에 따라 한 번에 5~9개의 정보 단위(Chunk)로 제한됩니다. 위와 같이 나열된 줄글 형태의 텍스트에서 사용자는 시선(Eye tracking)을 위아래로 반복 이동하며 출발 시각, 최종 운임, 잔여 좌석이라는 변수를 머릿속에서 테이블 형태로 역재구성해야 합니다. 모바일 환경처럼 뷰포트가 좁은 화면에서는 스크롤 압박까지 겹쳐 정보 비교에 소모되는 피로도가 극대화됩니다.

### 2. 키스트로크 레벨 모델(KLM) 관점의 상호작용 비효율
GUI 환경이라면 사용자는 운임 필터를 누르거나 '예약하기' 버튼 하나를 클릭(약 0.2~0.5초 소요)하는 것으로 다음 상태를 트리거합니다. 그러나 순수 텍스트 챗봇에서는 "첫 번째 에어제주 705편 성인 1명 예약 진행해 줘"라는 문장을 직접 입력해야 합니다. 
모바일 가상 키보드 기준으로 30~40타를 입력하고 오타를 수정하는 데 평균 8~12초가 소요됩니다. 텍스트 인터페이스가 오히려 인간의 물리적 작업 시간을 15배 이상 낭비하게 만드는 셈입니다.

### 3. 스트리밍 지연과 정보 대역폭(Bandwidth)의 불균형
LLM의 텍스트 토큰 생성 속도는 초당 약 30~80 토큰 수준입니다. 400단어 분량의 텍스트 응답이 화면에 모두 출력되기까지 최소 3~5초 이상의 스트리밍 렌더링을 기다려야 합니다. 
반면 프론트엔드 엔지니어링 관점에서 3개의 항공편 카드 컴포넌트를 브라우저에 렌더링하는 데 필요한 순수 데이터 페이로드는 불과 1KB 미만의 JSON 데이터이며, 렌더링 프레임 타임은 16ms(60fps 기준) 이내입니다. 즉, 비정형 텍스트를 줄줄이 쏟아내는 것은 네트워크 대역폭과 디스플레이의 정보 전달 밀도 양쪽 모두에서 비효율적입니다.

![기존 채팅창 텍스트와 동적 생성형 UI 컴포넌트의 렌더링 방식 비교](./images/AI/generative-ui-beyond-chat-interface-1.png)

## 생성형 UI는 어떻게 화면을 조립할까

생성형 UI에 대한 가장 흔한 오해 중 하나는 "LLM이 즉석에서 위험한 React 컴포넌트 코드나 바닐라 자바스크립트/HTML 문자열을 생성하고, 브라우저가 이를 `dangerouslySetInnerHTML` 또는 `eval()`로 실행하는 것인가?"라는 의구심입니다.

이러한 임의 코드 실행 방식은 프로덕션 환경에서 다음과 같은 치명적 결함을 초래하므로 절대 사용되지 않습니다.
- **보안 파탄 (XSS Injection)**: 탈옥(Jailbreak) 프롬프트에 의해 악의적인 인라인 스크립트가 실행될 수 있습니다.
- **디자인 시스템 파괴**: 일관된 패딩, 타이포그래피, 테마 토큰이 적용되지 않아 브랜드 아이덴티티가 붕괴됩니다.
- **런타임 크래시**: LLM이 닫히지 않은 HTML 태그나 존재하지 않는 전역 객체를 참조하는 코드를 생성할 경우 리액트 가상 돔(Virtual DOM) 전체가 언마운트됩니다.

실제 상용 레벨의 생성형 UI 아키텍처는 **도구 호출(Tool Calling / Function Calling)**과 **컴포넌트 레지스트리(Component Registry)**의 조합으로 동작합니다.

```
[사용자 발화]
       │
       ▼
[LLM (Tool Calling 모드)] ──(사전 등록된 UI 스키마 분석)
       │
       ▼ (정형화된 JSON Props 스트리밍)
{
  tool: "renderFlightSelector",
  arguments: { flights: [...] }
}
       │
       ▼
[Zod 런타임 스키마 검증 엔진] ──(파라미터 타입 및 무결성 검증)
       │
       ▼
[프론트엔드 컴포넌트 레지스트리]
       │
       ▼
[<FlightSelector {...validatedProps} /> 동적 렌더링]
```

### 아키텍처 5단계 파이프라인

1. **컴포넌트 카탈로그 등록**: 프론트엔드/백엔드 개발팀은 사내 디자인 시스템(Design System)을 준수하는 리액트 컴포넌트의 입출력 명세(Props Interface)를 Zod 스키마로 작성하고, 이를 LLM이 이해할 수 있는 도구(Tool)로 등록합니다.
2. **의도 파악 및 도구 분기**: LLM은 사용자의 입력 맥락을 분석하여 일반 텍스트 설명이 적절한지, 시각적 인터페이스가 필요한지 판단합니다. 컴포넌트 출력이 최선이라고 판단되면 사전에 약속된 UI 도구를 호출(Call)하도록 토큰을 방출합니다.
3. **구조화된 JSON 스트리밍**: 모델은 자연어 문장 대신 컴포넌트의 Props 규격에 맞추어 키-값 쌍으로 구성된 JSON 스트림을 클라이언트로 내려보냅니다.
4. **스키마 검증 및 파싱**: 브라우저 런타임 또는 Next.js RSC(React Server Components) 파이프라인은 유입되는 JSON 청크를 실시간으로 파싱하고 Zod 스키마로 검증합니다.
5. **컴포넌트 인스턴스화**: 검증된 Props가 클라이언트의 안전한 컴포넌트 슬롯에 전달되어 즉각적인 상호작용이 가능한 리액트 엘리먼트로 마운트됩니다.

![사용자 프롬프트, 도구 호출, 구조화 JSON, 리액트 컴포넌트 매핑 흐름도](./images/AI/generative-ui-beyond-chat-interface-2.png)

이 방식을 채택하면 엔지니어는 컴포넌트의 내부 스타일, 접근성(a11y), 이벤트 핸들러, 비즈니스 로직을 온전히 제어할 수 있고, AI는 "언제, 어떤 데이터를 담아 컴포넌트를 사용자에게 보여줄 것인가"라는 고차원적인 오케스트레이션만을 전담하게 됩니다.

## 직접 해보기: Vercel AI SDK로 컴포넌트 렌더링하기

현재 가장 견고하게 생성형 UI를 구현할 수 있는 엔터프라이즈급 생태계는 Vercel의 AI SDK(`ai`, `@ai-sdk/openai`)와 Next.js App Router의 조합입니다. 주식 포트폴리오를 조회했을 때, 줄글 텍스트 대신 실시간 주가 차트, 주요 재무 지표, 그리고 즉시 매수 주문을 넣을 수 있는 트레이딩 카드를 렌더링하는 실무 코드를 구축해 보겠습니다.

### 1. 타입 정의 및 Zod 파라미터 스키마 구성

컴포넌트의 계약(Contract) 역할을 담당할 스키마를 정의합니다. AI 모델이 어떤 속성을 필수로 채워야 하는지, 각 필드의 제약 조건이 무엇인지를 명확하게 명시합니다.

```typescript
// types/stock.ts
import { z } from 'zod';

export const StockDataSchema = z.object({
  ticker: z.string().toUpperCase().describe('주가 티커 심볼 (예: AAPL, TSLA, 005930.KS)'),
  companyName: z.string().describe('기업의 정식 상호명'),
  currentPrice: z.number().positive().describe('현재 주가'),
  currency: z.enum(['USD', 'KRW']).describe('통화 단위'),
  changeAmount: z.number().describe('전일 종가 대비 변동 금액'),
  changePercent: z.number().describe('전일 종가 대비 변동률 (%)'),
  sparkline: z.array(z.number()).length(7).describe('최근 7일간의 종가 추이 데이터 배열'),
  marketCap: z.string().describe('시가총액 문자열 (예: $3.12T, 450조 원)'),
  peRatio: z.number().nullable().describe('주가수익비율 (PER), 데이터 부재 시 null'),
});

export type StockData = z.infer<typeof StockDataSchema>;
```

### 2. 고성능 클라이언트 UI 컴포넌트 구현

사용자가 조작할 수 있는 리액트 컴포넌트를 설계합니다. 여기에는 실제 버튼 클릭 이벤트와 낙관적 UI 업데이트(Optimistic Updates)가 결합될 수 있습니다.

```tsx
// components/stock-card.tsx
'use client';

import React, { useState } from 'react';
import { StockData } from '@/types/stock';

interface StockCardProps extends StockData {
  onOrderSuccess?: (orderId: string) => void;
}

export function StockCard({
  ticker,
  companyName,
  currentPrice,
  currency,
  changeAmount,
  changePercent,
  sparkline,
  marketCap,
  peRatio,
  onOrderSuccess,
}: StockCardProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [orderCompleted, setOrderCompleted] = useState(false);
  const isBullish = changeAmount >= 0;

  // 인라인 SVG 스파크라인 좌표 계산
  const minPrice = Math.min(...sparkline);
  const maxPrice = Math.max(...sparkline);
  const range = maxPrice - minPrice || 1;
  const width = 120;
  const height = 36;
  const points = sparkline
    .map((val, idx) => {
      const x = (idx / (sparkline.length - 1)) * width;
      const y = height - ((val - minPrice) / range) * (height - 6) - 3;
      return `${x},${y}`;
    })
    .join(' ');

  const handleQuickBuy = async () => {
    setIsSubmitting(true);
    try {
      // 실제 프로덕션 환경의 주문 API 호출 시뮬레이션
      const response = await fetch('/api/orders/quick', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticker, orderType: 'BUY', quantity: 1, price: currentPrice }),
      });
      const data = await response.json();
      setOrderCompleted(true);
      if (onOrderSuccess) onOrderSuccess(data.orderId);
    } catch (error) {
      console.error('주문 처리 중 오류 발생:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm transition hover:shadow-md dark:border-zinc-800 dark:bg-zinc-950 my-3">
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-50">{companyName}</h3>
            <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-xs text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
              {ticker}
            </span>
          </div>
          <p className="mt-1 text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            {currency === 'USD' ? '$' : '₩'}
            {currentPrice.toLocaleString(undefined, { minimumFractionDigits: currency === 'USD' ? 2 : 0 })}
          </p>
        </div>

        {/* 7일 미니 트렌드 차트 */}
        <div className="flex flex-col items-end">
          <svg width={width} height={height} className="overflow-visible">
            <polyline
              fill="none"
              stroke={isBullish ? '#16a34a' : '#dc2626'}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={points}
            />
          </svg>
          <div className={`mt-1 text-xs font-semibold ${isBullish ? 'text-green-600' : 'text-red-600'}`}>
            {isBullish ? '+' : ''}
            {changeAmount.toFixed(2)} ({isBullish ? '+' : ''}
            {changePercent.toFixed(2)}%)
          </div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 border-y border-zinc-100 py-3 text-xs dark:border-zinc-800">
        <div>
          <span className="text-zinc-500">시가총액:</span>{' '}
          <span className="font-medium text-zinc-800 dark:text-zinc-200">{marketCap}</span>
        </div>
        <div>
          <span className="text-zinc-500">PER:</span>{' '}
          <span className="font-medium text-zinc-800 dark:text-zinc-200">{peRatio ? `${peRatio}배` : 'N/A'}</span>
        </div>
      </div>

      <div className="mt-4">
        {orderCompleted ? (
          <div className="flex w-full items-center justify-center rounded-xl bg-zinc-100 py-2.5 text-sm font-medium text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
            ✓ 1주 시장가 주문 접수 완료
          </div>
        ) : (
          <button
            onClick={handleQuickBuy}
            disabled={isSubmitting}
            className="flex w-full items-center justify-center rounded-xl bg-zinc-900 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            {isSubmitting ? '주문 체결 중...' : `${ticker} 간편 매수하기`}
          </button>
        )}
      </div>
    </div>
  );
}
```

### 3. 레이아웃 시프트 방지를 위한 스켈레톤 UI

LLM이 인자를 생성하고 파싱하는 중간 단계에서 렌더링될 스켈레톤 컴포넌트입니다.

```tsx
// components/stock-card-skeleton.tsx
export function StockCardSkeleton() {
  return (
    <div className="w-full max-w-md animate-pulse rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950 my-3">
      <div className="flex justify-between">
        <div className="space-y-2">
          <div className="h-5 w-32 rounded bg-zinc-200 dark:bg-zinc-800" />
          <div className="h-8 w-24 rounded bg-zinc-200 dark:bg-zinc-800" />
        </div>
        <div className="h-9 w-28 rounded bg-zinc-200 dark:bg-zinc-800" />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 border-y border-zinc-100 py-3 dark:border-zinc-800">
        <div className="h-4 w-20 rounded bg-zinc-200 dark:bg-zinc-800" />
        <div className="h-4 w-20 rounded bg-zinc-200 dark:bg-zinc-800" />
      </div>
      <div className="mt-4 h-10 w-full rounded-xl bg-zinc-200 dark:bg-zinc-800" />
    </div>
  );
}
```

### 4. 서버 액션(Server Action) 및 도구 스트리밍 설정

서버 사이드에서 OpenAI `gpt-4o` 모델과 `streamUI` 함수를 연결하여, 조건에 따라 텍스트 또는 UI 컴포넌트를 분기하여 스트리밍하는 핸들러를 구성합니다.

```tsx
// app/actions/chat.tsx
'use server';

import { createAI, streamUI } from 'ai/rsc';
import { openai } from '@ai-sdk/openai';
import { ReactNode } from 'react';
import { StockDataSchema } from '@/types/stock';
import { StockCard } from '@/components/stock-card';
import { StockCardSkeleton } from '@/components/stock-card-skeleton';

export interface ServerMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ClientMessage {
  id: string;
  role: 'user' | 'assistant';
  display: ReactNode;
}

export async function submitUserMessage(userInput: string, history: ServerMessage[]): Promise<ClientMessage> {
  'use server';

  const result = await streamUI({
    model: openai('gpt-4o'),
    system: `당신은 금융 데이터 전문 어시스턴트입니다. 
사용자가 특정 종목의 시세, 주가, 재무 정보를 물어볼 경우 임의의 긴 텍스트로 답하지 말고 반드시 'renderStockCard' 도구를 호출하여 시각화 카드를 제공하세요.
일반적인 금융 지식 문의에는 친절한 마크다운 텍스트로 응답하세요.`,
    messages: [
      ...history.map((msg) => ({ role: msg.role, content: msg.content })),
      { role: 'user', content: userInput },
    ],
    text: ({ content }) => <p className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">{content}</p>,
    tools: {
      renderStockCard: {
        description: '실시간 주가 정보, 가격 변동 추이 차트, 시가총액 정보 카드를 렌더링합니다.',
        parameters: StockDataSchema,
        generate: async function* (props) {
          // 1단계: 모델이 파라미터를 완성하는 동안 즉각 스켈레톤 UI 스트리밍
          yield <StockCardSkeleton />;

          // 2단계: 실제 환경의 경우 증권사 거래소 REST API 호출로 최신 데이터 동기화
          // const liveData = await fetchMarketData(props.ticker);

          // 3단계: 완성된 컴포넌트로 교체
          return <StockCard {...props} />;
        },
      },
    },
  });

  return {
    id: Math.random().toString(36).substring(7),
    role: 'assistant',
    display: result.value,
  };
}
```

### 5. 프론트엔드 대화 세션 컴포넌트

이제 사용자의 채팅 세션 상태와 서버가 내려주는 ReactNode를 연결합니다.

```tsx
// app/page.tsx
'use client';

import React, { useState } from 'react';
import { submitUserMessage, ClientMessage, ServerMessage } from '@/actions/chat';

export default function StockChatInterface() {
  const [input, setInput] = useState('');
  const [conversation, setConversation] = useState<ClientMessage[]>([]);
  const [history, setHistory] = useState<ServerMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userText = input;
    setInput('');
    setIsLoading(true);

    // 낙관적 사용자 메시지 추가
    setConversation((prev) => [
      ...prev,
      {
        id: Math.random().toString(36).substring(7),
        role: 'user',
        display: <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{userText}</p>,
      },
    ]);

    try {
      const response = await submitUserMessage(userText, history);
      setConversation((prev) => [...prev, response]);
      setHistory((prev) => [
        ...prev,
        { role: 'user', content: userText },
        { role: 'assistant', content: `[Rendered UI or Text: ${response.id}]` },
      ]);
    } catch (error) {
      console.error('스트리밍 중 예외 발생:', error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="mx-auto flex h-screen max-w-2xl flex-col p-4">
      <header className="border-b border-zinc-200 pb-3 dark:border-zinc-800">
        <h1 className="text-lg font-bold">Generative UI 증권 트레이딩</h1>
      </header>

      <div className="flex-1 overflow-y-auto py-4 space-y-4">
        {conversation.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`rounded-2xl px-4 py-2.5 ${
                msg.role === 'user'
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'bg-zinc-50 dark:bg-zinc-900 w-full'
              }`}
            >
              {msg.display}
            </div>
          </div>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="예: 애플 주가 정보 보여줘, 테슬라 최근 어때?"
          className="flex-1 rounded-xl border border-zinc-300 px-4 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-900"
        />
        <button
          type="submit"
          disabled={isLoading}
          className="rounded-xl bg-zinc-900 px-5 py-2 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
        >
          전송
        </button>
      </form>
    </main>
  );
}
```

## 생성형 UI를 설계할 때 맞닥뜨리는 실무 함정

생성형 UI는 세련된 사용자 경험을 선사하지만, 운영 단계에서 정적 웹 애플리케이션에서는 볼 수 없었던 독특한 엔지니어링 병목과 엣지 케이스를 마주하게 됩니다.

### 1. 과거 대화의 컴포넌트 상태 붕괴 (State Staleness & Orphaned Actions)
가장 빈번하게 터지는 문제는 오래된 대화 스크롤 내 컴포넌트의 유효성 상실입니다. 사용자가 3일 전 대화창을 열어 당시 AI가 띄워준 `[도쿄행 항공권 결제하기 - 특가 250,000원]` 버튼을 누르면 어떤 일이 일어날까요?
이미 좌석은 매진되었거나 요금이 변동되었을 확률이 높습니다. 만약 컴포넌트 내부가 현재 데이터베이스의 트랜잭션 상태를 검증하지 않는다면 데이터 불일치 및 예외가 발생합니다.

- **해결 패턴: 상태 머신과 영수증(Receipt) 뷰 전환**
  - 컴포넌트 내부 Props에 반드시 세션 유효 시간(`expiresAt`)과 멱등성 키(`idempotencyKey`)를 부여합니다.
  - 사용자가 상호작용을 한 번 완료하거나 만료 시각이 지나면 컴포넌트는 모든 버튼과 입력 필드를 잠그는 `Read-only (Archived)` 상태로 강제 전환되어야 합니다.
  - 버튼이 있던 자리는 "2027-01-02 14:00 주문 완료됨 (주문번호: #ORD-9812)" 형태의 정적 요약 뷰로 교체합니다.

```tsx
// 컴포넌트 내 멱등성 및 만료 처리 로직 예시
if (isExpired || isCompleted) {
  return (
    <div className="rounded-xl bg-zinc-50 p-4 border border-zinc-200 text-zinc-500">
      <span className="font-semibold">만료된 세션:</span> 본 인터페이스의 유효기간이 지났습니다. 최신 정보를 다시 요청해 주세요.
    </div>
  );
}
```

### 2. 컴포넌트 스트리밍 중 레이아웃 흔들림 (CLS: Cumulative Layout Shift)
LLM의 Tool Call 응답은 한 번에 도달하지 않고 JSON 문자열이 청크 단위로 분할 스트리밍됩니다.
만약 컴포넌트의 높이가 지정되지 않은 상태에서 Props가 채워질 때마다 높이가 0px에서 80px, 다시 340px로 급격히 늘어난다면 화면 하단의 대화 목록 전체가 아래로 밀려나며 극심한 시각적 깜빡임과 CLS 현상이 발생합니다.

- **해결 패턴: 고정 슬롯 스켈레톤과 CSS Aspect-Ratio 강제**
  - 모델이 Tool을 호출하기로 결정한 첫 토큰(`tool_calls` 개시)을 감지하자마자 최종 완성될 카드의 최소 높이(`min-h-[380px]`)를 선점하는 스켈레톤 UI를 마운트합니다.
  - `JSON.parse`가 완결되어 Zod 스키마 검증이 패스되기 전까지는 부분적으로 파싱된 불안정한 Props를 직접 UI에 매핑하지 않아야 텍스트가 쪼개져 보이는 문제를 방지할 수 있습니다.

### 3. 무분별한 UI 파편화와 인지 피로 (Design System Drift)
AI에게 지나치게 자유로운 레이아웃 선택권을 주면, 동일한 성격의 리스트 정보를 어떤 때는 슬라이더로, 어떤 때는 아코디언으로, 어떤 때는 모달로 출력하여 사용자에게 규칙 없는 혼란을 줍니다. 인터페이스의 일관성이 무너지면 사용자는 버튼 하나를 누를 때도 인터페이스의 동작을 예측할 수 없게 됩니다.

- **해결 패턴: 5대 핵심 템플릿 제약 규칙**
  - LLM이 호출할 수 있는 UI 컴포넌트의 종류를 엔지니어링팀에서 4~5개 기본 템플릿으로 강력하게 제한해야 합니다.
    1. **ChoiceCard**: 단일/다중 항목 선택
    2. **ParameterSlider / FilterForm**: 수치 조정 및 조건식 설정
    3. **DataTable**: 3열 이상의 정량적 지표 비교
    4. **ConfirmationDialog**: 결제, 삭제, 예약 등 최종 액션 승인
    5. **MetricChart**: 시계열 추이 및 분할 비율 시각화
  - 프롬프트 엔지니어링 수준에서 "수치 비교는 반드시 `DataTable`을 호출하고, 2개 이하의 옵션 분기는 `ChoiceCard`를 사용하라"는 명시적 라우팅 가이드라인을 강제합니다.

### 4. 프롬프트 인젝션을 통한 Props 오염 (Indirect Prompt Injection)
외부 데이터(웹 크롤링 결과, 제3자 API 데이터)가 LLM을 거쳐 컴포넌트 Props로 들어갈 때, 해커가 악의적인 문자열을 삽입하여 피싱 버튼을 띄우거나 브라우저를 악성 사이트로 리다이렉트시킬 수 있습니다.
예를 들어 `companyName` 속성에 `<script>` 태그를 넣거나, `buttonUrl` 속성에 `javascript:stealCookie()` 같은 스키마를 주입하는 시도입니다.

- **해결 패턴: 엄격한 Zod 정규식 검증과 프로토콜 화이트리스트**
  - URL Props의 경우 `z.string().url().refine(val => val.startsWith('https://trustedsite.com'))` 형태로 신뢰할 수 있는 도메인만 통과하도록 검증합니다.
  - 컴포넌트 내부에서 외부 텍스트를 렌더링할 때는 절대 HTML 직접 주입을 사용하지 않고 리액트의 기본 이스케이프 메커니즘에 의존합니다.

### 5. 모바일 접근성(A11y)과 가상 키보드 뷰포트 충돌
모바일 브라우저에서 대화창 하단의 텍스트 인풋에 포커스가 맞춰져 가상 키보드가 올라오면(`visualViewport` 축소), 동적으로 삽입된 생성형 UI 카드가 키보드 뒤로 숨겨지거나 스크롤이 강제로 튀는 현상이 발생합니다.

- **해결 패턴: Viewport Resize 감지 및 ARIA Live Region 적용**
  - 동적 UI가 렌더링되는 컨테이너에 `aria-live="polite"` 속성을 부여하여 시각장애인 스크린 리더 사용자가 화면에 새로운 조작 도구가 나타났음을 인지할 수 있도록 보증합니다.
  - 컴포넌트 마운트 완료 시 `element.scrollIntoView({ behavior: 'smooth', block: 'nearest' })`를 호출하여 가상 키보드 가림 현상을 방지합니다.

## 생성형 UI와 정적 UI의 적절한 조합

소프트웨어의 모든 화면을 생성형 UI로 대체하는 것은 엔지니어링 관점에서 안티 패턴입니다. 고정된 정적 UI(Traditional Static GUI), 순수 텍스트 챗봇(Text Chatbot), 그리고 생성형 UI(Generative UI)는 각자의 최적화 영역이 다릅니다.

### 인터페이스 패러다임 비교 분석

| 평가 기준 | 전통적인 고정 UI (GUI) | 텍스트 챗봇 (Conversational) | 생성형 UI (GenUI) |
| :--- | :--- | :--- | :--- |
| **화면 레이아웃 결정 주체** | 프론트엔드 라우터 및 고정 페이지 | 단일 대화 스레드 레이아웃 | 대화 맥락에 기반한 LLM 오케스트레이션 |
| **상호작용 인터페이스** | 마우스 클릭, 탭, 정형 폼 필드 | 키보드 텍스트 타이핑 | **임베디드 컴포넌트 조작 + 자연어 결합** |
| **정보 전달 대역폭** | 높음 (밀도 높은 대시보드) | 낮음 (선형적 텍스트 스트림) | **매우 높음 (필요한 순간 필요한 도구만 압축 노출)** |
| **초기 렌더링 지연시간(TTFB)** | 즉각적 (< 100ms) | 빠름 (토큰 스트리밍 ~500ms) | 중간 (Tool 판단 및 JSON 파싱 ~1,200ms) |
| **입력 유연성 (자유도)** | 극히 낮음 (정해진 입력만 허용) | 무제한 (자연어 질의) | **높음 (자연어 질의 + 구조화된 폼 조작)** |
| **구현 및 유지보수 복잡도** | 표준적 (컴포넌트 단위 테스트 용이) | 낮음 (문자열 입출력 처리 위주) | **높음 (상태 머신, 스키마 검증, 멱등성 보장 필요)** |
| **토큰 소모량 및 비용** | 토큰 소모 없음 (API 호출 비용) | 출력 텍스트 토큰에 비례 | **Tool Schema 및 JSON 출력 토큰 소모 (중간~높음)** |

### 아키텍처적 선택 기준

1. **전통적 고정 UI를 써야 하는 영역**:
   - 글로벌 GNB(Global Navigation Bar), 사이드바, 로그인/회원가입, 고정 어드민 테이블.
   - 사용자가 매일 반복적으로 동일한 규칙에 따라 데이터를 입력하는 ERP 시스템.
   - 밀리초(ms) 단위의 즉각적인 응답성과 100% 예측 가능한 레이아웃이 보장되어야 하는 영역.

2. **순수 텍스트 챗봇을 써야 하는 영역**:
   - 사내 규정 문서, 논문 요약, FAQ 검색 등 최종 결과물 자체가 '읽기 위한 글'인 질의응답 시스템.
   - 상호작용의 추가 단계 없이 단발성 정보 확인으로 끝나는 단순 컨설팅.

3. **생성형 UI가 압도적인 가치를 내는 영역**:
   - **다차원 탐색 및 필터링**: "100만 원 이하의 게이밍 노트북 중 소음이 적은 모델을 골라줘" -> 스펙 비교 카드 및 가격 슬라이더 렌더링.
   - **단계별 승인이 필요한 액션**: 서버 인프라 배포 설정, 금융 상품 가입, 결제 및 예약 확정 등 눈으로 파라미터를 최종 검증해야 하는 워크플로.
   - **데이터 시각화 드릴다운**: 복잡한 비즈니스 지표를 질문하면서 차트의 형태(파이, 바, 라인)를 실시간으로 변경해야 하는 BI(Business Intelligence) 툴.

따라서 가장 성공적인 AI 서비스 아키텍처는 화면 외곽 프레임과 핵심 내비게이션을 정적 UI로 단단하게 고정하고, 사용자의 복합적인 문제 해결이 일어나는 메인 캔버스에 생성형 UI를 유연하게 배치하는 **하이브리드 셸(Hybrid Shell) 모델**입니다.

## 정리
1. **정의**: 생성형 UI는 AI 모델이 임의의 자바스크립트 코드를 실행하는 보안 취약점 방식이 아니라, 사전에 검증된 안전한 디자인 시스템 컴포넌트에 JSON Props를 주입하여 동적으로 마운트하는 안전한 도구 호출(Tool Calling) 아키텍처입니다.
2. **핵심 가치**: 마크다운 줄글 읽기를 강요하는 전통적 챗봇의 인지 피로와 키스트로크 낭비를 종식시키고, 필요한 순간 필요한 버튼과 입력 폼을 대화 맥락 안에 직접 제공하여 KLM 기준 조작 시간을 비약적으로 단축합니다.
3. **실무 운영 요건**: 성공적인 프로덕션 도입을 위해서는 과거 대화 컴포넌트의 상태를 비활성화하는 읽기 전용 영수증(Receipt) 전환, 스트리밍 중 레이아웃 흔들림(CLS)을 막는 스켈레톤 UI, 그리고 컴포넌트 종류를 4~5가지로 표준화하는 디자인 시스템 통제가 필수적입니다.

## 참고 자료
- [Vercel AI SDK Generative UI 가이드](https://sdk.vercel.ai/docs/ai-sdk-rsc/streaming-react-components)
- [React 공식 문서 (Server Components)](https://react.dev/reference/rsc/server-components)
- [OpenAI Function Calling 공식 문서](https://platform.openai.com/docs/guides/function-calling)
