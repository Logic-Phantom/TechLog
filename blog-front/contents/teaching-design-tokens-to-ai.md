---
date: '2026-12-19'
title: '디자인 토큰을 AI에게 어떻게 가르쳐야 할까'
categories: ['AI', 'AI Design']
summary: '제멋대로인 AI 코딩에 우리 팀 디자인 규칙 심기'
thumbnail: './images/AI/teaching-design-tokens-to-ai.png'
comments: true
---
# 디자인 토큰을 AI에게 어떻게 가르쳐야 할까

> AI에게 컴포넌트 코드를 짜라고 시키면 매번 제멋대로인 색상 코드와 여백을 넣는 문제를 디자인 토큰 주입으로 해결하는 방법을 알아봅니다.

## 30초 요약
- 거대 언어 모델(LLM)은 인터넷상의 일반적인 오픈소스 학습 데이터 분포에 의존하므로, 별도 제약이 없으면 `#3b82f6`, `margin: 15px`, `rounded-[7px]` 같은 비표준 값을 무작위로 생성합니다.
- 디자인 토큰(Design Token)을 DTCG(Design Tokens Community Group) 표준 규격의 계층형 JSON(글로벌 → 시맨틱 → 컴포넌트)으로 구조화하고, AI에게는 역할이 명확한 **시맨틱 토큰(Semantic Token)** 중심으로 공급해야 환각을 방지할 수 있습니다.
- 토큰 컨텍스트 전달 방식은 **정적 타입 정의(TypeScript 유니온)**, **압축된 마크다운 치트시트(.cursorrules/AGENTS.md)**, **MCP(Model Context Protocol) 실시간 검색 도구**의 3단계로 분기하여 토큰 소비 비용(Context Overhead)과 정확도 간의 균형을 맞춥니다.
- ESLint 커스텀 룰, `eslint-plugin-tailwindcss`, Git Hook을 아우르는 검증 파이프라인을 구축해 임의의 픽셀값(Arbitrary Values)을 컴파일 단계에서 원천 차단해야 AI 도입 효과가 유지됩니다.

## AI가 만든 화면은 왜 항상 우리 서비스와 따로 놀까
Cursor, GitHub Copilot, Claude Code와 같은 AI 코딩 어시스턴트에게 "검색창과 필터 버튼, 정렬 드롭다운이 포함된 반응형 대시보드 카드 컴포넌트를 작성해 줘"라고 지시하면, 생성된 코드는 기능적으로는 결함 없이 작동합니다. 상태 관리(State), 접근성(a11y) 속성, 브레이크포인트에 맞춘 flex/grid 레이아웃까지 매끄럽게 작성됩니다.

그러나 완성된 결과물을 브라우저에 렌더링하고 디자인 시스템 검증 툴이나 디자이너의 피그마(Figma) 시안과 대조하는 순간 심각한 시각적 부채(Visual Debt)가 드러납니다. 

우리 팀의 메인 액션 색상은 정교하게 캘리브레이션된 블루 계열인 `#1A56DB`임에도 불구하고, 모델은 테일윈드의 기본 클래스인 `bg-blue-500`(`#3B82F6`)을 선택합니다. 컴포넌트 내부 여백은 디자인 시스템 규칙상 4px 그리드 시스템에 기반한 `16px(space-4)` 혹은 `24px(space-6)`이어야 하지만, 모델은 직관에 따라 `padding: 18px`이나 `gap: 14px` 같은 임의의 인라인 수치를 집어넣습니다.

```html
<!-- AI가 흔히 생성하는 제멋대로인 코드 (Anti-pattern) -->
<div class="rounded-[10px] border border-[#E2E8F0] bg-white p-[18px] shadow-[0_4px_12px_rgba(0,0,0,0.05)]">
  <div class="flex items-center justify-between pb-[14px]">
    <h3 class="text-[17px] font-semibold text-[#111827]">분석 요약</h3>
    <button class="bg-[#3B82F6] hover:bg-[#2563EB] text-white px-[13px] py-[7px] rounded-[5px] text-[13px]">
      내보내기
    </button>
  </div>
  <p class="text-[14px] leading-[21px] text-[#4B5563]">
    지난주 대비 트래픽이 12.4% 증가했습니다.
  </p>
</div>
```

이와 같은 현상이 반복되는 기술적 원인은 명확합니다. 거대 언어 모델(LLM)은 방대한 공개 리포지토리의 스타일 코드를 학습한 확률적 텍스트 생성기입니다. 모델의 파라미터 내부에는 인터넷 웹사이트들의 평균적인 CSS 패턴이 내재화되어 있으며, 특정 프로젝트의 고유한 디자인 제약조건(Design System Token Constraints)이 프롬프트나 컨텍스트 윈도우에 명시적으로 주입되지 않는 한, 가장 일반적인 CSS 속성값이나 임의의 대괄호 문법(`p-[18px]`)을 조합하는 방향으로 수렴할 수밖에 없습니다.

| 비교 항목 | AI의 기본 생성 패턴 (Context 없음) | 디자인 토큰 주입 후 생성 패턴 |
| :--- | :--- | :--- |
| **색상 지정 방식** | 하드코딩된 Hex Code (`#3B82F6`) 또는 기본 팔레트 | 시맨틱 토큰 기반 클래스 (`bg-action-primary`) |
| **여백 시스템** | 시각적 균형을 추측한 임의 픽셀 (`13px`, `18px`) | 8pt/4pt 기반 간격 스케일 (`p-space-4`, `gap-space-3`) |
| **타이포그래피** | 임의의 폰트 크기 및 줄높이 (`text-[15px]`) | 계층화된 타이포그래피 토큰 (`text-body-md`) |
| **다크 모드 대응** | 수동 인라인 클래스 추가 (`dark:bg-[#1a1a1a]`) | 토큰 변수 스위칭을 통한 무수정 다크 모드 지원 |
| **유지보수 비용** | 리브랜딩 시 수백 개의 하드코딩 파일 수정 발생 | 토큰 정의 단일 원천(SSOT) 수정으로 즉시 반영 |

![자연어 프롬프트에서 원시 CSS를 추론할 때와 디자인 토큰을 주입했을 때의 결과 비교 도식](./images/AI/teaching-design-tokens-to-ai-1.png)

## 디자인 토큰이란 무엇인가
디자인 토큰(Design Token)은 UI 개발에 사용되는 시각적 결정 사항(Design Decisions)을 플랫폼에 종속되지 않는 독립적인 키-값(Key-Value) 형태로 캡슐화한 불변의 명명 체계입니다. 색상 코드, 여백 수치, 폰트 패밀리, 그림자(Shadow), 모서리 곡률(Border Radius), Z-인덱스, 모션 듀레이션 등 화면을 구성하는 모든 시각 속성이 대상이 됩니다.

단순히 `#1E3A5F`라는 색상 값을 CSS 파일에 직접 선언하는 것이 아니라, 추상화 계층을 두어 다음과 같이 다층 구조로 관리합니다.

```
[ Tier 1: Global Token ]  -->  [ Tier 2: Semantic Token ]  -->  [ Tier 3: Component Token ]
  color.blue.800: #1E3A5F       color.surface.brand: {blue.800}    button.primary.bg: {surface.brand}
  spacing.16: 16px              spacing.container.pad: {spacing.16}  modal.body.padding: {spacing.container.pad}
```

1. **글로벌 토큰(Global / Primitive Tokens):** 콘텍스트와 무관한 원시 디자인 값입니다. (예: `blue-500: #3B82F6`, `space-4: 16px`, `radius-md: 8px`)
2. **시맨틱 토큰(Semantic / Alias Tokens):** 디자인 요소가 UI 내에서 갖는 목적과 역할을 규정합니다. (예: `color-interactive-primary: {blue-500}`, `surface-card-background: {neutral-0}`)
3. **컴포넌트 토큰(Component Tokens):** 특정 UI 블록에 강하게 결합된 토큰입니다. (예: `button-primary-bg-idle: {color-interactive-primary}`)

현재 W3C 산하 DTCG(Design Tokens Community Group)는 JSON 기반의 토큰 표준 포맷을 정립하고 있습니다. 이 규격에서는 `$value`와 `$type` 프로퍼티를 명시하여 기계와 도구가 토큰의 의미를 해석할 수 있도록 보장합니다.

```json
{
  "color": {
    "interactive": {
      "primary": {
        "$value": "{color.brand.primary.value}",
        "$type": "color",
        "$description": "핵심 CTA 버튼 및 주요 포커스 상태에 적용되는 메인 시맨틱 색상"
      }
    }
  },
  "space": {
    "container": {
      "padding": {
        "$value": "{dimension.scale.4.value}",
        "$type": "dimension",
        "$description": "모든 표준 컨테이너 및 카드의 내부 기본 패딩 (16px)"
      }
    }
  }
}
```

기계 가독성이 뛰어나다는 것은 Figma Tokens(Tokens Studio), Style Dictionary와 같은 빌드 도구와의 연동뿐만 아니라, LLM에게 파싱 에러 없는 완벽한 컨텍스트 프롬프트를 제공할 수 있음을 의미합니다.

## AI에게 디자인 토큰을 넘겨주는 3가지 방법
토큰 저장소에 있는 수천 줄의 토큰 JSON 전체를 프롬프트에 무작정 첨부하는 방식은 안티패턴입니다. 컨텍스트 윈도우 한도를 낭비할 뿐만 아니라, 프롬프트 길이가 늘어날수록 모델의 주의 집중(Attention) 메커니즘이 약화되어 관련 없는 토큰을 오적용하는 비율이 급증합니다.

| 전달 전략 | 토큰 소비량 (Cost) | 컴파일 시점 검증 | 다이나믹 확장성 | 권장 적용 시나리오 |
| :--- | :--- | :--- | :--- | :--- |
| **1. 타입 정의 (TypeScript)** | 매우 낮음 (~300 토큰) | 완벽 (TSC 에러 발생) | 낮음 (정적 컴포넌트) | 공통 UI 컴포넌트 라이브러리 및 Prop 인터페이스 |
| **2. 압축 치트시트 (.cursorrules)** | 중간 (~1,200 토큰) | 린터 연동 필요 | 보통 (수동 갱신) | 에이전트 기반 IDE 코딩 및 페이지 레이아웃 작성 |
| **3. MCP 실시간 검색 (Tool)** | 호출당 가변 (~150 토큰) | 런타임 조회 | 매우 높음 (대규모 시스템) | 수천 개 토큰을 보유한 멀티 브랜드/엔터프라이즈 환경 |

---

### 1. 타입 정의(TypeScript Types)로 제약 걸기
LLM에게 가장 직접적이고 엄격한 제어 방법은 컴파일러가 강제하는 타입 제약(Type-Driven Development)을 제공하는 것입니다. 스타일 프로퍼티를 임의의 문자열(`string`)이 아닌 엄격한 리터럴 유니온 타입(`Literal Union Types`)으로 선언하면, AI는 자동완성 및 생성 단계에서 허용된 토큰 이외의 값을 작성할 수 없게 됩니다.

```typescript
// types/design-tokens.ts
export const COLOR_TOKENS = {
  BACKGROUND_CANVAS: 'bg-canvas-base',
  BACKGROUND_SURFACE: 'bg-surface-elevated',
  BACKGROUND_OVERLAY: 'bg-surface-overlay',
  INTERACTIVE_PRIMARY: 'bg-brand-solid',
  INTERACTIVE_HOVER: 'hover:bg-brand-solid-hover',
  TEXT_PRIMARY: 'text-content-primary',
  TEXT_MUTED: 'text-content-secondary',
  TEXT_INVERSE: 'text-content-inverse',
  BORDER_SUBTLE: 'border-stroke-subtle',
  BORDER_FOCUS: 'border-stroke-focus',
  FEEDBACK_ERROR: 'text-status-danger',
} as const;

export type ColorToken = typeof COLOR_TOKENS[keyof typeof COLOR_TOKENS];

export const SPACING_TOKENS = {
  NONE: 'p-0',
  XS: 'p-space-1',  // 4px
  SM: 'p-space-2',  // 8px
  MD: 'p-space-4',  // 16px
  LG: 'p-space-6',  // 24px
  XL: 'p-space-8',  // 32px
} as const;

export type SpacingToken = typeof SPACING_TOKENS[keyof typeof SPACING_TOKENS];

export const RADIUS_TOKENS = {
  NONE: 'rounded-none',
  SM: 'rounded-token-sm', // 4px
  MD: 'rounded-token-md', // 8px
  LG: 'rounded-token-lg', // 16px
  FULL: 'rounded-full',
} as const;

export type RadiusToken = typeof RADIUS_TOKENS[keyof typeof RADIUS_TOKENS];

// components/Card/Card.types.ts
export interface CardProps {
  padding?: SpacingToken;
  background?: Extract<ColorToken, 'bg-surface-elevated' | 'bg-canvas-base'>;
  radius?: RadiusToken;
  borderColor?: Extract<ColorToken, 'border-stroke-subtle' | 'border-stroke-focus'>;
  children: React.ReactNode;
  className?: never; // 임의 Tailwind 클래스 오버라이드를 방지하기 위해 className 주입을 금지함
}
```

컴포넌트 인터페이스에서 `className?: never` 기법을 적용하면, AI가 인라인 유틸리티 클래스를 마구잡이로 덧붙이는 행위를 완전히 방어할 수 있습니다. AI는 지정된 유니온 프로퍼티만을 조합하여 아래와 같은 타입 안전한(Type-Safe) 코드를 작성하게 됩니다.

```tsx
// components/Card/Card.tsx
import React from 'react';
import { CardProps, COLOR_TOKENS, RADIUS_TOKENS, SPACING_TOKENS } from './Card.types';

export const Card: React.FC<CardProps> = ({
  padding = SPACING_TOKENS.MD,
  background = COLOR_TOKENS.BACKGROUND_SURFACE,
  radius = RADIUS_TOKENS.MD,
  borderColor = COLOR_TOKENS.BORDER_SUBTLE,
  children,
}) => {
  return (
    <div className={`border transition-colors ${padding} ${background} ${radius} ${borderColor}`}>
      {children}
    </div>
  );
};
```

---

### 2. 압축된 토큰 매핑 명세(Tokens Cheatsheet) 제공하기
AI 에이전트(Cursor, Windsurf 등)가 프로젝트 전반에서 작동할 때는 프로젝트 루트의 지침 파일(`.cursorrules`, `.windsurfrules`, `AGENTS.md`)에 축약된 토큰 명세서를 포함하는 방식이 가장 효율적입니다.

이때 중요한 점은 전체 토큰의 헥스 코드나 픽셀 수치를 나열하는 대신, **용도(Semantic Role)와 매핑되는 토큰 유틸리티 클래스 이름만 요약**하고, **엄격한 네거티브 프롬프트(Negative Constraints)**를 함께 명시하는 것입니다.

```markdown
# Design System Token Integration Guide

## 1. Absolute Directives
- **NEVER** use arbitrary Tailwind values: NO `p-[18px]`, NO `text-[#1a1a1a]`, NO `w-[320px]`.
- **NEVER** use generic Tailwind raw color classes: NO `bg-blue-500`, NO `text-gray-900`.
- **ALWAYS** use the semantic class names defined below.

## 2. Token Registry Matrix
| Category | Allowed Semantic Class | Real Value Equivalent | Usage Purpose |
| :--- | :--- | :--- | :--- |
| **Color: Surface** | `bg-surface-base` | `#FFFFFF` (Dark: `#121212`) | Default page background |
| | `bg-surface-layer1` | `#F8FAFC` (Dark: `#1E1E1E`) | Cards, panels, elevated sheets |
| | `bg-surface-layer2` | `#F1F5F9` (Dark: `#2A2A2A`) | Inner nested wells, input fields |
| **Color: Content** | `text-content-primary`| `#0F172A` (Dark: `#F8FAFC`) | Main titles, body text |
| | `text-content-muted` | `#64748B` (Dark: `#94A3B8`) | Captions, metadata, placeholders|
| | `text-content-accent`| `#2563EB` (Dark: `#60A5FA`) | Clickable links, active markers |
| **Color: Action** | `bg-action-primary` | `#2563EB` | Primary CTA buttons |
| | `bg-action-hover` | `#1D4ED8` | Primary CTA hover state |
| **Spacing Scale** | `gap-tok-1` / `p-tok-1` | `4px` | Fine adjustments, icons |
| | `gap-tok-2` / `p-tok-2` | `8px` | Tight groupings |
| | `gap-tok-4` / `p-tok-4` | `16px` | Standard container padding |
| | `gap-tok-6` / `p-tok-6` | `24px` | Section-level spacing |
| **Border Radius** | `rounded-tok-sm` | `4px` | Tooltips, tags |
| | `rounded-tok-md` | `8px` | Buttons, text inputs |
| | `rounded-tok-lg` | `16px` | Cards, dialog modals |

## 3. Mandatory Pattern Example
```tsx
// Correct
<div className="bg-surface-layer1 p-tok-4 rounded-tok-lg border border-border-subtle">
  <p className="text-content-primary text-body-md">올바른 토큰 사용</p>
</div>
```
```

이렇게 명세를 주입하면 AI는 수천 줄의 토큰 파일을 뒤지지 않고도 1,000토큰 내외의 지침만으로 일관된 UI 코드를 작성합니다.

![디자인 도구의 토큰을 JSON 스키마로 가공하여 AI 컨텍스트에 전달하는 4단계 흐름도](./images/AI/teaching-design-tokens-to-ai-2.png)

---

### 3. MCP 도구로 필요한 토큰만 실시간 검색하게 만들기
디자인 토큰이 1,000개를 넘어가는 대규모 멀티 플랫폼 시스템(다중 브랜드, 글로벌 로컬라이징 등)에서는 치트시트조차 컨텍스트 한도를 초과합니다. 이 경우 모델 컨텍스트 프로토콜(MCP, Model Context Protocol) 서버를 구축하여, AI가 컴포넌트를 설계할 때 함수 호출(Tool Calling)을 통해 필요한 토큰을 실시간 질의하게 구성합니다.

다음은 로컬 환경에서 실행되는 Node.js/TypeScript 기반의 디자인 토큰 검색 MCP 서버 구현 예제입니다.

```typescript
#!/usr/bin/env node
// server/mcp-design-tokens.ts
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import fs from "fs";
import path from "path";

interface TokenItem {
  name: string;
  category: "color" | "spacing" | "typography" | "shadow";
  cssVariable: string;
  tailwindClass: string;
  description: string;
}

// 빌드된 토큰 카탈로그 인메모리 로드
const TOKENS_CATALOG: TokenItem[] = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../tokens/processed-tokens.json"), "utf-8")
);

const server = new Server(
  {
    name: "design-token-search-server",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// MCP 도구 목록 정의
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "find_design_tokens",
        description:
          "디자인 시스템 토큰 레지스트리에서 색상, 여백, 타이포그래피 등의 시맨틱 토큰을 검색합니다. 임의의 헥스 코드나 픽셀을 사용하기 전에 반드시 이 도구로 대체 가능한 표준 토큰을 조회하세요.",
        inputSchema: {
          type: "object",
          properties: {
            category: {
              type: "string",
              enum: ["color", "spacing", "typography", "shadow"],
              description: "조회할 토큰의 카테고리",
            },
            intent: {
              type: "string",
              description: "사용 목적 키워드 (예: danger, card-padding, disabled-button, surface)",
            },
          },
          required: ["category", "intent"],
        },
      },
    ],
  };
});

// 도구 실행 핸들러
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  if (request.params.name === "find_design_tokens") {
    const { category, intent } = request.params.arguments as {
      category: string;
      intent: string;
    };

    const searchKeyword = intent.toLowerCase();
    const matches = TOKENS_CATALOG.filter((token) => {
      return (
        token.category === category &&
        (token.name.toLowerCase().includes(searchKeyword) ||
          token.description.toLowerCase().includes(searchKeyword))
      );
    }).slice(0, 5); // 컨텍스트 윈도우 보존을 위해 상위 5건만 반환

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(matches, null, 2),
        },
      ],
    };
  }

  throw new Error("요청된 도구를 찾을 수 없습니다.");
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch(console.error);
```

이 MCP 도구가 설정되면 AI는 "결제 실패 모달 경고창을 만들어줘"라는 프롬프트를 받았을 때, 임의의 빨간색을 하드코딩하기 전에 다음과 같이 자율적으로 툴을 호출합니다.

```json
// AI의 내부 MCP 호출
{
  "name": "find_design_tokens",
  "arguments": {
    "category": "color",
    "intent": "danger alert"
  }
}
```

반환 결과로 `{ "tailwindClass": "bg-feedback-danger-subtle", "cssVariable": "--color-danger-100" }`이 주어지면, AI는 이를 사용하여 정확한 규격 코드를 생성합니다.

## 직접 해보기: DTCG 토큰을 Tailwind와 AI 규칙으로 변환하기
디자이너가 전달한 DTCG 표준 토큰 JSON 파일이 프론트엔드 빌드 파이프라인과 AI 컨텍스트 파일로 자동 변환되는 엔드투엔드(End-to-End) 환경을 구축해 봅니다.

```
[tokens.json (W3C DTCG)] 
        │
        ├── (Python / Build Script)
        │
        ├──> [tailwind.config.js] (런타임 CSS 유틸리티 생성)
        ├──> [tokens.css] (CSS Custom Properties 테마 엔진)
        └──> [DESIGN_TOKENS.md] (AI 프롬프트/컨텍스트 주입용)
```

---

### 1. 원본 토큰 JSON 준비
프로젝트 루트의 `tokens/tokens.json` 파일에 글로벌 및 시맨틱 토큰이 DTCG 표준 명세에 따라 정의되어 있습니다.

```json
{
  "color": {
    "base": {
      "blue": {
        "600": { "$value": "#2563EB", "$type": "color" },
        "700": { "$value": "#1D4ED8", "$type": "color" }
      },
      "neutral": {
        "50": { "$value": "#F8FAFC", "$type": "color" },
        "900": { "$value": "#0F172A", "$type": "color" }
      }
    },
    "semantic": {
      "surface": {
        "canvas": { "$value": "{color.base.neutral.50}", "$type": "color" }
      },
      "content": {
        "primary": { "$value": "{color.base.neutral.900}", "$type": "color" }
      },
      "action": {
        "primary": { "$value": "{color.base.blue.600}", "$type": "color" },
        "hover": { "$value": "{color.base.blue.700}", "$type": "color" }
      }
    }
  },
  "spacing": {
    "scale": {
      "1": { "$value": "4px", "$type": "dimension" },
      "2": { "$value": "8px", "$type": "dimension" },
      "4": { "$value": "16px", "$type": "dimension" },
      "6": { "$value": "24px", "$type": "dimension" }
    }
  },
  "radius": {
    "sm": { "$value": "4px", "$type": "dimension" },
    "md": { "$value": "8px", "$type": "dimension" }
  }
}
```

---

### 2. Tailwind 설정과 연동
토큰 빌드 스크립트를 거쳐 최종적으로 애플리케이션의 `tailwind.config.js`가 토큰 CSS 변수를 소비하도록 구성합니다.

```javascript
// tailwind.config.js
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        surface: {
          canvas: 'var(--color-surface-canvas)',
        },
        content: {
          primary: 'var(--color-content-primary)',
        },
        action: {
          primary: 'var(--color-action-primary)',
          hover: 'var(--color-action-hover)',
        },
      },
      spacing: {
        'tok-1': 'var(--spacing-1)',
        'tok-2': 'var(--spacing-2)',
        'tok-4': 'var(--spacing-4)',
        'tok-6': 'var(--spacing-6)',
      },
      borderRadius: {
        'tok-sm': 'var(--radius-sm)',
        'tok-md': 'var(--radius-md)',
      },
    },
  },
  plugins: [],
};
```

테마 변경 및 다크 모드 스위칭을 지원하기 위한 CSS 변수 시트(`tokens.css`)는 다음과 같이 매핑됩니다.

```css
/* styles/tokens.css */
:root {
  --color-surface-canvas: #F8FAFC;
  --color-content-primary: #0F172A;
  --color-action-primary: #2563EB;
  --color-action-hover: #1D4ED8;
  
  --spacing-1: 4px;
  --spacing-2: 8px;
  --spacing-4: 16px;
  --spacing-6: 24px;
  
  --radius-sm: 4px;
  --radius-md: 8px;
}

[data-theme="dark"] {
  --color-surface-canvas: #0F172A;
  --color-content-primary: #F8FAFC;
  --color-action-primary: #3B82F6;
  --color-action-hover: #60A5FA;
}
```

---

### 3. AI용 요약 스펙 문서 생성 스크립트 작성
DTCG 원본 파일에서 AI에게 필요한 **시맨틱 토큰(Semantic Tokens)**만 추출하여, 불필요한 원시 팔레트를 배제한 고밀도의 `DESIGN_TOKENS.md`를 빌드하는 파이썬 스크립트입니다.

```python
#!/usr/bin/env python3
# scripts/generate_ai_tokens.py
import json
import re
from typing import Dict, Any, List

def resolve_reference(ref_path: str, root_data: Dict[str, Any]) -> str:
    """'{color.base.blue.600}' 형태의 참조 경로를 실제 값으로 리졸브합니다."""
    clean_path = ref_path.strip("{}").split(".")
    curr = root_data
    for p in clean_path:
        curr = curr.get(p, {})
    return curr.get("$value", ref_path) if isinstance(curr, dict) else str(curr)

def parse_tokens(data: Dict[str, Any], root: Dict[str, Any]) -> List[Dict[str, str]]:
    results = []
    
    # 1. 시맨틱 컬러 토큰 파싱
    semantic_colors = data.get("color", {}).get("semantic", {})
    for group, items in semantic_colors.items():
        for name, meta in items.items():
            val = meta["$value"]
            resolved_val = resolve_reference(val, root) if val.startswith("{") else val
            results.append({
                "category": "Color",
                "class": f"bg-{group}-{name} / text-{group}-{name}",
                "resolved": resolved_val,
                "role": f"Semantic {group} {name}"
            })

    # 2. 스페이싱 토큰 파싱
    spacings = data.get("spacing", {}).get("scale", {})
    for key, meta in spacings.items():
        results.append({
            "category": "Spacing",
            "class": f"p-tok-{key} / gap-tok-{key} / m-tok-{key}",
            "resolved": meta["$value"],
            "role": f"Layout spacing index {key}"
        })

    # 3. 곡률 토큰 파싱
    radii = data.get("radius", {})
    for key, meta in radii.items():
        results.append({
            "category": "BorderRadius",
            "class": f"rounded-tok-{key}",
            "resolved": meta["$value"],
            "role": f"Component corner radius {key}"
        })

    return results

def main():
    with open("tokens/tokens.json", "r", encoding="utf-8") as f:
        raw_tokens = json.load(f)

    parsed = parse_tokens(raw_tokens, raw_tokens)

    markdown_output = [
        "# System Design Token Directives for AI Assistants",
        "",
        "> This document is automatically generated. DO NOT EDIT MANUALLY.",
        "> Always prioritize the following tokenized utility classes over raw CSS or Tailwind values.",
        "",
        "## Token Rules & Constraints",
        "- ❌ FORBIDDEN: `p-[10px]`, `m-[14px]`, `bg-[#2563EB]`, `rounded-[6px]`",
        "- ❌ FORBIDDEN: `bg-blue-600`, `text-slate-900` (Raw Tailwind palette)",
        "- ✅ REQUIRED: Use the exact classes listed below.",
        "",
        "| Category | Tailwind Utility Class | Computed Value | Intended Semantic Usage |",
        "| :--- | :--- | :--- | :--- |"
    ]

    for item in parsed:
        markdown_output.append(
            f"| {item['category']} | `{item['class']}` | `{item['resolved']}` | {item['role']} |"
        )

    with open("DESIGN_TOKENS.md", "w", encoding="utf-8") as out_file:
        out_file.write("\n".join(markdown_output) + "\n")

    print("✅ Successfully generated DESIGN_TOKENS.md for AI Context")

if __name__ == "__main__":
    main()
```

이 스크립트를 CI 빌드 파이프라인이나 npm prebuild 훅에 추가하면 토큰 파일이 변경될 때마다 AI가 참조하는 `DESIGN_TOKENS.md`가 100% 동기화된 상태로 최신화됩니다.

## 여기서 많이 막힌다
실제 프로덕션 환경에서 디자인 토큰을 LLM 파이프라인에 통합할 때 빈번히 실패를 유발하는 대표적인 함정 사례와 대응책입니다.

---

### 1. 원시 토큰과 시맨틱 토큰을 모두 넘겨 혼란을 주는 경우
프롬프트에 `blue-50`, `blue-100` ... `blue-900`과 같은 원시 팔레트(Primitive Tokens) 전체를 전달할 경우, 모델의 토큰 선택 정확도가 40% 이상 하락합니다. LLM은 의미론적 추론보다 문자열 패턴 매칭을 선호하기 때문에, `text-content-primary` 대신 직관적인 `text-neutral-900`을 선택하기 쉽습니다.

```json
// AI에게 절대 직접 전달하면 안 되는 원시 토큰 (Noise)
{
  "blue-100": "#DBEAFE",
  "blue-500": "#3B82F6",
  "blue-900": "#1E3A8A"
}

// AI에게 필터링하여 제공해야 하는 시맨틱 매핑 (Signal)
{
  "action-primary": "var(--color-blue-500)",
  "action-primary-hover": "var(--color-blue-900)"
}
```

**해결책:** 
AI 컨텍스트 빌더 단계에서 원시 토큰을 완전히 블랙리스트 처리하고 오직 **시맨틱 레벨의 토큰만 노출**시킵니다. 시스템 프롬프트에 "원시 색상 이름을 사용하는 것은 디자인 시스템 규정 위반"이라는 네거티브 지침을 명문화해야 합니다.

---

### 2. AI가 임의의 테일윈드 대괄호 문법을 쓰는 경우
모델은 토큰 목록에 없는 미세 여백(예: 7px, 13px)이 필요하다고 판단하면, 지침을 우회하여 `p-[13px]`, `h-[38px]`, `tracking-[0.015em]` 같은 대괄호 임의 값(Arbitrary Values)을 즉석에서 날조합니다.

자연어 지시만으로는 이를 완전히 통제할 수 없습니다. 따라서 **린터(Linter)와 정적 분석 도구를 이용한 하드 가드레일**을 구축해야 합니다.

```javascript
// .eslintrc.js
module.exports = {
  plugins: ['tailwindcss'],
  rules: {
    // 임의의 대괄호 클래스 사용을 전면 금지하고 에러 처리
    'tailwindcss/no-arbitrary-value': 'error',
    // 테일윈드 설정 파일에 등록되지 않은 비표준 클래스 차단
    'tailwindcss/no-custom-classname': [
      'error',
      {
        config: './tailwind.config.js',
        whitelist: ['tok-.*'],
      },
    ],
  },
};
```

또한 Git 커밋 단계에서 `husky`와 `lint-staged`를 조합하여 AI가 작성한 코드에 대괄호 문법이 포함되어 있을 경우 커밋을 즉각 거부하도록 만듭니다.

```json
// package.json
{
  "lint-staged": {
    "*.{ts,tsx}": [
      "eslint --max-warnings=0",
      "stylelint --max-warnings=0"
    ]
  }
}
```

```bash
# pre-commit git hook 검증 예시
$ git commit -m "feat: AI-generated card component"
✔ Preparing lint-staged...
Running tasks for staged files...
  ❯ src/components/MetricCard.tsx — 1 error
    3:14  error  Arbitrary value 'p-[18px]' is not allowed. Use token scale: 'p-tok-4' instead  tailwindcss/no-arbitrary-value

✖ lint-staged failed. Commit aborted.
```

---

### 3. 피그마 변경 사항이 AI 컨텍스트에 늦게 반영되는 경우
디자인 팀이 피그마(Figma)에서 시맨틱 토큰 이름을 `color-action-main`에서 `color-action-primary`로 리네이밍했으나, 코드 저장소의 문서 갱신이 누락될 경우 AI는 폐기된(Deprecated) 토큰을 계속해서 코드에 삽입합니다.

이를 해결하기 위해 GitHub Actions를 기반으로 피그마 변수(Variables) 변경 사항을 감지하여 토큰 빌드 및 AI 지침 문서를 실시간 자동 배포하는 CI 파이프라인을 구축해야 합니다.

```yaml
# .github/workflows/sync-tokens.yml
name: Sync Figma Tokens to Codebase & AI Directives

on:
  repository_dispatch:
    types: [figma-tokens-updated]
  workflow_dispatch:

jobs:
  build-and-sync:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout Codebase
        uses: actions/checkout@v4
        with:
          token: ${{ secrets.GITHUB_TOKEN }}

      - name: Setup Node.js & Python
        uses: actions/setup-node@v4
        with:
          node-version: 20
      - uses: actions/setup-python@v5
        with:
          python-version: '3.11'

      - name: Fetch Latest Tokens from Figma API
        env:
          FIGMA_ACCESS_TOKEN: ${{ secrets.FIGMA_ACCESS_TOKEN }}
          FIGMA_FILE_KEY: ${{ secrets.FIGMA_FILE_KEY }}
        run: |
          node scripts/fetch-figma-tokens.js

      - name: Build CSS & Generate AI Directives
        run: |
          python scripts/generate_ai_tokens.py
          npm run build:tokens

      - name: Detect Changes and Commit
        run: |
          git config --global user.name "github-actions[bot]"
          git config --global user.email "github-actions[bot]@users.noreply.github.com"
          git add tokens/ DESIGN_TOKENS.md styles/tokens.css tailwind.config.js
          if ! git diff-index --quiet HEAD; then
            git commit -m "chore(tokens): sync latest tokens from Figma & update AI directives [skip ci]"
            git push origin main
          else
            echo "No token changes detected."
          fi
```

이 동기화 루프가 완성되면, 디자이너가 피그마 토큰을 배포하는 즉시 프론트엔드 코드베이스의 유틸리티 클래스와 IDE 에이전트의 프롬프트 컨텍스트가 단일 진실 원천(SSOT)을 유지하게 됩니다.

## 정리
1. LLM은 기본적으로 웹 전체의 평균적인 코드를 흉내 내므로, 프로젝트 고유의 디자인 시스템 제약이 명시되지 않으면 임의의 헥스 색상과 픽셀 여백을 생성합니다.
2. 해결의 핵심은 W3C DTCG 표준 규격에 따라 토큰을 체계화하고, 원시 토큰이 배제된 **시맨틱 토큰(Semantic Tokens)** 위주의 스펙을 AI의 컨텍스트 윈도우에 주입하는 것입니다.
3. 시스템 규모에 따라 **TypeScript 타입 유니온**, **마크다운 치트시트(.cursorrules)**, **MCP 도구 연동** 방식을 선택적으로 적용해야 토큰 비용 대비 효율을 극대화할 수 있습니다.
4. AI의 환각을 완전히 제어하기 위해서는 프롬프트 전달에 그치지 않고, `tailwindcss/no-arbitrary-value` 린터 룰과 커밋 훅, CI 자동화 파이프라인으로 구성된 하드 가드레일을 병행해야 합니다.

## 참고 자료
- [W3C Design Tokens Community Group Specification](https://design-tokens.github.io/community-group/format/)
- [Tokens Studio for Figma Documentation](https://docs.tokens.studio/)
- [Tailwind CSS Customizing Spacing & Colors](https://tailwindcss.com/docs/customizing-colors)
- [Model Context Protocol Specification](https://modelcontextprotocol.io/)
- [Style Dictionary Multi-Platform Build Tool](https://amzn.github.io/style-dictionary/)
