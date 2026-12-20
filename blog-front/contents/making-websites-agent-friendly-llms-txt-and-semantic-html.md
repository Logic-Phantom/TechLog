---
date: '2026-12-21'
title: '웹페이지를 AI 에이전트가 단번에 읽게 만드는 방법은 없을까'
categories: ['AI', 'Web']
summary: '사람과 에이전트가 모두 반기는 웹 문서'
thumbnail: './images/AI/making-websites-agent-friendly-llms-txt-and-semantic-html.png'
comments: true
---
# 웹페이지를 AI 에이전트가 단번에 읽게 만드는 방법은 없을까

> 웹페이지를 시각적인 화면뿐 아니라 에이전트가 바로 이해할 수 있는 텍스트 규약으로 설계하는 방법을 다룹니다.

## 30초 요약
- AI 에이전트가 브라우저나 HTTP 클라이언트로 웹을 읽을 때 불필요한 태그와 자바스크립트 실행 비용 때문에 많은 토큰과 시간을 낭비합니다.
- `llms.txt`는 대규모 언어 모델(LLM)이 사이트의 핵심 요약과 링크 구조를 마크다운 형태로 가장 빠르게 훑을 수 있도록 루트 경로에 제공하는 파일 규약입니다.
- 시맨틱 HTML(`main`, `article`, `section`)과 마크다운 변환 친화적 구조를 갖추면 에이전트가 환각 없이 본문 내용을 명확하게 파악합니다.

## 사람은 눈으로 보지만 에이전트는 텍스트 덩어리를 받습니다

우리가 웹 브라우저를 켤 때는 화면에 배치된 레이아웃, 화려한 그래픽, 여백, 폰트 스타일을 종합해서 정보를 받아들입니다. 검색창이 어디에 있고 본문이 어디서 시작하는지 눈으로 0.1초 만에 구분할 수 있습니다.

하지만 AI 에이전트는 다릅니다. 에이전트가 특정 웹사이트의 정보를 참조(Browse)하려고 요청을 보내면, 브라우저 엔진이 화면을 렌더링한 결과물이 아니라 수천 줄의 HTML 문자열을 그대로 받거나 스크린샷 이미지를 받아서 분석합니다. 수많은 리액트 hydration 스크립트, 광고 태그, 모달 레이어, 수십 겹으로 중첩된 `<div>` 태그 더미가 쏟아져 들어옵니다.

```text
<!-- 에이전트가 실제로 마주치는 일반적인 웹페이지 상단 -->
<div class="layout_container__3x9a1" data-hydration="true">
  <div class="sidebar_nav_wrapper__29f8a">
    <div class="banner-ad-sticky" id="google-ads-slot-top">...</div>
  </div>
  <div class="content_wrapper_flex__12ab">
    <div class="article-body-inner-container-styled-992">
      <!-- 여기에 실제 정보 3줄이 들어있음 -->
    </div>
  </div>
</div>
```

이런 코드가 에이전트의 컨텍스트 윈도우에 그대로 들어가면 두 가지 치명적인 문제가 생깁니다.
1. **토큰 낭비**: 정작 필요한 알맹이는 500단어인데, 주변을 감싼 스타일 클래스와 태그 때문에 8,000토큰이 순식간에 증발합니다.
2. **정보 왜곡과 환각**: 사이드바 메뉴 텍스트나 푸터의 법적 고지 문구가 본문과 뒤섞여 에이전트가 질문과 상관없는 내용을 본문 핵심으로 착각합니다.

![기존 웹 크롤링 파싱과 llms.txt 기반 시맨틱 웹 파싱 비교 다이어그램](./images/AI/making-websites-agent-friendly-llms-txt-and-semantic-html-1.png)

기존에는 이런 문제를 해결하기 위해 `Readability.js` 같은 라이브러리를 쓰거나 브라우저 자동화 툴이 DOM을 임의로 긁어모았습니다. 하지만 웹사이트 제작자가 직접 AI를 위한 정제된 경로를 열어주지 않으면 파싱 오류를 근본적으로 막기 어렵습니다. 여기서 등장한 제안이 바로 `llms.txt`와 시맨틱 웹 설계입니다.

## llms.txt: AI를 위한 사이트 지도

검색 엔진 크롤러를 위해 사이트 루트에 `robots.txt`나 `sitemap.xml`을 두는 것처럼, 언어 모델과 AI 에이전트를 위해 마크다운으로 작성된 요약본 파일을 `/llms.txt` 경로에 제공하는 표준 움직임이 시작되었습니다.

`llms.txt`는 복잡한 HTML 파싱 과정 없이, 모델이 HTTP 요청 한 번으로 웹사이트가 무엇을 다루는지, 어떤 하위 문서가 존재하는지 한눈에 파악할 수 있는 인덱스 파일입니다.

규약의 핵심은 아주 단순합니다. 에이전트가 읽기 편한 구조화된 마크다운을 따릅니다.

```markdown
# 회사 또는 프로젝트 이름

> 한 줄 소개: 이 서비스가 무엇을 하는지 명확히 적습니다.

여기에 서비스나 문서 전체를 요약하는 2~3개 문단을 작성합니다.
어떤 문제를 해결하고 핵심 API나 기능이 무엇인지 간결하게 설명합니다.

## 핵심 문서 (Docs)

- [빠른 시작 가이드](/docs/quickstart.md): 5분 만에 시작하는 기본 튜토리얼
- [인증 방식](/docs/authentication.md): API 키 발급 및 헤더 인증 규약
- [CLI 도구 사용법](/docs/cli.md): 터미널 환경에서 쓰는 명령어 모음

## 선택적 문서 (Optional)

- [전체 변경 내역](/docs/changelog.md): 최신 버전 릴리스 노트
- [라이선스](/LICENSE.txt): 오픈소스 라이선스 정책
```

이 파일의 규칙은 정해져 있습니다.
- `# 프로젝트명`으로 시작하는 H1 제목이 반드시 맨 위에 옵니다.
- `> 인용구 블록`으로 한 줄 요약을 제공합니다.
- `## 섹션명` 아래에 마크다운 링크 목록(`- [제목](URL): 설명`)을 나열합니다.
- 링크 옆에는 콜론(`:`)을 두고 해당 문서가 무엇을 다루는지 짧게 설명을 덧붙입니다. 에이전트는 이 설명을 읽고 자신이 당장 필요한 페이지만 골라서 추가 조회를 수행합니다.

상세한 전체 내용을 한 번에 넘겨주고 싶다면 `llms-full.txt`라는 확장 파일도 함께 제공할 수 있습니다. `llms-full.txt`는 하위 문서들을 마크다운으로 모두 이어 붙여 컨텍스트 윈도우가 큰 최신 모델이 단일 호출로 사이트 전체 지식을 파악하도록 돕습니다.

![에이전트가 llms.txt를 확인하고 마크다운 본문을 추출하는 단계별 흐름도](./images/AI/making-websites-agent-friendly-llms-txt-and-semantic-html-2.png)

## 시맨틱 HTML이 에이전트에게 중요한 이유

그렇다면 개별 웹페이지(HTML) 자체는 어떻게 만들어야 할까요? 모든 사람이 `llms.txt` 링크의 순수 마크다운 파일만 읽는 것은 아닙니다. 에이전트는 때때로 사용자가 지정한 임의의 웹 URL에 직접 접근해 실시간 화면을 읽어야 합니다.

이때 에이전트의 전처리 엔진(HTML-to-Markdown 파서)이 가장 신뢰하는 기준이 바로 **시맨틱 HTML 태그**입니다.

| HTML 태그 | 에이전트가 해석하는 의미 | 처리 방식 |
|---|---|---|
| `<main>` | 이 페이지의 유일하고 핵심적인 주제 | 최우선 컨텍스트로 보존 |
| `<article>` | 독립적으로 배포되거나 재사용 가능한 글 덩어리 | 본문 데이터로 인식 |
| `<nav>` | 사이트 탐색 링크 모음 | 일반 답변 생성 시 노이즈로 보고 제외 |
| `<aside>` | 본문과 직접 관련 없는 부가 정보, 배너 | 컨텍스트 압축 시 1순위 제거 |
| `<header>`, `<footer>` | 로고, 저작권, 약관 등 반복되는 틀 | 중복 텍스트로 판단하여 생략 |

만약 모든 구역을 `<div class="main-content">`나 `<div class="article">`처럼 `div` 태그로만 만들면, 에이전트는 클래스 이름의 규칙을 일일이 추측해야 합니다. 어떤 사이트는 `article`을 본문으로 쓰고, 어떤 사이트는 상품 카드 컴포넌트에 `article` 클래스를 붙입니다. 모호함이 생기면 에이전트는 방어적으로 모든 텍스트를 컨텍스트에 욱여넣게 되고, 이는 곧바로 지연 시간과 비용 증가로 이어집니다.

반면 `<main>`과 `<article>`로 감싸진 영역은 파서가 `turndown`이나 Mozilla의 `Readability` 알고리즘을 거쳤을 때 깨끗한 마크다운으로 단번에 전환됩니다.

## 직접 해보기: llms.txt 배포와 정적 라우팅

Next.js(App Router) 환경에서 `llms.txt`를 동적으로 서빙하거나 정적 파일로 생성하는 방법을 구현해 보겠습니다.

가장 권장되는 방식은 배포 시점에 `public/llms.txt` 정적 파일을 빌드하거나, `app/llms.txt/route.ts` 라우트 핸들러를 사용해 사이트 메타데이터를 기반으로 실시간 제공하는 방식입니다.

```ts
// app/llms.txt/route.ts
import { NextResponse } from 'next/server';

export const dynamic = 'force-static';

export async function GET() {
  const siteName = 'Logic-Phantom Tech Blog';
  const siteSummary = '개발자와 AI 에이전트를 위한 모던 웹 기술 아키텍처 블로그';

  // 최신 기술 문서나 주요 포스트 목록을 가져온다고 가정합니다.
  const coreArticles = [
    {
      title: '에이전트 권한 설계 가이드',
      slug: 'agent-permission-boundary-design',
      desc: '에이전트의 도구 실행 반경과 안전 격리 경계 설계',
    },
    {
      title: '브라우저 안의 언어 모델 추론',
      slug: 'in-browser-llm-webgpu-inference',
      desc: 'WebGPU를 활용하여 서버 없이 브라우저에서 모델 실행',
    },
  ];

  let content = `# ${siteName}\n\n`;
  content += `> ${siteSummary}\n\n`;
  content += `이 블로그는 웹 플랫폼 표준과 AI 기술의 융합을 다룹니다.\n`;
  content += `모든 본문은 시맨틱 마크다운 구조로 읽을 수 있습니다.\n\n`;
  content += `## 핵심 게시글 (Core Articles)\n\n`;

  for (const item of coreArticles) {
    content += `- [${item.title}](https://example.com/posts/${item.slug}): ${item.desc}\n`;
  }

  return new NextResponse(content, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=86400, s-maxage=86400',
    },
  });
}
```

이렇게 작성해 두면 어떤 에이전트가 사이트 도메인에 방문했을 때 `GET /llms.txt` 요청으로 사이트 전체의 주제와 주요 리소스 링크를 200토큰 안으로 흡수할 수 있습니다.

## 시맨틱 HTML과 마크다운 변환 최적화

실제 웹페이지를 만들 때는 HTML 문서가 에이전트의 Markdown 변환기에 들어갔을 때 어떻게 바뀔지 고려해야 합니다. 대표적인 변환 라이브러리인 Turndown 기준으로 코드가 어떻게 정제되는지 살펴보겠습니다.

```html
<!-- 나쁜 예: 화면엔 예쁘게 보이지만 태그 의미가 없는 형태 -->
<div class="post-wrapper">
  <span class="headline-bold">웹페이지를 에이전트가 읽기 쉽게 만들기</span>
  <div class="meta-date">2026-12-21</div>
  <div class="body-p">이 글에서는 llms.txt를 다룹니다.</div>
  <div class="warning-box">
    <div class="icon-alert">!</div>
    <div class="warn-text">주의: robots.txt와 혼동하지 마세요.</div>
  </div>
</div>
```

위 코드를 파서에 넣으면 모든 텍스트가 의미 구분 없는 한 줄짜리 일반 텍스트로 합쳐집니다. 제목(`span`)과 날짜(`div`)와 주의 사항(`div`)이 평면적으로 나열되어 에이전트가 어떤 것이 핵심 정보인지 알 수 없습니다.

아래처럼 작성하면 브라우저 파서가 마크다운으로 바꿀 때 명확한 계층 구조를 보존합니다.

```html
<!-- 좋은 예: 명확한 시맨틱 태그와 인용구 사용 -->
<main>
  <article>
    <header>
      <h1>웹페이지를 에이전트가 읽기 쉽게 만들기</h1>
      <time datetime="2026-12-21">2026-12-21</time>
    </header>
    
    <section>
      <p>이 글에서는 llms.txt를 다룹니다.</p>
      <aside role="note">
        <p><strong>주의:</strong> robots.txt와 혼동하지 마세요.</p>
      </aside>
    </section>
  </article>
</main>
```

이 HTML을 파서가 변환하면 아래와 같은 표준 마크다운이 나옵니다.

```markdown
# 웹페이지를 에이전트가 읽기 쉽게 만들기
2026-12-21

이 글에서는 llms.txt를 다룹니다.

> **주의:** robots.txt와 혼동하지 마세요.
```

에이전트는 `#` 기호를 보고 문서 제목을 즉시 파악하고, `>` 기호를 보고 보충 설명이나 주의 사항임을 인지합니다. 불필요한 div 클래스 이름 수백 개는 깨끗하게 소거됩니다.

## Schema.org와 JSON-LD로 방점 찍기

시맨틱 태그와 더불어 웹 문서의 `<head>` 영역에 구조화된 데이터(JSON-LD)를 넣어두면, 에이전트는 본문을 일일이 형태소 분석하지 않아도 글쓴이, 게시 날짜, 문서 카테고리를 JSON 형태로 직렬화하여 가져갈 수 있습니다.

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "TechArticle",
  "headline": "웹페이지를 에이전트가 읽기 쉽게 만들기: llms.txt와 시맨틱 HTML",
  "datePublished": "2026-12-21",
  "author": {
    "@type": "Person",
    "name": "Logic-Phantom"
  },
  "description": "사람과 에이전트가 모두 반기는 웹 문서 설계와 규약"
}
</script>
```

에이전트가 웹 브라우징 도구를 쓸 때 `script[type="application/ld+json"]`을 먼저 긁어오도록 지시받았다면, 본문을 파싱하기도 전에 문서의 전반적인 메타데이터를 100% 확신을 가지고 컨텍스트에 채울 수 있습니다.

## 여기서 많이 막힌다

웹페이지를 에이전트 친화적으로 만들 때 흔히 저지르는 실무 실수 세 가지를 짚어봅니다.

### 1. llms.txt를 SEO 키워드 낚시판으로 채우기
일부 사이트에서 검색 노출을 올리겠다고 `llms.txt`에 본문과 관련 없는 온갖 키워드나 홍보 문구를 길게 나열하는 경우가 있습니다. 에이전트가 `llms.txt`를 읽는 목적은 탐색과 링크 선택입니다. 요약문이 지나치게 길거나 거짓 정보가 섞여 있으면, 모델은 정작 필요한 하위 문서를 찾지 못하거나 토큰 한도 초과로 첫 페이지에서 분석을 포기합니다. 파일 크기는 간결할수록 좋습니다.

### 2. robots.txt와 혼동해서 접근 차단하기
`robots.txt`는 크롤러의 접근 권한(Allow/Disallow)을 명시하는 법적·기술적 보안 규약입니다. 반면 `llms.txt`는 접근 권한을 제한하는 파일이 아니라, 이미 접근이 허용된 AI 모델에게 문서 지도를 친절하게 건네주는 마크다운 콘텐츠입니다. `robots.txt`에서 에이전트의 접근을 막아두고 `llms.txt`를 만들어 두는 실수를 주의해야 합니다.

### 3. 클라이언트 사이드 렌더링(CSR)으로 본문 숨기기
경량 에이전트나 API 기반 웹 리더(예: Jina Reader 등)는 자바스크립트를 완전히 실행하지 않고 원시 HTML 문자열만 긁어가는 경우가 많습니다. 본문 전체가 자바스크립트 번들이 로드된 뒤에야 화면에 그려지는 구조(순수 CSR)라면, 에이전트에게는 텅 빈 `<div id="root"></div>`만 전달됩니다. 에이전트가 읽어야 하는 콘텐츠는 반드시 서버 사이드 렌더링(SSR)이나 정적 사이트 생성(SSG) 방식으로 초기 HTML 응답에 포함되어 있어야 합니다.

## 정리

1. **사람의 눈과 에이전트의 파서는 다릅니다**: 에이전트는 스타일이 아니라 텍스트 계층과 의미를 읽으므로, 무분별한 `div` 대신 `<main>`, `<article>`, `<header>` 등 시맨틱 태그를 써야 컨텍스트 토큰을 절약할 수 있습니다.
2. **llms.txt는 AI를 위한 sitemap입니다**: 사이트 루트에 잘 정리된 마크다운 인덱스 파일을 제공하면 에이전트가 불필요한 트래픽 없이 원하는 기술 문서로 즉시 이동합니다.
3. **정적 HTML 제공이 기본입니다**: 아무리 구조화를 잘해도 자바스크립트 렌더링 없이는 내용이 보이지 않는다면 에이전트에게는 빈 페이지일 뿐입니다.

## 참고 자료
- [llms.txt 제안 규약 및 공식 사이트](https://llmstxt.org/)
- [MDN 시맨틱 HTML 가이드](https://developer.mozilla.org/ko/docs/Glossary/Semantics#html_%EC%8B%9C%EB%A7%A8%ED%8B%B1)
- [Schema.org TechArticle 명세](https://schema.org/TechArticle)
- [W3C HTML Living Standard - Sectioning content](https://html.spec.whatwg.org/multipage/sections.html)
