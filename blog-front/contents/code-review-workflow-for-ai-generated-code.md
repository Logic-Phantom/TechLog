---
date: '2026-12-26'
title: 'AI가 쏟아낸 코드, 무엇부터 확인해야 할까'
categories: ['AI', 'AI Tool']
summary: '돌아간다고 끝이 아닌 코드 검토 5단계'
thumbnail: './images/AI/code-review-workflow-for-ai-generated-code.png'
comments: true
---
# AI가 쏟아낸 코드, 무엇부터 확인해야 할까

> AI가 1초 만에 작성한 수백 줄의 코드를 마주했을 때, 사람이 어디서부터 어떻게 읽어야 숨은 버그와 보안 구멍을 찾아낼 수 있는지 명확한 검토 순서를 안내합니다.

## 30초 요약
- AI 생성 코드는 문법적으로 완벽해 보이지만, 존재하지 않는 패키지 호출(환각)이나 은밀한 보안 취약점(CWE-89, CWE-285 등)을 자주 숨겨둡니다.
- 첫 줄부터 마지막 줄까지 훑는 방식은 피로도만 높이고 결정적인 결함을 놓치기 쉬우므로 하향식(Top-Down) 5단계 검토 순서가 필요합니다.
- 요구사항 계약 확인, 보안·권한 침해 여부, 외부 의존성 진위, 경계 조건 처리, 테스트 신뢰성 순으로 점검할 때 검토 시간을 50% 이상 줄이면서도 안전성을 확보할 수 있습니다.
- 코드의 유려한 문체에 속지 말고 정적 분석 도구(ESLint, Gitleaks, Semgrep)와 비판적 리뷰 프롬프트를 함께 조합해 automated defense 라인을 구성해야 합니다.

## 겉보기에 완벽한 코드가 풍기는 불안감

AI 에디터(Cursor, GitHub Copilot 등)나 대형 언어 모델(LLM)에 복잡한 비즈니스 로직 구현을 요청하면 불과 몇 초 만에 수백 줄의 코드가 출력됩니다. PEP 8이나 Airbnb 스타일 가이드를 완벽히 준수한 들여쓰기, 친절한 JSDoc/Docstring 주석, 그리고 직관적인 변수명까지 갖추고 있습니다. 심지어 linter(정적 분석 도구)나 타입 체크 명령어를 실행해도 빨간 줄 하나 뜨지 않는 경우가 대부분입니다.

그러나 이러한 visual completeness(시각적 완성도) 뒤에는 심각한 위험이 도사리고 있습니다. 최근 개발 현장의 통계에 따르면 AI 보조 도구 도입 이후 코드 작성 속도는 증가했으나, PR(Pull Request) 단위당 결함 밀도(Defect Density)와 코드 회탄율(Code Churn Rate: 작성 후 얼마 지나지 않아 다시 수정되는 비율)은 오히려 상승하는 경향을 보입니다.

```
[개발 생산성 지표의 디커플링 현상]
코드 생성 속도:   ████████████████████ (상승)
초기 문법 오류:   █                    (감소)
런타임 버그 밀도: ██████████████       (상승)
보안 취약점 비율: ████████████         (상승)
```

이유는 단순합니다. 언어 모델은 확률적으로 가장 자연스러운 텍스트 시퀀스를 예측할 뿐, 실제 시스템의 데이터베이스 트랜잭션 격리 수준(Isolation Level), 네트워크 지연(Latency), 권한 인가(Authorization) 모델, 메모리 생명주기를 이해하고 코드를 생성하지 않기 때문입니다.

동료 개발자가 작성한 코드 리뷰를 진행할 때는 "이 개발자가 어떤 설계 의도를 가지고 이 로직을 작성했는가?"에 대한 맥락적 신뢰가 전제됩니다. 반면 AI가 작성한 코드는 '결과물의 그럴듯함'만 존재할 뿐, 맥락적 신뢰가 철저히 결여되어 있습니다. 따라서 AI 코드를 검토할 때는 일반적인 코드 리뷰와 완전히 다른 시각과 검토 순서가 요구됩니다.

![AI 생성 코드의 5단계 검토 흐름도](./images/AI/code-review-workflow-for-ai-generated-code-1.png)

## AI 코드 검토의 5단계 순서

AI가 생성한 코드를 위에서부터 아래로 읽는 선형적 검토(Linear Review)는 극도의 인지적 피로를 유발합니다. 시스템 전체 관점의 계약 체결 상태부터 시작해 세부 로직 및 테스트 격리로 점차 좁혀 들어가는 5단계 하향식 검토 모델을 적용해야 합니다.

### 1단계: 요구사항 계약(Contract) 일치 확인

검토의 시작점은 로직의 구체적 내용이 아니라 **입출력 명세(API Contract 및 Type Interface)**입니다. AI는 프롬프트의 지시사항이 길어지거나 복잡한 제약 조건이 포함되면, 무성의하게 해당 제약을 삭제하거나 구현하기 쉬운 형태로 축소 변형하는 '명세 왜곡(Specification Drift)'을 자주 일으킵니다.

- **필수 속성의 옵셔널화**: 데이터베이스 스키마 상 `NOT NULL`인 필드가 DTO나 타입 정의에서 `optional`(`?`)로 변경되지 않았는가?
- **트랜잭션 및 캐시 정책 생략**: DB 변경 후 Redis 캐시를 이니셜라이즈하거나 트랜잭션 롤백을 처리해야 하는 요구사항이 누락되지 않았는가?
- **반환 데이터 스키마 파괴**: 클라이언트가 기대하는 응답 객체의 중첩 구조(Nested Structure)를 flat하게 펴버리거나 필드명을 임의로 단축하지 않았는가?

#### [실무 예제] 계약 파기 코드 vs 계약 준수 수정 코드

AI가 생성한 결제 요청 처리 코드에서 인터페이스 및 명세 왜곡이 발생한 사례와 이를 보완한 코드입니다.

```typescript
// ❌ AI가 임의로 계약을 변경하고 요구사항을 축소한 코드
// 문제점: tenantId 누락, 필수 인자인 amount가 optional로 변형됨, 응답 DTO 변경
export interface AIOrderRequest {
  orderId: string;
  amount?: number; // 🚨 필수 금액이 옵셔널로 변경됨
  userEmail: string;
}

export async function processOrderAI(req: AIOrderRequest) {
  // 🚨 트랜잭션 처리가 누락되었으며, 결제 실패 시 재고 롤백 불가능 구조
  const order = await db.order.create({
    data: { orderId: req.orderId, amount: req.amount ?? 0 }
  });
  return { success: true, id: order.orderId }; // 🚨 기존 API 계약(APIResponseDTO)과 다름
}

// ----------------------------------------------------------------------

// ✅ 요구사항 계약을 엄격히 준수한 보완 코드
import { z } from 'zod';

export const OrderRequestSchema = z.object({
  tenantId: z.string().uuid(), // Multi-tenant 필수 식별자 유지
  orderId: z.string().min(1),
  amount: z.number().positive(), // positive constraint 명시
  userEmail: z.string().email(),
});

export type OrderRequest = z.infer<typeof OrderRequestSchema>;

export interface OrderResponseDTO {
  success: boolean;
  data: {
    orderId: string;
    processedAt: string;
  };
  error: string | null;
}

export async function processOrderStrict(
  input: unknown
): Promise<OrderResponseDTO> {
  // 1. 입출력 계약 검증 (Type Narrowing & Validation)
  const validatedInput = OrderRequestSchema.parse(input);

  // 2. 명확한 트랜잭션 격리 범위 내 수행
  return await db.$transaction(async (tx) => {
    const order = await tx.order.create({
      data: {
        tenantId: validatedInput.tenantId,
        orderId: validatedInput.orderId,
        amount: validatedInput.amount,
      },
    });

    return {
      success: true,
      data: {
        orderId: order.orderId,
        processedAt: new Date().toISOString(),
      },
      error: null,
    };
  });
}
```

#### 인간 작성 PR vs AI 작성 PR 검토 비교

| 검토 항목 | 사람 개발자의 PR | AI 생성 코드 PR | 주요 점검 요령 |
| :--- | :--- | :--- | :--- |
| **의도 및 맥락** | 작성자에게 질문하여 배경 파악 가능 | 맥락 추론 불가능 (확률적 결과물) | 요구사항 문서와 1:1 대조 필요 |
| **인터페이스 변형** | 기존 스타일을 따르는 경향 강함 | 임의로 인자/타입 구조 변형 심함 | DTO 및 API Schema Diff 우선 검사 |
| **보안 의식** | 알고 있는 보안 관행을 적용함 | 보안 관행을 과감히 생략함 | Sanitization, Authorization 전수 조사 |
| **예외 처리** | 경험에 기반한 엣지 케이스 포함 | 해피 패스 위주의 예외 처리 | 빈 값, DB 에러, Timeout 처리 확인 |

---

### 2단계: 보안 취약점과 권한 경계 검증

인터페이스 체결 상태가 검증되었다면 가장 위험도가 높은 **보안 취약점 및 인가 우회(BOLA/IDOR)** 레이어로 이동해야 합니다. AI는 코드를 빠르게 동작시키기 위해 보안 가이드라인을 의도적으로 우회하는 패턴을 빈번하게 출력합니다.

1. **SQL Injection (CWE-89)**: ORM을 사용할 때조차 복잡한 조건문 작성을 위해 Raw Query(예: `prisma.$queryRawUnsafe`, `sequelize.query`)를 사용하며 문자열 보간(`f"SELECT ... {user_input}"`)을 남발합니다.
2. **깨진 개체 수준 권한 부여 (BOLA - Broken Object Level Authorization)**: API 호출자가 본인의 데이터에만 접근해야 함에도 요청 본문(body)이나 URL 쿼리로 전달받은 `userId`나 `accountId`를 검증 없이 DB 조회 조건으로 직접 사용합니다.
3. **비밀값 및 인증 정보 하드코딩**: Test API Key, JWT Secret Key, AWS Access Key 등을 코드 상단에 문자열 리터럴로 고정해 둡니다.

#### [실무 예제] 보안 취약 코드 (Python/FastAPI) vs 보안 강화 코드

```python
# ❌ AI가 작성한 보안 취약 코드
# 취약점 1: raw SQL에 문자열 포맷팅 사용 (SQL Injection)
# 취약점 2: JWT 토큰의 사용자 식별자가 아닌, 클라이언트가 보낸 user_id를 그대로 적용 (BOLA)
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

router = APIRouter()

@router.get("/user/wallet/ai")
def get_wallet_ai(user_id: str, db_session: Session = Depends(get_db)):
    # 🚨 SQL Injection 취약점 발생
    query = f"SELECT * FROM wallets WHERE owner_id = '{user_id}'"
    result = db_session.execute(query).fetchall()
    return {"wallet": result}

# ----------------------------------------------------------------------

# ✅ 보안 점검을 거친 강화된 코드
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import text
from typing import Dict, Any

router = APIRouter()

@router.get("/user/wallet/secure")
def get_wallet_secure(
    # HTTP Header의 Validated Auth Token에서 안전하게 추출한 current_user 사용
    current_user: Dict[str, Any] = Depends(get_current_authenticated_user),
    db_session: Session = Depends(get_db)
):
    # 1. 인가(Authorization) 경계 검증: 토큰의 sub(subject) 사용
    authenticated_user_id = current_user.get("sub")
    if not authenticated_user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Valid authentication token required."
        )

    # 2. SQL Injection 방지: Parameterized Query 바인딩 필수 적용
    safe_query = text("SELECT id, owner_id, balance, currency FROM wallets WHERE owner_id = :owner_id")
    result = db_session.execute(safe_query, {"owner_id": authenticated_user_id}).mappings().all()

    if not result:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Wallet account not found."
        )

    return {"wallet": result}
```

---

### 3단계: 외부 의존성과 라이브러리 진위 조사

AI 코드 검토의 가장 독특하고도 치명적인 파트는 **패키지 환각(Package Hallucination)**과 **슬롭스쿼팅(Slopsquatting)** 공격 감지입니다.

AI 모델은 자신이 학습한 데이터베이스의 통계적 구조에 기반하여 실제로 존재하지 않는 라이브러리 이름을 생성하거나, 최신 버전에서 이미 제거된(Deprecated/Removed) 메서드를 그럴듯하게 호출합니다.

```
[패키지 환각 및 공격 메커니즘]
AI 모델 프롬프트 입력  ──> 존재하지 않는 패키지 생성 ("express-jwt-checker")
                                     │
공격자가 환각 패키지 감지  ──────────┼──> 악성 코드가 포함된 동명의 패키지를 npm/PyPI에 업로드
                                     │
개발자가 AI 코드를 복사하여 실행 ───> `npm install express-jwt-checker` (악성코드 감염)
```

#### 실무 체크리스트: 의존성 진위 검증 기준
- **존재 여부 검증**: `package.json` 또는 `pyproject.toml`에 추가하라고 제안된 새 패키지가 공식 저장소(npm, PyPI)에 실제로 존재하는지 확인합니다.
- **주간 다운로드 및 유지보수 상태**: 주간 다운로드 수가 현저히 적거나(예: 100회 미만), 최근 릴리스 날짜가 몇 일 전인 신생 패키지라면 악성 패키지(Slopsquatting)일 위험이 매우 높습니다.
- **버전 호환성 확인**: 사용 중인 프레임워크(예: Next.js 14, Django 5.0)의 버전에 존재하는 API 메서드인지 공식 Reference 문서에서 직접 대조합니다.

#### 패키지 환각 위험 모니터링 비교표

| 위험 유형 | 공격/오류 형태 | 피해 및 영향 | 대응 방안 |
| :--- | :--- | :--- | :--- |
| **Slopsquatting** | AI가 지어낸 패키지 이름으로 악성 패키지 등록 | CI/CD 파이프라인 탈취, Secret Key 유출 | 신규 패키지 추가 시 Socket.dev / npm audit 필수 실행 |
| **유령 메서드 (Ghost Method)** | 실제 패키지 내 존재하지 않는 함수 호출 | 런타임 `TypeError: is not a function` 발생 | TypeScript Strict Mode 및 타입 정의(`@types`) 대조 |
| **Deprecated API** | 보안 결함으로 폐기된 구버전 메서드 호출 | 은밀한 보안 구멍 방치 | Linter rule (`eslint-plugin-deprecation`) 적용 |

---

### 4단계: 엣지 케이스와 동시성 로직 추적

AI는 '정상적인 입력 데이터만 들어오는 해피 패스(Happy Path)' 코드를 작성하는 데 뛰어납니다. 그러나 실제 프로덕션 환경에서 장애를 일으키는 주원인은 경계 조건(Edge Case) 미처리 및 동시성 경합(Race Condition)입니다.

- **동시성 처리 결함**: 읽기(Read) 후 수정(Write)하는 구조에서 DB Lock(Pessimistic/Optimistic Lock)이나 Atomic 연산 처리를 생략하여 데이터 불일치가 발생합니다.
- **재시도 및 타임아웃 누수**: 외부 API 호출 시 Timeout을 설정하지 않거나, exponential backoff 없이 무한 `while` 루프로 재시도하여 thread pool 고갈을 초래합니다.
- **Null / Empty Collections 미비**: DB 조회 결과가 빈 배열(`[]`)이거나 `null`일 때 optional chaining 처리나 얼리 리턴(Early Return)이 빠져 있어 런타임 널 포인터 에러가 발생합니다.

#### [실무 예제] 동시성 경합 결함 (Go) vs 원자적 처리 및 Lock 보완 코드

```go
// ❌ AI가 작성한 동시성 결함 코드 (Race Condition 발생)
// 문제점: 포인트 조회와 차감 사이에 다른 요청이 들어올 경우 중복 차감 발생
package main

import (
	"database/sql"
	"errors"
)

func DeductPointsAI(db *sql.DB, userID string, amount int) error {
	var currentBalance int
	// 1. 잔액 조회 (락 없음)
	err := db.QueryRow("SELECT balance FROM users WHERE id = $1", userID).Scan(&currentBalance)
	if err != nil {
		return err
	}

	if currentBalance < amount {
		return errors.New("insufficient funds")
	}

	// 🚨 경합 조건 발생 구간 (Read와 Write 사이에 다른 트랜잭션 침입 가능)
	_, err = db.Exec("UPDATE users SET balance = balance - $1 WHERE id = $2", amount, userID)
	return err
}

// ----------------------------------------------------------------------

// ✅ 동시성 제어 및 엣지 케이스가 보완된 코드
package main

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"
)

var ErrInsufficientBalance = errors.New("insufficient balance or user not found")

func DeductPointsStrict(ctx context.Context, db *sql.DB, userID string, amount int) error {
	if amount <= 0 {
		return fmt.Errorf("invalid deduct amount: %d", amount)
	}

	// 1. 타임아웃 컨텍스트 설정 (최대 3초 대기)
	ctx, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()

	// 2. DB 트랜잭션 시작
	tx, err := db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return err
	}
	defer tx.Rollback() // 에러 발생 시 자동 롤백

	// 3. SELECT ... FOR UPDATE 를 이용한 비관적 락(Pessimistic Lock) 적용
	var currentBalance int
	query := "SELECT balance FROM users WHERE id = $1 FOR UPDATE"
	err = tx.QueryRowContext(ctx, query, userID).Scan(&currentBalance)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return fmt.Errorf("user %s: %w", userID, ErrInsufficientBalance)
		}
		return err
	}

	// 4. 경계 조건 검증
	if currentBalance < amount {
		return fmt.Errorf("current balance %d is less than requested %d: %w", 
			currentBalance, amount, ErrInsufficientBalance)
	}

	// 5. 원자적 업데이트 수행
	updateQuery := "UPDATE users SET balance = balance - $1 WHERE id = $2"
	result, err := tx.ExecContext(ctx, updateQuery, amount, userID)
	if err != nil {
		return err
	}

	rowsAffected, err := result.RowsAffected()
	if err != nil || rowsAffected == 0 {
		return errors.New("failed to update balance, no rows affected")
	}

	// 6. 트랜잭션 커밋
	return tx.Commit()
}
```

---

### 5단계: 테스트 코드 격리와 기만적 모킹 검증

많은 개발자가 AI가 테스트 코드까지 깔끔하게 작성해서 통과시키는 모습(Green Check)을 보고 안심합니다. 그러나 AI가 쓴 테스트 코드는 **"통과하기만을 위해 작성된 기만적 테스트(Deceptive Test)"**인 경우가 상당수입니다.

- **기만적 모킹 (Over-Mocking)**: 정작 검증해야 하는 core business function까지 전부 모킹 처리하여, 구현 로직이 다 틀려도 테스트는 통과하도록 만듭니다.
- **Tautological Assertion (동의어 반복 단언)**: `expect(result).toBeDefined()` 또는 `expect(true).toBe(true)`처럼 실제 값을 검증하지 않는 빈껍데기 단언문을 남발합니다.
- **테스트 간 상태 오염**: 전역 변수나 DB 상태를 `beforeEach` / `afterEach`에서 초기화하지 않아 실행 순서에 따라 테스트 결과가 달라지게 만듭니다.

#### [실무 예제] 기만적 AI 테스트 vs 올바른 검증 테스트 (Jest/TypeScript)

```typescript
// ❌ AI가 작성한 기만적 테스트 코드 (실제 검증 기능 0%)
import { CalculateTax } from './taxService';
import * as dbModule from './db';

jest.mock('./db'); // DB 모듈 전체 모킹

describe('AI Tax Test', () => {
  it('should calculate tax correctly', async () => {
    // 🚨 테스트 대상 내부 구현을 전부 모킹하여 무조건 100을 리턴하게 함
    jest.spyOn(dbModule, 'getUserTaxRate').mockResolvedValue(0.1);
    
    // 🚨 단언문이 지나치게 느슨함. 0이나 잘못된 값이 나와도 에러가 안 나면 통과됨
    const result = await CalculateTax('user-1', 1000);
    expect(result).toBeDefined(); // 😱 실제 산출 금액(100)을 검증하지 않음!
  });
});

// ----------------------------------------------------------------------

// ✅ 테스트 격리와 명확한 단언이 포함된 보완 테스트 코드
import { CalculateTax } from './taxService';
import * as dbModule from './db';

describe('Strict Tax Service Test', () => {
  beforeEach(() => {
    jest.clearAllMocks(); // 모킹 상태 명확히 초기화
  });

  it('정상적인 세율 계산 및 올바른 결과 금액을 단언해야 한다', async () => {
    // 1. 외부 의존성(DB 조회)만 정교하게 Stubbing
    jest.spyOn(dbModule, 'getUserTaxRate').mockResolvedValue(0.15);

    // 2. 실행
    const result = await CalculateTax('user-100', 10000);

    // 3. 경계값 및 산술 결과에 대한 명확한 단언(Strict Assertion)
    expect(dbModule.getUserTaxRate).toHaveBeenCalledWith('user-100');
    expect(dbModule.getUserTaxRate).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      baseAmount: 10000,
      taxAmount: 1500,
      totalAmount: 11500,
    });
  });

  it('세율 데이터가 없는 경우 Fallback 예외를 던져야 한다', async () => {
    jest.spyOn(dbModule, 'getUserTaxRate').mockResolvedValue(null);

    // 4. 실패 케이스(Negative Test) 검증
    await expect(CalculateTax('invalid-user', 10000))
      .rejects.toThrow('User tax rate not found');
  });
});
```

---

## 직접 해보기: 검토 관점을 강제하는 리뷰 루틴

AI 생성 코드를 검토할 때 사람의 감이나 기분에 의존하면 안 됩니다. CI/CD 파이프라인과 로컬 개발 환경에 검토 관점을 자동화하는 시스템 루틴을 구축해야 합니다.

### 1. 보안과 의존성을 잡아내는 정적 분석 스크립트

커밋 전 또는 PR 제출 단계에서 정적 분석 스크립트와 보안 툴을 이중으로 강제 적용합니다.

```json
{
  "name": "ai-code-defense-routine",
  "version": "1.0.0",
  "scripts": {
    "lint:strict": "eslint . --ext .ts,.tsx --max-warnings=0",
    "security:secrets": "gitleaks detect --source=. --verbose",
    "security:deps": "socket scan",
    "test:mutation": "stryker run",
    "pre-commit-check": "npm run lint:strict && npm run security:secrets && npm run security:deps"
  },
  "devDependencies": {
    "@stryker-mutator/core": "^8.2.0",
    "@typescript-eslint/eslint-plugin": "^7.0.0",
    "eslint": "^8.56.0"
  }
}
```

#### Git Pre-commit Hook 설정 (`.husky/pre-commit`)

```bash
#!/bin/sh
. "$(dirname "$0")/_/husky.sh"

echo "🔍 AI 생성 코드 안전성 검사를 시작합니다..."

# 1. 시크릿 키 하드코딩 여부 검사
gitleaks detect --staged --quiet
if [ $? -ne 0 ]; then
  echo "❌ Error: 하드코딩된 API Key 또는 비밀값이 발견되었습니다."
  exit 1
fi

# 2. Strict Linting 실행
npm run lint:strict
if [ $? -ne 0 ]; then
  echo "❌ Error: Lint 경고가 존재합니다. AI 코드를 정돈하세요."
  exit 1
fi

echo "✅ 모든 pre-commit 보안 검사를 통과했습니다."
```

---

### 2. 리뷰 전용 프롬프트로 셀프 감사 수행

코드를 생성할 때 사용한 대화 세션에서 리뷰를 요청하면, LLM은 자아 긍정 편향(Self-Confirmation Bias) 때문에 본인의 오류를 찾아내지 못합니다. 

반드시 **새로운 대화 세션**을 열고 '비판자(Critic) 페르소나'를 부여하는 프롬프트를 실행해야 합니다.

#### [실무 프롬프트 Template]

```markdown
[System Instruction]
너는 15년 차 시니어 백엔드 아키텍트이자 OWASP 보안 감사관이다.
아래 코드는 초급 개발자(또는 AI)가 생성한 코드다. 
코드에 대한 칭찬이나 일반적인 설명은 전면 생략하라. 오직 기술적 결함, 보안 취약점, 런타임 에러 가능성만 지적하라.

[검토 기준]
1. existence check: 실제 존재하지 않는 함수나 라이브러리 호출 여부
2. Security: BOLA/IDOR 취약점, SQL Injection, Parameter Sanitization 누락
3. Concurrency: Transaction 범위 오류, Race Condition 가능성
4. Exception Handling: NullPointerException, Unhandled Promise Rejection, Timeout 누락

[검토 대상 코드]
```

#### 실제 비판자 프롬프트 실행 결과 예시 Output

```markdown
🚨 [보안 지적] Line 14: req.body.userId를 DB 조회 키로 직접 사용했습니다. BOLA 취약점 발생. JWT 세션 객체의 sub 필드로 교체하세요.
🚨 [동시성 지적] Line 28: balance 확인 후 update 사이에 DB Lock이 없습니다. SELECT ... FOR UPDATE를 적용하거나 Atomic Decrement 쿼리로 변경하세요.
🚨 [런타임 지적] Line 42: JSON.parse() 호출에 try-catch 감싸기가 빠져 있습니다. 잘못된 문자열 입력 시 서버 프로세스가 다운됩니다.
```

![전통적 코드 리뷰 방식과 AI 생성 코드 전용 리뷰 방식 비교](./images/AI/code-review-workflow-for-ai-generated-code-2.png)

---

## 여기서 많이 막힌다

AI 코드를 검토할 때 개발자들이 흔히 빠지는 세 가지 심리적·기술적 함정(Pitfall)입니다.

### 1. 문체적 유려함에 속아 넘어가는 인지적 편향 (Fluency Bias)

AI 코드는 깔끔한 변수명, 디자인 패턴(Factory, Strategy 등)의 과도한 사용, 현란한 주석 덕분에 대단히 훌륭해 보입니다. 이를 **유연성 편향(Fluency Bias)** 또는 코드 후광 효과(Halo Effect)라 부릅니다.

#### [함정 사례] 디자인 패턴 뒤에 숨겨진 연산 오류

```typescript
// 겉보기에 완벽한 디자인 패턴 적용 코드
abstract class PaymentProcessor {
  abstract calculateTotal(price: number, taxRate: number): number;
}

export class OrderPaymentProcessor extends PaymentProcessor {
  /**
   * 결제 총액을 계산하는 메서드
   * @param price 상품 원가
   * @param taxRate 세율
   */
  public calculateTotal(price: number, taxRate: number): number {
    // 🚨 겉모습은 깔끔하지만 정밀도 문제(Floating Point Precision Error) 미처리
    // 예: price 19.99, taxRate 0.05 인 경우 20.989499999999998 반환
    return price + (price * taxRate);
  }
}
```

디자인 패턴이나 코어 구조가 아무리 수려해도, 부동소수점 오차 처리(`BigInt`나 `decimal.js` 미사용) 같은 근본적인 부수 효과를 점검하지 않으면 프로덕션에서 즉시 계산 장애가 발생합니다.

---

### 2. 유령 함수와 비동기 누수

JavaScript/TypeScript ecosystem이나 Python asyncio 환경에서 AI는 동기/비동기 API의 시그니처를 뒤섞어 놓는 실수를 자주 저지릅니다.

#### [함정 사례] Node.js 비동기 누수 및 유령 처리

```javascript
// ❌ AI가 생성한 비동기 처리 누수 코드
const fs = require('fs');
const express = require('express');
const app = express();

app.get('/logs', async (req, res) => {
  // 🚨 문제점 1: fs.readFile은 Callback 방식인데 await를 붙임 (Promises API 미사용)
  // 🚨 문제점 2: Unhandled Promise Rejection으로 에러 발생 시 res.send 미호출 (클라이언트 무한 대기)
  const data = await fs.readFile('/var/log/app.log', 'utf8'); 
  res.json({ log: data });
});
```

`fs.promises.readFile`을 써야 하는 자리에 동기/콜백 메서드 `fs.readFile`에 `await`를 붙여놓아도 TypeScript 컴파일러 설정(`target` 및 `lib`)에 따라 에러로 잡히지 않고 넘어가는 유령 비동기 코드가 발생합니다.

---

### 3. 통과만 하는 테스트 코드의 맹신

AI에게 테스트 작성을 맡기면, 실패해야 마땅한 테스트 상황을 아예 구성하지 않고 성공 케이스만 작성합니다.

이를 파악하기 위한 가장 확실한 방법은 **돌연변이 테스트(Mutation Testing)** 도구를 도입하는 것입니다. 돌연변이 테스트는 원본 소스 코드의 연산자(`+`를 `-`로, `>`를 `<`로)를 고의로 왜곡한 '돌연변이(Mutant)'를 생성한 뒤 테스트를 실행합니다.

```
[Mutation Testing 검증 메커니즘]
원본 코드 (x > 0)    ──>  테스트 실행  ──>  [PASS]
                                                
돌연변이 생성 (x < 0) ──>  테스트 실행  ──>  [PASS] 🚨 (경고: 테스트가 코드 변경을 감지 못함! Mutant Survived)
                                       ──>  [FAIL] ✅ (정상: 테스트가 결함을 잡아냄! Mutant Killed)
```

AI가 만든 테스트 코드는 돌연변이를 살려두는(Mutant Survived) 비율이 매우 높습니다. 단언문(`expect`)을 고의로 엉뚱한 값으로 수정했을 때 테스트 패널에 빨간 불이 들어오지 않는다면, 그 테스트 코드는 즉시 폐기해야 합니다.

---

## 정리

AI의 도입으로 코드를 작성하는 타자 속도(Typing Speed)의 가치는 급격히 하락했습니다. 현시대 엔지니어의 진짜 경쟁력은 **"남이(또는 AI가) 쏟아낸 코드의 허점을 빠르게 타격하고 바로잡는 검토 능력"**에 있습니다.

```
+-----------------------------------------------------------------------+
|                       AI 코드 리뷰 핵심 원칙                             |
+-----------------------------------------------------------------------+
| 1. 하향식(Top-Down) 검토 순서를 준수한다.                               |
|    - 명세/계약 ──> 보안/권한 ──> 의존성 ──> 동시성/엣지 ──> 테스트          |
| 2. 보안과 의존성은 "Zero Trust" 관점으로 임한다.                          |
|    - 패키지 이름과 호출 함수는 공식 문서와 npm/PyPI 저장소에서 대조한다. |
| 3. 테스트 코드는 먼저 깨뜨려 본다.                                      |
|    - Assertions를 고의로 틀리게 변경해 보거나 Mutation Test를 돌린다.   |
+-----------------------------------------------------------------------+
```

### 권장 리뷰 시간 배분 비율
- **계약 및 보안 검증**: 전체 검토 시간의 50%
- **동시성 및 엣지 케이스 점검**: 30%
- **테스트 코드 신뢰성 검증**: 20%

---

## 참고 자료
- [OWASP Top 10 API Security Risks (2023)](https://owasp.org/www-project-api-security/)
- [OWASP Top 10 for Large Language Model Applications](https://owasp.org/www-project-top-10-for-large-language-model-applications/)
- [TypeScript Handbook: Narrowing & Type Guards](https://www.typescriptlang.org/docs/handbook/2/narrowing.html)
- [Socket.dev: Package Hallucinations in AI Supply Chain](https://socket.dev)
- [Stryker Mutator: Mutation Testing Framework](https://stryker-mutator.io/)
