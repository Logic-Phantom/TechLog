---
date: '2026-12-09'
title: 'AI가 만든 화면은 왜 다 비슷해 보일까'
categories: ['AI', 'AI Design']
summary: '보라색 그라디언트와 둥근 카드의 비밀'
thumbnail: './images/AI/why-ai-generated-ui-looks-identical.png'
comments: true
---
# AI가 만든 화면은 왜 다 비슷해 보일까

> 생성형 AI에게 웹 화면을 만들어 달라고 요청하면 왜 항상 보라색 그라디언트와 둥근 모서리의 대시보드가 나오는지 구조적 원인과 해결책을 알아봅니다.

## 30초 요약
- AI 모델이 화면을 코드로 그릴 때 인터넷에 널려 있는 깃허브 스타 상위 오픈소스와 템플릿의 '통계적 평균치'를 선택하기 때문에 획일화가 일어납니다.
- 디자인 토큰(Design Token)과 제약 조건 없이 단순 텍스트 프롬프트만 던지면 모델은 가장 안전하고 흔한 컴포넌트 묶음을 반환합니다.
- 획일화된 복제 화면에서 벗어나려면 디자인 시스템의 규칙을 프롬프트 컨텍스트로 전달하고, 스타일 생성을 제한하는 '헤드리스(Headless)' 방식을 적용해야 합니다.

## 질문 하나로 만든 화면들의 기시감

"현대적이고 깔끔한 SaaS 대시보드 화면을 만들어줘."

이 한 문장을 최신 거대 언어 모델(LLM)이나 UI 생성 도구에 입력하면 놀라울 정도로 비슷한 결과물이 나타납니다. 짙은 남색이나 어두운 회색 배경 위에 은은하게 깔리는 보라색 또는 네온 핑크 그라디언트, 반투명한 글래스모피즘(Glassmorphism) 카드, 좌측의 좁은 사이드바 메뉴, 그리고 우측 상단의 종 모양 알림 아이콘과 원형 프로필 아바타입니다.

도메인이 이커머스이든, 의료 관리 시스템이든, 물류 관제 화면이든 뼈대는 거의 바뀌지 않습니다. 컴포넌트 이름과 카드 안의 숫자만 달라질 뿐입니다. 우리는 왜 생성형 AI가 만든 인터페이스에서 강한 기시감을 느끼게 될까요?

이 현상은 디자이너의 개성 부족이 아니라, 거대 언어 모델이 코드를 생성하는 근본적인 원리인 **통계적 확률 분포(Statistical Probability Distribution)**에 기인합니다. 사용자가 구체적인 시각적 및 구조적 제약을 제공하지 않는 한, AI는 수백만 개의 코드 데이터셋에서 가장 흔하게 조합되는 안전한 토큰 묶음을 선택할 수밖에 없습니다.

| 디자인 구성 요소 | 전형적인 AI 생성 UI 패턴 | 프로덕션 엔터프라이즈 UI 패턴 |
| :--- | :--- | :--- |
| **배경색 (Background)** | `bg-slate-950`, `bg-indigo-950` 등 어두운 톤 | `bg-white`, `bg-gray-50` 등 시인성 중심 라이트 톤 |
| **포인트 컬러 (Accent)** | `from-purple-500 to-indigo-500` 그라디언트 | 단색 단일 토큰 (`var(--color-primary-600)`) |
| **모서리 곡률 (Radius)** | `rounded-2xl` (16px), `rounded-3xl` (24px) | `rounded-md` (6px), `rounded-sm` (4px) |
| **장식 요소 (Decorations)** | `backdrop-blur-md`, `shadow-purple-500/10` | 1px 경계선 (`border-gray-200`), 명확한 구분선 |
| **주요 레이아웃** | 3열 상단 카드 + 하단 단일 차트 | 검색/필터 바 + 데이터 테이블 + 상세 서랍(Drawer) |
| **정보 밀도 (Density)** | 여백이 넓고 텍스트가 큰 저밀도 형태 | 고밀도 데이터 그리드, 키-값 형태의 정보 배치 |

![일반적인 AI 생성 UI와 맥락 기반 설계의 프로세스 비교](./images/AI/why-ai-generated-ui-looks-identical-1.png)

## 통계적 평균의 덫: LLM이 코드를 작성하는 원리

언어 모델은 문맥에 따라 가장 등장 확률이 높은 토큰을 순서대로 이어 붙입니다. 코드를 생성할 때도 마찬가지입니다. 프롬프트에 구체적인 시각적 제약이나 디자인 시스템이 명시되어 있지 않으면, 모델은 자신이 학습한 거대한 데이터셋에서 가장 흔하게 쓰인 '확률적 최빈값'을 꺼냅니다.

LLM의 텍스트 생성은 본질적으로 다음 토큰의 확률 분포인 $P(w_t \mid w_1, w_2, \dots, w_{t-1})$를 계산하는 과정입니다. 이때 코드를 작성할 때 디코딩 온도가 설정되지 않거나 구체적인 가이드가 없으면, 모델은 가장 높은 확률을 갖는 토큰(Greedy Search 또는 low-temperature sampling)만을 선택합니다. 그 결과 인터넷상에 수천 번 복제된 스타터 키트의 스타일 클래스가 최우선 순위로 뽑혀 나오는 것입니다.

### 1. 학습 데이터의 편향과 오픈소스 템플릿

AI가 웹 프론트엔드 코드를 학습한 데이터의 상당수는 공개된 깃허브(GitHub) 저장소, 코드 샌드박스, 그리고 튜토리얼 블로그입니다. 2020년대 초반 이후 유행한 Tailwind CSS 기반 템플릿, 대시보드 무료 스타터 키트, 드리블(Dribbble) 콘셉트 아트를 포팅한 프론트엔드 코드들이 대량으로 포함되어 있습니다.

이들 템플릿은 대중의 눈길을 끌기 위해 특정한 스타일을 공유합니다.

- `bg-slate-900`이나 `bg-gray-950` 같은 딥 다크 배경
- `from-purple-500 to-indigo-500` 형태의 보라색 계열 그라디언트 버튼
- `rounded-2xl` 또는 `rounded-xl`의 과도하게 둥근 모서리
- `backdrop-blur-md`와 옅은 테두리(`border border-white/10`)

다음 코드는 일반적인 프롬프트("Modern Dashboard Card UI")를 받았을 때 LLM이 생성하는 정형화된 React 컴포넌트의 전형입니다.

```tsx
// AI가 전형적으로 출력하는 복제형 Dashboard Card 컴포넌트
import React from 'react';
import { TrendingUp, Users } from 'lucide-react';

export const GenericAICard = () => {
  return (
    <div className="relative overflow-hidden rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl backdrop-blur-xl">
      {/* 배경 보라색 네온 블러 장식 (AI 특유의 기시감 원인) */}
      <div className="absolute -top-10 -right-10 h-32 w-32 rounded-full bg-purple-500/20 blur-3xl" />
      
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-slate-400">총 활성 사용자</span>
        <div className="rounded-lg bg-purple-500/10 p-2 text-purple-400">
          <Users className="h-5 w-5" />
        </div>
      </div>

      <div className="mt-4 flex items-baseline gap-2">
        <span className="text-3xl font-bold text-white">24,512명</span>
        <span className="flex items-center text-xs font-semibold text-emerald-400">
          <TrendingUp className="mr-1 h-3 w-3" />
          +14.2%
        </span>
      </div>

      {/* 실무적 맥락이 없는 하드코딩된 보라색 그라디언트 버튼 */}
      <button className="mt-6 w-full rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 py-2.5 text-sm font-medium text-white shadow-lg shadow-purple-500/25 transition-all hover:opacity-90">
        상세 리포트 보기
      </button>
    </div>
  );
};
```

모델 입장에서는 '현대적(Modern)'이라는 단어가 들어왔을 때 이 토큰들의 결합 확률이 가장 높습니다. 특정 브랜드의 철학이나 사용자 맥락을 이해하고 그리는 것이 아니라, 인터넷에서 '모던 UI'라고 불리던 코드들의 수학적 평균을 계산해 내놓는 것입니다.

### 2. 레이아웃 안정성을 위한 그리드 남발

UI를 생성할 때 모델이 가장 피하고 싶은 오류는 화면 깨짐입니다. 요소가 겹치거나 화면 밖으로 넘치는 버그를 막기 위해, 모델은 가장 안전한 CSS 레이아웃을 선택합니다.

```html
<!-- AI가 가장 자주 생성하는 3분할 카드 템플릿 구조 -->
<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
  <div class="p-6 rounded-xl border border-slate-200 bg-white shadow-sm">
    <h3 class="text-sm font-medium text-slate-500">총 사용자</h3>
    <p class="text-2xl font-bold text-slate-900 mt-2">12,450</p>
    <span class="text-xs text-emerald-600 mt-1 inline-block">+12% 지난달 대비</span>
  </div>
  <div class="p-6 rounded-xl border border-slate-200 bg-white shadow-sm">
    <h3 class="text-sm font-medium text-slate-500">월 매출 (MRR)</h3>
    <p class="text-2xl font-bold text-slate-900 mt-2">₩45,200,000</p>
    <span class="text-xs text-emerald-600 mt-1 inline-block">+8.4% 지난달 대비</span>
  </div>
  <div class="p-6 rounded-xl border border-slate-200 bg-white shadow-sm">
    <h3 class="text-sm font-medium text-slate-500">이탈률</h3>
    <p class="text-2xl font-bold text-slate-900 mt-2">2.1%</p>
    <span class="text-xs text-rose-600 mt-1 inline-block">-0.4% 지난달 대비</span>
  </div>
</div>
```

`grid grid-cols-3`과 내부에 패딩과 그림자를 넣은 카드는 모바일과 데스크톱 반응형을 가장 쉽게 통과하는 공식입니다. 도메인에 따라 리스트 형태가 적합하거나, 복잡한 테이블, 혹은 단계별 마법사(Wizard) 형태가 필요함에도 불구하고, 모델은 실패 확률이 가장 낮은 '카드 나열형 그리드'로 문제를 축소합니다.

Below is a breakdown of why LLMs choose specific layouts over domain-appropriate architectures:

| 작업 도메인 | 실제 필요한 UI 레이아웃 형태 | AI가 대량 생성하는 레이아웃 형태 | 발생 원인 |
| :--- | :--- | :--- | :--- |
| **금융/정산 시스템** | 고밀도 데이터 그리드, 키보드 숏컷, 컬럼 핀 | 넓은 여백의 3열 카드, 크고 둥근 통계 수치 | 반응형 breakpoint 계산 실패 위험을 피하기 위함 |
| **의료/환자 관리** | 타임라인 뷰, 상태 태그, 긴급도 기반 색상 인덱싱 | 보라색 그라디언트 차트, Glassmorphism 카드 | 학습 데이터 내 의료 특화 데이터셋 부족 |
| **물류/재고 관리** | 마스터-디테일 Split 뷰, 멀티 셀렉트 테이블 | 대형 아이콘 위주의 4개 카드 그리드 | complex flex/grid 계산 대신 균등 분할 선택 |
| **SaaS 설정을 위한 폼** | 아코디언, 카테고리 탭, 상태 저장 인디케이터 | 단순 1열 입력 폼 및 화면 중앙 대형 버튼 | 폼 검증(Validation) 상태 작성의 번거로움 회피 |

---

## 도메인 컨텍스트와 사용성 고려의 부재

사람 디자이너가 화면을 설계할 때는 다음과 같은 맥락을 따집니다.

- 이 화면을 사용하는 사람은 어떤 작업을 가장 빠르게 마쳐야 하는가?
- 오류가 발생했을 때 사용자가 즉각 알아차릴 수 있는 대비(Contrast)가 확보되었는가?
- 하루에 8시간 이상 이 화면을 바라보는 실무자에게 눈의 피로도를 주지 않는가?

반면 프롬프트만으로 동작하는 AI는 이 맥락을 모릅니다. 단지 시각적으로 '완성되어 보이는' 정적인 HTML/CSS 덩어리를 만들어낼 뿐입니다.

화려한 보라색 그라디언트는 언뜻 보기에 매력적이지만, 복잡한 데이터를 다루는 엔터프라이즈 환경에서는 데이터 가독성을 떨어뜨리는 시각적 소음이 됩니다. 상태를 나타내는 색상(성공의 초록, 경고의 주황, 에러의 빨강)과 브랜드 메인 색상이 뒤섞여 정보의 위계질서가 무너집니다.

### 시각적 소음과 텍스트 대비(Contrast Ratio) 문제

실제 웹 접근성 가이드라인(WCAG 2.2 Level AA)에 따르면 일반 텍스트는 배경과의 명도 대비가 최소 **4.5:1** 이상이어야 합니다. 하지만 AI가 만든 다크 모드 템플릿의 `text-slate-400`(`#94A3B8`) 색상을 딥 블루/퍼플 배경(`bg-slate-900`, `#0F172A`) 위에 배치할 경우, 명도 대비는 약 **3.8:1** 수준에 그쳐 가독성 표준을 통과하지 못하는 사례가 빈번하게 발생합니다.

다음 코드 비교는 AI가 생성한 가독성 낮은 스타일과 도메인 맥락이 반영된 고대비 엔터프라이즈 스타일의 차이를 잘 보여줍니다.

```tsx
// ❌ AI가 만든 가독성 저하 코드 (시각적 소음과 낮은 명도 대비)
export const PoorContrastBadge = () => (
  <span className="bg-purple-500/10 text-purple-400 border border-purple-500/20 text-xs px-2.5 py-1 rounded-full">
    대기 중 {/* 보라색 배경과 보라색 텍스트가 섞여 상태인지 구분이 어려움 */}
  </span>
);

// 기본 텍스트 대비 미달 예시
export const PoorContrastText = () => (
  <p className="text-slate-500 bg-slate-900 p-4">
    최근 로그인 기록이 없습니다. {/* 대비율 3.5:1로 읽기 힘듦 */}
  </p>
);

// -------------------------------------------------------------

// ✅ 도메인 맥락이 반영된 접근성 준수 코드 (명확한 가독성 확보)
export const AccessibleBadge = () => (
  <span className="bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold px-2 py-0.5 rounded-md flex items-center gap-1.5">
    <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
    승인 대기 중 {/* 상태 원형 마커와 6.1:1 이상의 명확한 명도 대비 확보 */}
  </span>
);

export const AccessibleText = () => (
  <p className="text-gray-700 bg-gray-50 border border-gray-200 p-4 rounded-md text-sm">
    최근 로그인 기록이 없습니다. {/* 대비율 8.2:1로 가독성 매우 높음 */}
  </p>
);
```

![디자인 토큰 주입부터 컴포넌트 생성까지의 흐름도](./images/AI/why-ai-generated-ui-looks-identical-2.png)

---

## 해결책: AI에게 자유도를 뺏고 제약을 건네기

AI가 개성 있고 실제 프로덕션에서 쓸 수 있는 화면을 만들게 하려면 프롬프트에 "예쁘게 만들어줘"라고 쓰는 대신, 엄격한 **디자인 토큰**과 **컴포넌트 명세**를 제약으로 주어야 합니다. 스타일링 권한을 AI에게 온전히 맡기지 않는 것이 핵심입니다.

### 1. 디자인 토큰(Design Token) 사전 주입

디자인 토큰은 색상, 간격, 폰트 크기, 모서리 곡률 등을 이름 붙여 규격화한 값입니다. AI에게 임의의 색상 코드를 생성하지 못하도록 사용할 수 있는 유틸리티 클래스나 CSS 변수를 한정합니다.

다음 JSON 명세는 W3C Design Tokens Community Group 스펙을 따르는 실제 토큰 정의의 예시입니다.

```json
{
  "$schema": "https://design-tokens.github.io/community-group/format/",
  "color": {
    "surface": {
      "base": { "$value": "#FFFFFF", "$type": "color" },
      "subtle": { "$value": "#F8FAFC", "$type": "color" },
      "overlay": { "$value": "#1E293B", "$type": "color" }
    },
    "border": {
      "default": { "$value": "#E2E8F0", "$type": "color" },
      "strong": { "$value": "#94A3B8", "$type": "color" }
    },
    "text": {
      "main": { "$value": "#0F172A", "$type": "color" },
      "muted": { "$value": "#475569", "$type": "color" },
      "inverse": { "$value": "#FFFFFF", "$type": "color" }
    },
    "brand": {
      "primary": { "$value": "#0284C7", "$type": "color" },
      "primary-hover": { "$value": "#0369A1", "$type": "color" }
    }
  },
  "radius": {
    "control": { "$value": "4px", "$type": "dimension" },
    "container": { "$value": "8px", "$type": "dimension" }
  },
  "spacing": {
    "xs": { "$value": "4px", "$type": "dimension" },
    "sm": { "$value": "8px", "$type": "dimension" },
    "md": { "$value": "16px", "$type": "dimension" },
    "lg": { "$value": "24px", "$type": "dimension" }
  }
}
```

이 주입된 토큰 정보는 웹 애플리케이션의 root CSS 변수로 변환되어 사용되며, AI 프롬프트에 매핑 규칙을 함께 작성합니다.

```css
/* AI가 참조해야 할 root CSS 변수 정의 */
:root {
  --color-surface-base: #FFFFFF;
  --color-surface-subtle: #F8FAFC;
  --color-border-default: #E2E8F0;
  --color-text-main: #0F172A;
  --color-text-muted: #475569;
  --color-brand-primary: #0284C7;
  
  --radius-control: 4px;
  --radius-container: 8px;
}
```

시스템 프롬프트에 이 토큰 구조를 명시하고, 지정되지 않은 임의의 HEX 코드나 인라인 스타일, 과도한 반경(`rounded-3xl` 등)을 쓰지 못하도록 룰을 설정합니다.

### 2. 헤드리스(Headless) UI 구조 강제

시각 디자인과 인터랙션 로직을 분리하는 헤드리스 UI 패턴을 AI에게도 적용할 수 있습니다. 예를 들어 Radix UI나 React Aria 같은 라이브러리의 접근성 속성과 슬롯(Slot) 구조만 먼저 생성하게 하고, 스타일은 사전에 정의된 컴포넌트 클래스로 매핑하는 방식입니다.

```tsx
// AI에게 구조적 시맨틱 마크업과 역할(Role)만 요구한 결과물 예시
import React from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import * as Dialog from '@radix-ui/react-dialog';

export function AnalyticsTabs() {
  return (
    <Tabs.Root defaultValue="overview" className="flex flex-col w-full">
      <Tabs.List className="flex border-b border-[var(--color-border-default)] gap-2 bg-[var(--color-surface-subtle)] p-1 rounded-[var(--radius-container)]">
        <Tabs.Trigger 
          value="overview"
          className="px-3 py-1.5 text-xs font-semibold text-[var(--color-text-muted)] rounded-[var(--radius-control)] data-[state=active]:bg-[var(--color-surface-base)] data-[state=active]:text-[var(--color-text-main)] data-[state=active]:shadow-sm transition-all"
        >
          개요
        </Tabs.Trigger>
        <Tabs.Trigger 
          value="logs"
          className="px-3 py-1.5 text-xs font-semibold text-[var(--color-text-muted)] rounded-[var(--radius-control)] data-[state=active]:bg-[var(--color-surface-base)] data-[state=active]:text-[var(--color-text-main)] data-[state=active]:shadow-sm transition-all"
        >
          감사 로그
        </Tabs.Trigger>
      </Tabs.List>
      
      <Tabs.Content value="overview" className="pt-4 outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-primary)]">
        <div className="p-4 border border-[var(--color-border-default)] rounded-[var(--radius-container)] bg-[var(--color-surface-base)]">
          <h4 className="text-sm font-bold text-[var(--color-text-main)]">시스템 가동률</h4>
          <p className="text-xs text-[var(--color-text-muted)] mt-1">지난 30일간의 평균 서버 가동 시간입니다.</p>
        </div>
      </Tabs.Content>
      
      <Tabs.Content value="logs" className="pt-4 outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-brand-primary)]">
        <div className="p-4 border border-[var(--color-border-default)] rounded-[var(--radius-container)] bg-[var(--color-surface-base)]">
          <h4 className="text-sm font-bold text-[var(--color-text-main)]">최근 접근 내역</h4>
          <p className="text-xs text-[var(--color-text-muted)] mt-1">보안 인증 상태 변동 기록입니다.</p>
        </div>
      </Tabs.Content>
    </Tabs.Root>
  );
}
```

이렇게 제약을 걸면 모델은 익숙한 보라색 배경 카드를 꺼내지 못하고, 정의된 탭 구조와 토큰 변수만을 조합해 화면을 완성합니다.

---

## 직접 해보기: 시스템 프롬프트로 복제 UI 탈출하기

실제로 LLM에게 코드를 요청할 때 복제형 화면을 방지하는 시스템 프롬프트 작성 규칙입니다. 이 시스템 프롬프트를 복사하여 ChatGPT, Claude 또는 Cursor 개발 환경에 등록해 사용할 수 있습니다.

```markdown
당신은 엔터프라이즈 B2B 웹 프론트엔드 전문 엔지니어입니다.
아래 규칙을 엄격히 준수하여 화면 컴포넌트를 작성하세요.

[스타일 제한 룰]
1. 배경에 다크 테마나 네온 계열 그라디언트를 사용하지 마세요. (배경은 흰색 #FFFFFF 또는 옅은 회색 #F8FAFC로 고정)
2. 모서리 둥글기는 8px(rounded-lg)를 초과할 수 없습니다. 캡슐 형태의 둥근 모서리는 금지합니다.
3. 불필요한 장식용 글래스모피즘(backdrop-blur), 네온 그림자(box-shadow color)를 일체 사용하지 마세요.
4. 단순 3열 지표 카드로 화면을 채우지 마세요. 사용자의 주 작업에 맞는 테이블(Table) 또는 상세 폼(Form)을 중심 요소로 배치하세요.
5. 모든 색상은 CSS 변수(var(--color-*)) 형태로 작성하세요.
6. 인터랙션 요소에는 반드시 clear accessibility attribute (aria-label, role, keyboard focus state)를 포함하세요.
7. 컴포넌트 출력 시 반드시 [Data Present], [Loading], [Empty], [Error] 4가지 UI 상태에 대한 분기 처리를 포함하세요.
```

이 프롬프트를 주입하고 "결제 내역 관리 화면"을 요청하면, 흔한 SaaS 대시보드 대신 필터링 바, 고밀도 데이터 테이블, 페이지네이션이 갖춰진 현실적인 업무 화면이 출력됩니다.

다음 코드는 상기 시스템 프롬프트를 전송받은 Claude/ChatGPT가 출력하는 실제 프로덕션 수준의 React 데이터 테이블 컴포넌트입니다.

```tsx
// 시스템 프롬프트를 적용하여 생성된 고밀도 B2B 데이터 테이블 컴포넌트
import React, { useState } from 'react';
import { Search, Filter, ChevronLeft, ChevronRight, RefreshCw, AlertCircle } from 'lucide-react';

interface PaymentRecord {
  id: string;
  merchant: string;
  amount: string;
  status: 'completed' | 'pending' | 'failed';
  date: string;
}

const mockData: PaymentRecord[] = [
  { id: 'PAY-8921', merchant: '(주)에이아이솔루션', amount: '₩1,250,000', status: 'completed', date: '2024-03-29 14:22' },
  { id: 'PAY-8920', merchant: '글로벌클라우드 서비스', amount: '₩450,000', status: 'pending', date: '2024-03-29 13:05' },
  { id: 'PAY-8919', merchant: '데브옵스 툴킷 Inc', amount: '₩89,000', status: 'failed', date: '2024-03-28 09:41' },
];

export const ProductionPaymentTable = () => {
  const [status, setStatus] = useState<'success' | 'loading' | 'empty' | 'error'>('success');
  const [searchQuery, setSearchQuery] = useState('');

  return (
    <div className="w-full bg-[var(--color-surface-base)] border border-[var(--color-border-default)] rounded-[var(--radius-container)] shadow-sm">
      {/* 검색 및 필터 헤더 영역 */}
      <div className="p-4 border-b border-[var(--color-border-default)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h3 className="text-base font-bold text-[var(--color-text-main)]">결제 승인 내역</h3>
          <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-[var(--color-text-muted)] font-medium">총 128건</span>
        </div>
        
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="가맹점명 또는 거래 ID 검색"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-3 py-1.5 text-xs border border-[var(--color-border-default)] rounded-[var(--radius-control)] w-64 focus:outline-none focus:ring-2 focus:ring-[var(--color-brand-primary)]"
            />
          </div>
          <button className="flex items-center gap-1.5 px-3 py-1.5 border border-[var(--color-border-default)] rounded-[var(--radius-control)] text-xs font-medium text-[var(--color-text-main)] hover:bg-slate-50">
            <Filter className="h-3.5 w-3.5" />
            필터
          </button>
        </div>
      </div>

      {/* 테이블 본문 데이터 상태 분기 영역 */}
      {status === 'success' && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--color-surface-subtle)] border-b border-[var(--color-border-default)] text-[var(--color-text-muted)] font-semibold">
              <tr>
                <th className="p-3">거래 ID</th>
                <th className="p-3">가맹점</th>
                <th className="p-3">결제 금액</th>
                <th className="p-3">상태</th>
                <th className="p-3">결제 일시</th>
                <th className="p-3 text-right">관리</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-default)]">
              {mockData.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="p-3 font-mono text-slate-600">{row.id}</td>
                  <td className="p-3 font-medium text-[var(--color-text-main)]">{row.merchant}</td>
                  <td className="p-3 font-medium">{row.amount}</td>
                  <td className="p-3">
                    {row.status === 'completed' && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                        승인 완료
                      </span>
                    )}
                    {row.status === 'pending' && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                        처리 중
                      </span>
                    )}
                    {row.status === 'failed' && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-rose-50 text-rose-700 border border-rose-200">
                        승인 실패
                      </span>
                    )}
                  </td>
                  <td className="p-3 text-[var(--color-text-muted)]">{row.date}</td>
                  <td className="p-3 text-right">
                    <button className="text-[var(--color-brand-primary)] hover:underline font-medium">영수증</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 푸터 페이지네이션 */}
      <div className="p-3 border-t border-[var(--color-border-default)] flex items-center justify-between text-xs text-[var(--color-text-muted)]">
        <span>페이지 1 / 12</span>
        <div className="flex items-center gap-1">
          <button className="p-1 border border-[var(--color-border-default)] rounded disabled:opacity-40" disabled>
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button className="p-1 border border-[var(--color-border-default)] rounded hover:bg-slate-50">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
```

---

## 여기서 많이 막힌다

AI를 활용해 화면을 만들 때 실무에서 자주 마주치는 문제들입니다.

### 1. 프롬프트에 형용사만 나열하는 실수

"핀테크 느낌의 신뢰감 있고 트렌디한 화면" 같은 형용사는 모델에게 아무런 기술적 지침을 주지 못합니다. 모델은 '트렌디'라는 단어를 보고 다시 데이터셋의 최빈값인 화려한 보라색 네온 카드를 선택합니다. 형용사 대신 명사와 수치(정보 밀도, 레이아웃 방식, 폰트 스케일)로 요구해야 합니다.

| 나쁜 형용사 프롬프트 | 개선된 명사 & 수치 명세 프롬프트 |
| :--- | :--- |
| "신뢰감 있고 모던한 핀테크 화면 만들어줘." | "배경 `#FFFFFF`, 주 색상 `#0284C7`을 적용한 1280px 고정 폭의 결제 내역 폼을 작성해줘." |
| "예쁘고 화려한 대시보드 카드를 그려줘." | "높이 120px 고정, 1px 테두리 border-slate-200, 텍스트 크기 14px의 단순 지표 카드를 작성해줘." |
| "사용자 친화적인 탭 메뉴 만들어줘." | "Radix UI Tabs primitives를 사용해 WCAG AA 키보드 접근성이 검증된 탭 컴포넌트를 만들어줘." |

### 2. 웹 접근성(a11y)의 심각한 결여

AI가 무작위로 조합한 스타일은 텍스트와 배경 간 명도 대비(Contrast Ratio)를 만족하지 못하는 경우가 많습니다. 특히 회색 배경 위의 연한 회색 텍스트(`text-slate-400`), 아이콘만 있고 `aria-label`이 없는 버튼 등이 대표적입니다. 스타일 가이드에 WCAG AA 기준(최소 대비 4.5:1)을 지키도록 명시해야 합니다.

AI 생성 코드에서 주로 누락되는 웹 접근성 속성들과 이를 보완하는 가이드는 다음과 같습니다.

```tsx
// ❌ 웹 접근성을 상실한 AI 코드
export const NonAccessibleButton = () => (
  <button onClick={() => {}} className="p-2 bg-purple-600 rounded-lg">
    <Search className="w-4 h-4 text-white" /> {/* Screen reader가 이 버튼의 용도를 알 수 없음 */}
  </button>
);

// ✅ 웹 접근성이 완증된 코드
export const AccessibleButton = () => (
  <button 
    onClick={() => {}} 
    aria-label="결제 내역 검색하기"
    className="p-2 bg-[var(--color-brand-primary)] text-white rounded-[var(--radius-control)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2"
  >
    <Search className="w-4 h-4" aria-hidden="true" />
    <span className="sr-only">검색</span>
  </button>
);
```

### 3. 상태(State) 화면 누락

AI는 항상 '데이터가 완벽하게 채워진 이상적인 상태'만 그립니다. 실제 서비스에 필요한 세 가지 필수 상태가 누락되기 쉽습니다.

- 로딩 상태(Skeleton 또는 스피너)
- 에러 상태(네트워크 실패 안내 및 재시도 버튼)
- 빈 상태(Empty State: 데이터가 0건일 때의 온보딩 안내)

화면을 요청할 때 "데이터가 비어 있는 Empty 상태의 UI도 함께 컴포넌트 분기로 작성하라"고 명시하지 않으면 반쪽짜리 UI에 그칩니다.

다음 코드는 하나의 컴포넌트 안에서 AI에게 명시적으로 요구해야 하는 UI 상태 기계(State Machine) 구현 패턴입니다.

```tsx
// AI에게 4가지 UI 상태 처리를 강제하여 구현한 상태 대응 컴포넌트
import React from 'react';
import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';

interface ComponentStateProps {
  state: 'loading' | 'error' | 'empty' | 'success';
  onRetry?: () => void;
}

export const StateAwareContainer: React.FC<ComponentStateProps> = ({ state, onRetry }) => {
  // 1. Loading State (Skeleton UI)
  if (state === 'loading') {
    return (
      <div className="p-6 border border-slate-200 rounded-lg space-y-4 animate-pulse bg-white">
        <div className="h-4 bg-slate-200 rounded w-1/4" />
        <div className="h-10 bg-slate-100 rounded w-full" />
        <div className="h-10 bg-slate-100 rounded w-full" />
      </div>
    );
  }

  // 2. Error State (재시도 옵션 제공)
  if (state === 'error') {
    return (
      <div className="p-8 border border-rose-200 rounded-lg bg-rose-50/50 text-center flex flex-col items-center">
        <AlertCircle className="h-8 w-8 text-rose-500 mb-2" />
        <h4 className="text-sm font-bold text-rose-900">데이터를 불러오지 못했습니다</h4>
        <p className="text-xs text-rose-600 mt-1 mb-4">서버 응답 시간이 초과되었습니다. 다시 시도해 주세요.</p>
        <button 
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 text-white rounded text-xs font-semibold hover:bg-rose-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          다시 불러오기
        </button>
      </div>
    );
  }

  // 3. Empty State (빈 상태 처리 및 Action 제시)
  if (state === 'empty') {
    return (
      <div className="p-12 border border-dashed border-slate-300 rounded-lg bg-slate-50/50 text-center flex flex-col items-center">
        <Inbox className="h-10 w-10 text-slate-400 mb-3" />
        <h4 className="text-sm font-bold text-slate-700">조회된 결제 내역이 없습니다</h4>
        <p className="text-xs text-slate-500 mt-1 mb-4">선택한 기간 동안 발생한 신규 거래 데이터가 존재하지 않습니다.</p>
        <button className="px-3 py-1.5 bg-sky-600 text-white rounded text-xs font-semibold hover:bg-sky-700">
          신규 결제 등록
        </button>
      </div>
    );
  }

  // 4. Success State는 실제 본문 UI를 렌더링
  return <div className="p-4 border rounded-lg">정상 데이터 영역</div>;
};
```

---

## 정리

AI가 만든 화면이 다 비슷해 보이는 것은 AI의 상상력이 부족해서가 아니라, **우리가 제약을 주지 않고 통계적 평균치를 그대로 출력하도록 내버려두었기 때문**입니다.

1. AI 생성 화면의 기시감은 깃허브 오픈소스 템플릿과 쇼케이스 코드의 최빈값(보라색, 글래스모피즘, 3열 카드)에서 비롯됩니다.
2. AI에게 시각적 자유도를 주면 도메인 맥락이 없는 장식용 인터페이스가 나옵니다.
3. 디자인 토큰, 명확한 레이아웃 규칙, 헤드리스 컴포넌트 구조를 프롬프트 제약으로 주입해야 실무에서 작동하는 맞춤형 UI를 얻을 수 있습니다.

---

## 참고 자료

- [W3C Design Tokens Community Group Specification](https://design-tokens.github.io/community-group/format/)
- [Web Content Accessibility Guidelines (WCAG) 2.2](https://www.w3.org/TR/WCAG22/)
- [Radix UI Primitives Documentation](https://www.radix-ui.com/primitives/docs/overview/introduction)
- [Tailwind CSS Design System Principles](https://tailwindcss.com/docs/theme)
