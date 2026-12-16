---
date: '2026-12-17'
title: '에이전트에게 내 프로젝트 규칙을 알려주는 지침 파일 쓰기'
categories: ['AI', 'AI Tool']
summary: 'AI가 매번 규칙을 잊지 않게 만드는 법'
thumbnail: './images/AI/writing-agent-instruction-files-agents-md-claude-md.png'
comments: true
---
# 에이전트에게 내 프로젝트 규칙을 알려주는 지침 파일 쓰기

> 에이전트가 프로젝트에 처음 합류한 개발자처럼 행동하도록 저장소 안에 규칙을 적어 두는 방법을 알아봅니다.

## 30초 요약
- 에이전트 지침 파일은 AI 코딩 도구(Claude Code, Cursor, Aider, Windsurf 등)가 세션을 시작할 때 저장소 컨텍스트로 가장 먼저 주입하는 선언적 마크다운 문서입니다.
- 대화창마다 "우리 팀은 TypeScript 엄격 모드를 쓰고 yarn 대신 pnpm을 써", "상태 관리는 Zustand 대신 TanStack Query를 써"라고 반복 설명하는 토큰 낭비와 시간 지연을 원천 차단합니다.
- 프로젝트 루트에 `AGENTS.md`나 `CLAUDE.md`를 배치하고, 빌드·테스트 명령어, 디렉터리 경계, 의존성 제약, 절대 금지 사항(Don'ts)을 300줄 이내(약 1,500~2,500 토큰)로 압축해 기술하는 것이 핵심입니다.

## 대화창에 규칙을 백 번 적는 개발자

AI 코딩 도구를 실무에 도입한 개발자라면 누구나 한 번쯤 겪는 전형적인 실패 흐름이 있습니다. 새 세션을 열 때마다 팀의 아키텍처 규칙과 린트 컨벤션을 복사해 붙여넣거나, 에이전트가 작성한 수백 줄의 코드를 리뷰하다가 뒤늦게 한숨을 쉬며 프롬프트를 다시 치는 상황입니다.

"우리는 스타일링에 Tailwind CSS를 쓰지 않고 Vanilla Extract를 쓰고 있어."
"테스트 러너는 Jest가 아니라 Vitest야. `npm test` 말고 `pnpm test:unit`을 실행해야 해."
"왜 멋대로 `axios`를 설치했지? 프로젝트 기본 클라이언트인 `ky` 래퍼 함수를 써야 해."

이러한 상황이 반복되면 개발자는 AI를 통해 생산성을 높이기는커녕 '에이전트가 친 사고를 수습하는 뒷정리 담당자'로 전락합니다. 더 큰 문제는 컨텍스트 오염입니다. 에이전트가 잘못된 패키지 매니저(`npm install`)를 실행해 기존 `pnpm-lock.yaml`과 충돌하는 `package-lock.json`을 만들어내거나, 프로젝트에 설정된 적 없는 라이브러리를 임의로 추가하면 빌드 파이프라인 전체가 깨집니다.

```bash
# 에이전트가 프로젝트 컨텍스트 없이 임의로 명령을 실행했을 때 발생하는 흔한 참사
$ npm install lodash
npm WARN old lockfile 
npm ERR! code ERESOLVE
npm ERR! ERESOLVE could not resolve
npm ERR! While resolving: @project/core@1.2.0
npm ERR! Found: react@18.3.1
...
# 의도치 않은 lockfile 생성 및 모노레포 심볼릭 링크 손상
```

이 현상은 LLM의 지능 지수가 낮아서 발생하는 문제가 아닙니다. 대규모 언어 모델은 학습 데이터상에서 가장 흔하게 등장한 패턴(예: Node.js 프로젝트의 `npm`, 테스트의 `Jest`, 스타일의 `Tailwind CSS`)을 확률적 기본값으로 선택하도록 훈련되어 있습니다. 프로젝트의 실제 런타임 환경, 격리된 아키텍처 규칙, 빌드 도구 체인이 컨텍스트 윈도우(Context Window)의 우선순위 높은 영역에 명시적으로 제공되지 않으면, 모델은 본능적으로 대중적인 기본값을 추론해 코드를 작성합니다.

사람 신규 입사자에게 아키텍처 다이어그램, 환경 설정 가이드, 코딩 컨벤션이 담긴 온보딩 문서를 전달하듯, 코딩 에이전트에게도 저장소를 열자마자 읽어야 하는 기계 친화적 온보딩 문서가 필요합니다. 최신 에이전트 도구들은 작업 디렉터리를 초기화할 때 특정 경로의 지침 파일을 자동으로 탐색해 시스템 프롬프트(System Prompt) 또는 최상위 사용자 컨텍스트에 병합하도록 설계되어 있습니다.

![반복 프롬프트 방식과 지침 파일 기반 주입 방식의 장단점 비교 다이어그램](./images/AI/writing-agent-instruction-files-agents-md-claude-md-1.png)

## AGENTS.md와 CLAUDE.md는 무엇이 다를까

에이전트 지침 파일 생태계에서는 대표적으로 `CLAUDE.md`와 `AGENTS.md`라는 두 가지 파일명이 표준처럼 사용되고 있습니다. 두 파일은 저장소의 규칙을 마크다운으로 정의한다는 본질적인 목적은 같지만, 등장 배경과 도구별 우선순위 처리 방식에서 뚜렷한 차이를 보입니다.

### CLAUDE.md: Claude Code와 Anthropic 생태계의 표준

`CLAUDE.md`는 Anthropic의 공식 CLI 도구인 Claude Code가 프로젝트 작업 공간을 초기화할 때 탐색하는 전용 설정 파일입니다. Claude Code는 실행 시 다음과 같은 순서로 지침을 계층적으로 수집합니다.

1. **글로벌 사용자 지침**: `~/.claude/CLAUDE.md` (사용자 개인의 전역 선호도, 공통 셸 환경 설정)
2. **프로젝트 루트 지침**: `./CLAUDE.md` (저장소 공통 규칙, 빌드/테스트 파이프라인 정의)
3. **하위 디렉터리 지침**: `./packages/sub-app/CLAUDE.md` (모노레포 환경에서 특정 패키지별 격리 규칙)

Anthropic 계열의 에이전트는 간결하고 밀도 높은 명령조(Imperative tone) 문서를 선호합니다. 자연어 서술문보다 간결한 불릿 포인트와 명확한 셸 명령어로 작성되었을 때 토큰 소비를 최소화하면서도 환각(Hallucination) 없이 규칙을 준수합니다.

### AGENTS.md: 범용 에이전트 지침을 위한 오픈 표준

`AGENTS.md`는 특정 벤더나 특정 도구에 종속되지 않는 독립적인 표준을 지향합니다. Cursor, Windsurf, Aider, GitHub Copilot CLI 등 서로 다른 에이전트 도구를 사용하는 팀원들이 한 저장소에서 협업할 때 유용합니다. 여러 에이전트 런타임이 공통 규칙 소스로 참조할 수 있는 단일 진실 원천(Single Source of Truth, SSOT) 역할을 수행합니다.

| 비교 항목 | CLAUDE.md | AGENTS.md |
|---|---|---|
| **기본 대상 도구** | Claude Code (CLI), Anthropic 기반 에이전트 | 범용 코딩 에이전트 (Aider, Cursor, Windsurf, Copilot) |
| **관리 주체 및 성격** | Anthropic 생태계 표준 명세 | 오픈소스 커뮤니티 주도의 벤더 중립적 표준 |
| **컨텍스트 로딩 방식** | 도구 내부 엔진이 자동 탐색 (루트 및 서브 디렉터리) | 도구 설정에 따라 자동 인식되거나 심볼릭 링크/참조 설정 필요 |
| **권장 파일 크기** | 100~250줄 (토큰 효율 극대화) | 150~300줄 (포괄적 도구 명세 수용) |
| **주요 기술 내용** | 빌드·린트·테스트 원라이너 명령어, 코드 컨벤션, 금지 플래그 | 프로젝트 환경 변수 구조, 도메인 아키텍처 경계, 에이전트 행동 지침 |
| **모노레포 지원** | 디렉터리별 계층적 자동 병합 지원 | 도구별 glob 패턴 설정 및 루트 참조 방식 활용 |

실무 모노레포 환경에서는 두 파일을 경쟁 관계로 둘 필요가 없습니다. 저장소 루트에 `AGENTS.md`를 표준 원천으로 작성해 두고, `CLAUDE.md`나 도구별 전용 규칙 파일(`.cursor/rules/`, `.windsurfrules`)에서 이를 링크하거나 포함(include)하도록 구성하는 아키텍처가 가장 안정적입니다.

![도구가 지침 파일을 읽고 컨텍스트를 구성하여 코드를 생성하고 검증하는 4단계 흐름도](./images/AI/writing-agent-instruction-files-agents-md-claude-md-2.png)

## 지침 파일에는 무엇을 적어야 할까

에이전트 지침 파일을 작성할 때 흔히 저지르는 실수는 온보딩 위키에 있는 문서 수십 페이지를 그대로 붙여넣는 것입니다. LLM은 컨텍스트 창이 커질수록 중간에 위치한 세부 정보를 놓치는 'Lost in the Middle' 현상과, 집중도가 여러 지침으로 분산되어 핵심 규칙을 위반하는 '어텐션 희석(Attention Dilution)'을 겪습니다.

따라서 지침 파일은 **에이전트가 코드를 작성하고 검증하는 루프(Write-Build-Test-Refactor Loop)**에 직접적으로 개입하는 핵심 5대 영역만 선별해 집중적으로 다뤄야 합니다.

### 1. 프로젝트 정체성 및 런타임 제약 (Project Context)
- 프로젝트의 비즈니스 도메인 요약 (예: 금융 정산 대시보드, 저지연 WebSocket 게이트웨이)
- 엄격하게 고정된 언어 버전 및 런타임 환경 (예: Node.js 22.x LTS, Python 3.12, Go 1.23)
- 패키지 매니저 및 락파일 종류 (`pnpm@9.x`, `poetry`, `cargo`)

### 2. 단일 진실 실행 명령어 (Deterministic Commands)
에이전트가 터미널 도구를 호출할 때 망설이거나 탐색하지 않도록, 파라미터가 포함된 명확한 원라이너 명령어를 제공해야 합니다.
- 의존성 설치: 락파일을 갱신하지 않는 엄격 설치 명령어 (`pnpm install --frozen-lockfile`)
- 빌드: 프로덕션 빌드 명령어 (`pnpm build`)
- 정적 검사: 타입 검사와 린트를 분리한 명령어 (`pnpm typecheck`, `pnpm lint`)
- 테스트: 전체 테스트와 단일 파일 테스트 실행법 (`pnpm test:unit --run`, `pnpm test:unit src/path/to/file.test.ts`)

### 3. 디렉터리 구조와 아키텍처 경계 (Architectural Boundaries)
에이전트가 새 파일을 생성할 때 엉뚱한 위치에 파일을 두지 않도록, 기능별 디렉터리 매핑과 레이어 분리 원칙을 명시합니다.
- 계층형(Layered) 또는 기능 기반(Feature-based) 디렉터리 맵
- 접근 제한 규칙 (예: `ui` 컴포넌트는 `db` 레이어를 직접 참조할 수 없음)

### 4. 코딩 컨벤션 및 구현 규칙 (Implementation Rules)
- 금지된 문법 및 필수 문법 (예: TypeScript strict 모드, `any` 타입 완전 금지, `unknown` + Zod 파싱 사용)
- 상태 관리 및 네트워크 요청 규칙 (예: Server Actions 내 직접 DB 호출 금지, TanStack Query 훅으로 캡슐화)
- 예외 처리 표준 (예: throw 대신 `Result<T, E>` 타입 패턴 준수 또는 전역 HttpError 클래스 활용)

### 5. 절대 하지 말아야 할 일 (Strict Don'ts)
- 보안 위험 파일 접근 금지 (`.env*`, `*.pem`, `id_rsa` 수정 금지)
- 파괴적 깃 명령어 금지 (`git push -f`, `git reset --hard` 실행 금지)
- 승인되지 않은 외부 라이브러리 임의 추가 금지

## 직접 작성해 보는 실무 지침 파일 템플릿

실제 엔터프라이즈급 TypeScript/Next.js 기반 웹 서비스와 Python/FastAPI 기반 마이크로서비스에서 즉시 프로덕션에 투입할 수 있는 표준 템플릿 두 가지를 소개합니다.

### 템플릿 1: 모던 풀스택 TypeScript 애플리케이션 (`AGENTS.md`)

```markdown
# AGENTS.md - B2B 정산 플랫폼 웹 클라이언트

## 1. 프로젝트 개요 & 런타임 환경
- B2B 가맹점 정산 및 대금 지급을 관리하는 웹 프론트엔드입니다.
- Node.js 22 LTS, Next.js 15 (App Router), TypeScript 5.6, pnpm 9.x 환경입니다.
- 엄격 모드(`strict: true`, `noImplicitAny: true`)가 활성화되어 있습니다.

## 2. 필수 CLI 명령어 (반드시 지정된 명령만 실행할 것)
- 패키지 매니저는 오직 `pnpm`만 사용합니다. `npm`, `yarn`, `npx` 명령은 절대 실행하지 마세요.
- 의존성 설치: `pnpm install --frozen-lockfile`
- 개발 서버 실행: `pnpm dev` (기본 포트: 3000)
- 타입 검사: `pnpm typecheck` (tsc --noEmit)
- 린트 검사: `pnpm lint` (ESLint 9 플랫 컨피그 기반)
- 전체 단위 테스트: `pnpm test:unit --run`
- 단일 테스트 실행: `pnpm vitest run <테스트파일_상대경로>`
- 프로덕션 빌드 검증: `pnpm build`

## 3. 디렉터리 구조 및 아키텍처 규칙
```text
src/
├── app/               # Next.js App Router (Page, Layout, Route Handlers)
│   ├── (auth)/        # 인증 도메인 라우트 그룹
│   └── (dashboard)/   # 대시보드 도메인 라우트 그룹
├── features/          # 기능 기반(Feature-driven) 도메인 모듈
│   └── settlements/   # 정산 도메인
│       ├── api/       # TanStack Query 훅 및 fetch 함수
│       ├── components/# 도메인 종속 컴포넌트
│       ├── model/     # Zod 스키마, TypeScript 타입 정의
│       └── utils/     # 도메인 순수 계산 함수
├── components/ui/     # Tailwind + Radix UI 기반 원자(Atomic) 공용 컴포넌트
└── lib/               # 전역 싱글톤 인스턴스 (API 클라이언트, 로거)
```
- 컴포넌트 간 참조 규칙: `features/A`는 `features/B`의 내부 파일(`api/`, `model/`)을 직접 상대 경로로 임포트할 수 없으며, 반드시 `features/B/index.ts`의 공개 인터페이스를 통해서만 참조해야 합니다.

## 4. 코딩 컨벤션
- **타입 안정성**:
  - `any` 사용 금지. 외부 API 응답은 반드시 `zod` 스키마로 런타임 유효성을 검증한 후 파싱합니다.
  - 타입 단언(`as SomeType`)은 원칙적으로 금지하며, 타입 가드(Type Predicate) 함수를 사용합니다.
- **컴포넌트 작성**:
  - 파일명은 `kebab-case.tsx`를 사용합니다.
  - 서버 컴포넌트(RSC)를 기본으로 하며, 클라이언트 상태나 브라우저 이벤트가 필요한 경우에만 파일 최상단에 `'use client'`를 선언합니다.
- **비동기 처리 & 에러 핸들링**:
  - `async/await` 패턴을 일관되게 사용하고, Promise 체이닝(`.then()`)은 금지합니다.
  - API 호출 함수는 성공/실패 여부를 튜플 형태로 감싸는 커스텀 유틸리티 `toResult<T>(promise)`를 활용해 상위 훅에 전달합니다.

## 5. 엄격한 금지 사항 (Strict Don'ts)
- 새로운 외부 패키지를 `pnpm add`로 추가하기 전 반드시 사용자에게 용도와 대안 패키지 검토 결과를 설명하고 확인을 받아야 합니다.
- `.env*` 파일, 인증서(`*.crt`, `*.pem`), 키스토어 파일은 절대 읽거나 수정하거나 새로 생성하지 마세요.
- 레거시 스타일링 방식(`CSS Modules`, `styled-components`)은 사용하지 않습니다. 오직 `Tailwind CSS` 클래스만 사용합니다.
- 작업을 완료했다고 선언하기 전에 반드시 `pnpm typecheck`와 수정된 모듈의 `pnpm vitest run <경로>`를 실행해 통과함을 직접 확인하세요.
```

### 템플릿 2: 고성능 백엔드 Python 마이크로서비스 (`CLAUDE.md`)

```markdown
# CLAUDE.md - 실시간 결제 승인 API 엔진

## 1. 프로젝트 런타임 & 스택
- Python 3.12, FastAPI, SQLAlchemy 2.0 (AsyncIO), Pydantic v2.
- 패키지 및 환경 관리는 `Poetry`를 사용합니다.

## 2. 개발 및 검증 명령어
- 의존성 동기화: `poetry install --no-root`
- 가상환경 셸 진입: `poetry shell`
- 개발 서버 실행: `poetry run uvicorn app.main:app --reload --port 8000`
- 정적 타입 검사: `poetry run mypy app tests --strict`
- 린트 및 코드 포맷 검사: `poetry run ruff check .`
- 코드 자동 포맷팅: `poetry run ruff format .`
- 전체 테스트: `poetry run pytest -v`
- 단일 테스트 실행: `poetry run pytest tests/test_settlement.py -k "test_calculate_tax"`
- 데이터베이스 마이그레이션 생성: `poetry run alembic revision --autogenerate -m "<메시지>"`

## 3. 코드 아키텍처 원칙
- **Clean Architecture 3티어 준수**:
  - `app/api/`: HTTP 라우터 엔드포인트 정의 및 DTO 검증 (비즈니스 로직 작성 금지)
  - `app/services/`: 순수 비즈니스 로직 및 트랜잭션 오케스트레이션
  - `app/repositories/`: 데이터베이스 쿼리 및 외부 통신 (SQLAlchemy AsyncSession 사용)
- 모든 I/O 작업(DB 쿼리, Redis 캐싱, HTTP 호출)은 비동기(`async def`, `await`)로 구현합니다.

## 4. 코딩 스타일 및 타입 규칙
- 모든 함수의 파라미터와 반환값에는 정확한 Type Hint를 명시합니다.
- 데이터 모델 정의 시 `Pydantic`의 `BaseModel` 상속 모델과 `SQLAlchemy` ORM 모델을 엄격히 분리합니다. API 입출력 계층에 ORM 인스턴스를 노출하지 마세요.
- 예외는 커스텀 `BusinessException`을 상속받아 도메인 에러 코드를 포함해 발생시킵니다.

## 5. 주의사항
- `alembic upgrade head` 명령을 사전 승인 없이 터미널에서 직접 실행하지 마세요. 마이그레이션 스크립트 파일 생성까지만 수행합니다.
- SQL 쿼리를 동적 문자열 결합(String interpolation, f-string)으로 생성하는 행위는 엄격히 금지합니다.
```

## 도구별 지침 파일 연결하기

실제 현업 개발팀에서는 팀원마다 선호하는 AI 도구가 갈립니다. 백엔드 개발자는 터미널 환경에서 `Claude Code`나 `Aider`를 선호하고, 프론트엔드 개발자는 IDE 통합 경험이 뛰어난 `Cursor`나 `Windsurf`를 쓸 수 있습니다. 각 도구마다 읽는 기본 설정 파일명이 다르면 규칙 동기화가 깨지고 파편화가 발생합니다.

이 문제를 방지하려면 `AGENTS.md`를 팀 전체의 단일 소스로 정의하고, 각 도구의 인터페이스에 심볼릭 링크나 포함(include) 규칙을 매핑해야 합니다.

### 1. POSIX 및 윈도우 환경 심볼릭 링크(Symbolic Link)

Unix 계열(macOS, Linux)에서는 셸 명령어 한 줄로 `CLAUDE.md`가 `AGENTS.md`를 실시간으로 바라보도록 설정할 수 있습니다.

```bash
# 저장소 루트에서 심볼릭 링크 생성
ln -s AGENTS.md CLAUDE.md

# 심볼릭 링크가 정상적으로 생성되었는지 확인
ls -l CLAUDE.md
# lrwxr-xr-x 1 user staff 9  5월 12 10:00 CLAUDE.md -> AGENTS.md
```

Windows PowerShell 환경에서는 관리자 권한 콘솔 또는 개발자 모드가 활성화된 상태에서 다음과 같이 링크를 생성합니다.

```powershell
# Windows PowerShell 환경
New-Item -ItemType SymbolicLink -Path "CLAUDE.md" -Target "AGENTS.md"
```

이렇게 구성하면 Git에는 심볼릭 링크 메타데이터가 커밋되어, 팀원 누구든 풀(pull)을 받으면 한 파일의 수정 사항이 모든 도구에 동기화됩니다.

### 2. Cursor IDE 전용 규칙 연동 (`.cursor/rules/`)

Cursor는 최신 버전에서 디렉터리 기반 규칙 구조(`.cursor/rules/*.mdc`)를 채택하고 있습니다. 전체 공통 규칙은 `AGENTS.md`에 두고, Cursor가 이를 글로벌하게 읽도록 프롬프트 가이드 파일을 작성합니다.

```markdown
---
description: 프로젝트 공통 규칙 및 AGENTS.md 동기화 가이드
globs: *
alwaysApply: true
---

# 프로젝트 기본 규칙 가이드

이 저장소의 모든 빌드, 테스트, 아키텍처 및 코딩 컨벤션은 저장소 루트의 `AGENTS.md` 파일에 정의되어 있습니다.

작업을 수행하기 전:
1. 저장소 루트의 `AGENTS.md` 내용을 먼저 로드하여 명령어 체계와 디렉터리 분리 원칙을 확인하세요.
2. 코드를 생성하거나 수정한 후에는 `AGENTS.md`의 '2. 필수 CLI 명령어'에 기술된 타입 검사 및 테스트 명령을 실행해 검증하세요.
```

### 3. Aider 및 Windsurf 연동

`Aider`를 사용할 경우 저장소 루트의 `.aider.conf.yml` 설정 파일에 공통 규칙 파일을 읽어 들이도록 지정할 수 있습니다.

```yaml
# .aider.conf.yml
read:
  - AGENTS.md
auto-commits: false
attribute-author: false
```

`Windsurf`의 경우 프로젝트 루트에 `.windsurfrules` 파일을 생성하고 다음과 같이 작성합니다.

```markdown
# .windsurfrules
Include and strictly follow all conventions, build commands, and architectural constraints specified in ./AGENTS.md.
```

### 도구별 설정 파일 매핑 구조 요약

| 도구명 | 기본 탐색 파일 위치 | 추천 연동 방식 |
|---|---|---|
| **Claude Code** | `./CLAUDE.md`, `~/.claude/CLAUDE.md` | `ln -s AGENTS.md CLAUDE.md` 심볼릭 링크 생성 |
| **Cursor** | `.cursorrules`, `.cursor/rules/*.mdc` | `.cursor/rules/main.mdc`에서 `AGENTS.md` 상시 참조 지시 |
| **Aider** | `CONVENTIONS.md`, `.aider.conf.yml` | `.aider.conf.yml`의 `read` 배열에 `AGENTS.md` 등록 |
| **Windsurf** | `.windsurfrules` | 루트의 `AGENTS.md`를 포함하도록 참조 선언 |
| **GitHub Copilot** | `.github/copilot-instructions.md` | 심볼릭 링크 또는 빌드 타임 자동 동기화 스크립트 적용 |

## 여기서 많이 막힌다: 지침 파일 작성의 실무 함정

실제 프로덕션 저장소에 지침 파일을 도입한 많은 팀이 초기 효과를 보다가도, 시간이 지나며 지침 파일 무용론에 부딪힙니다. 현업에서 빈번하게 발생하는 4대 함정과 해결책을 분석합니다.

### 1. '모든 것을 집어넣는' 만물상 안티패턴 (Kitchen Sink Syndrome)

가장 흔한 실패 사례는 프로젝트의 모든 데이터베이스 스키마 정의, 50여 개가 넘는 REST API 엔드포인트 명세서, 과거의 장애 회고록까지 지침 파일 하나에 전부 욱여넣는 것입니다.

```text
[주의: 과도하게 비대해진 지침 파일의 악영향]
- 파일 크기: 1,500줄 (약 12,000 토큰 소모)
- 부작용: 
  1. 매 프롬프트마다 12,000 토큰이 시스템 컨텍스트로 소비되어 비용 4~8배 증가
  2. 세션 응답 대기 시간(Time To First Token) 대폭 지연
  3. 에이전트가 "pnpm run typecheck를 돌려라"라는 핵심 명령어를 문서 중간에서 놓치고 무시함
```

**해결책: 투 스텝 지식 분리 (Two-step Knowledge Hierarchy)**
지침 파일은 '인덱스 맵' 역할에 집중해야 합니다. 상시 참조가 필요한 **빌드 명령어, 코딩 제약, 디렉터리 맵**만 본문에 남기고, 도메인 상세 지식은 별도 마크다운 문서로 격리한 뒤 에이전트에게 링크 경로를 제시해야 합니다.

```markdown
<!-- 올바른 분리 예시 -->
## 도메인 상세 참조 문서
- 결제 정산 수수료 계산 공식: `docs/domain/fee-calculation.md` 참조
- 데이터베이스 ERD 및 테이블 제약 조건: `docs/architecture/database-schema.md` 참조
- 관련 작업 수행 시 위 문서를 직접 열어 확인한 후 코드를 작성하세요.
```

### 2. 검증 불가능한 추상적 수식어의 나열

"읽기 쉽고 우아한 코드를 작성할 것", "견고하고 확장 가능한 객체지향 설계를 준수할 것", "성능을 최적화할 것"과 같은 문장은 인간 개발자에게도 해석이 갈리며, 확률적 모델인 AI에게는 아무런 제약력을 발휘하지 못합니다. 

규칙은 반드시 **컴파일러, 린터, 테스트 러너가 통과/실패(Pass/Fail)를 판정할 수 있는 결정론적 언어**로 표현되어야 합니다.

| 모호한 나쁜 지침 (Bad) | 실행 가능하고 검증 가능한 지침 (Good) |
|---|---|
| 코드를 간결하고 깔끔하게 작성하세요. | 단일 함수의 길이는 40줄을 초과하지 말고, 중첩 들여쓰기(Indent)는 최대 2단계까지만 허용합니다. |
| 컴포넌트 성능을 신경 써서 작성하세요. | 리스트 렌더링 시 배열 인덱스를 `key`로 사용하지 말고, 고유 ID(`item.id`)를 명시하세요. |
| 에러 처리를 꼼꼼하게 하세요. | 빈 `catch (e) {}` 블록을 금지합니다. 모든 catch 문에는 `logger.error(err)`를 포함하고 사용자에게 에러 상태를 반환해야 합니다. |
| 타입을 명확하게 지정하세요. | `as any` 및 `@ts-ignore` 주석을 절대 사용하지 마세요. `pnpm typecheck`를 통과해야 합니다. |

### 3. 저장소 환경과 지침 파일의 동기화 부채 (Instruction Drift)

프로젝트 초기에는 패키지 매니저로 `yarn`을 쓰다가 모노레포 도입을 위해 `pnpm`으로 전환했음에도, `AGENTS.md`의 명령어를 갱신하지 않고 방치하는 경우가 비일비재합니다.

에이전트는 코드베이스 내부의 실제 파일보다 지침 파일에 적힌 텍스트를 최상위 진실로 신뢰하는 경향이 있습니다. 지침 파일이 낡으면 에이전트는 계속해서 존재하지 않는 명령어(`yarn test`)를 실행하고, 터미널 오류가 발생하면 혼자서 이상한 스크립트를 만들어내는 오류 루프(Hallucination Loop)에 빠집니다.

```bash
# CI 파이프라인에서 지침 파일의 명령어 유효성을 검증하는 GitHub Actions 워크플로 예시
name: Verify Instruction File

on:
  pull_request:
    paths:
      - 'AGENTS.md'
      - 'package.json'
      - 'pnpm-lock.yaml'

jobs:
  validate-instructions:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Check package manager match
        run: |
          # package.json의 packageManager 필드와 AGENTS.md 일치 여부 단순 검증
          PKG_MANAGER=$(jq -r .packageManager package.json | cut -d'@' -f1)
          if ! grep -q "$PKG_MANAGER" AGENTS.md; then
            echo "오류: package.json의 패키지 매니저($PKG_MANAGER)와 AGENTS.md의 설명이 일치하지 않습니다!"
            exit 1
          fi
```

지침 파일은 단순한 메모가 아니라 **코드베이스의 핵심 설정 파일(Config as Code)**로 취급해야 합니다. 빌드 스크립트 수정, 의존성 도구 교체, 디렉터리 구조 리팩터링이 포함된 Pull Request는 반드시 `AGENTS.md`의 동기화 변경을 포함하도록 PR 템플릿에 체크리스트를 강제해야 합니다.

### 4. 안전장치 없는 위험 명령어 실행 허용

코딩 에이전트에게 셸 권한을 부여하고 자율 모드(Auto mode / Yolo mode)로 실행할 때, 파괴적인 시스템 명령어나 Git 변경이 발생하는 사고가 일어날 수 있습니다.

```markdown
<!-- AGENTS.md에 반드시 추가해야 할 안전 가드레일 -->
## 시스템 안전 수칙 (Safety Guardrails)
- 다음 명령어는 어떠한 경우에도 사용자 명시적 승인 없이 실행하지 마세요:
  - `rm -rf`, `rmdir /s` 등 대량 파일 삭제 명령
  - `git reset --hard`, `git clean -fd`, `git checkout -- .` 등 작업 내용 유실 명령
  - `git push`, 특히 force push (`--force`, `-f`)
  - 프로덕션 데이터베이스 접속 및 DDL 쿼리 (`DROP`, `TRUNCATE`, `ALTER`)
- 파일 백업본(`.bak`, `.old`, `_copy`)을 임의로 생성하지 말고 Git의 버전 관리에 의존하세요.
```

## 정리

1. `AGENTS.md`와 `CLAUDE.md`는 새로운 에이전트 세션이 열릴 때마다 팀의 컨벤션과 빌드 규칙을 수동으로 주입해야 하는 비효율을 없애주는 선언적 온보딩 명세서입니다.
2. 이상적인 지침 파일은 감정적인 서술문이나 방대한 위키 문서 복사본이 아니라, **런타임 환경, 필수 원라이너 명령어, 디렉터리 경계, 코딩 컨벤션, 엄격한 금지 사항**의 5대 핵심 영역을 300줄 이내로 간결하게 압축한 문서입니다.
3. 도구별로 파편화된 환경은 `AGENTS.md`를 단일 원천으로 삼고, 심볼릭 링크(`CLAUDE.md -> AGENTS.md`)와 IDE 전용 규칙 파일(`.cursor/rules/`, `.windsurfrules`)을 통해 매핑함으로써 단일 지점에서 관리할 수 있습니다.
4. 지침 파일은 한번 쓰고 방치하는 문서가 아닙니다. 코드와 함께 형상 관리(Git)하고, 빌드 체인이 변경될 때 반드시 함께 업데이트해야 에이전트의 환각 루프와 빌드 실패를 원천 차단할 수 있습니다.

## 참고 자료
- [Anthropic Claude Code 공식 문서 (Memory & Project Rules)](https://docs.anthropic.com/en/docs/agents-and-tools/claude-code/overview)
- [Aider 공식 가이드 (Usage & Conventions)](https://aider.chat/docs/config.html)
- [Cursor Documentation (Project Rules & Rules for AI)](https://docs.cursor.com/context/rules-for-ai)
- [OpenAI Operator / Agent Best Practices Guide](https://platform.openai.com/docs/guides/prompt-engineering)
