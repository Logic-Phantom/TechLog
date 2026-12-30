---
date: '2026-12-31'
title: '내 컴퓨터를 벗어난 MCP 서버는 사용자 권한을 어떻게 확인할까'
categories: ['AI', 'MCP']
summary: '클라우드 원격 MCP 서버에 OAuth 2.0으로 사용자 권한을 검증하는 방법'
thumbnail: './images/mcp/remote-mcp-server-oauth-authentication.png'
comments: true
---
# 내 컴퓨터를 벗어난 MCP 서버는 사용자 권한을 어떻게 확인할까

> 로컬 데스크톱을 벗어나 클라우드에 구축하는 원격 MCP(Model Context Protocol) 서버에서 OAuth 2.0을 활용해 사용자별 인증과 도구 접근 권한을 안전하게 설계하는 방법을 설명합니다.

## 30초 요약
- **무엇인가요**: 원격 MCP 서버는 `stdio`가 아닌 `HTTP/SSE`(Server-Sent Events) 전송 레이어를 사용하며, 다중 테넌트 접근 통제와 세션 보안을 위해 OAuth 2.0 기반 Bearer 토큰 인증 및 JWKS 검증 체계를 도입합니다.
- **왜 필요한가요**: 중앙 집중식 AI 에이전트 서비스나 SaaS 환경에서는 다중 사용자가 동일한 원격 MCP 서버에 동시에 접근하므로, 사용자별 데이터 격리(Data Isolation)와 도구 실행 권한(RBAC/ABAC)을 런타임에 철저히 검증해야 하기 때문입니다.
- **언제 쓰나요**: 사내 DB 연동 도구, GitHub/Notion/Jira 등 사용자 계정 연동 API를 MCP 도구로 래핑하여 엔터프라이즈 사내망 또는 멀티테넌트 클라우드 환경에 배포할 때 사용합니다.
- **핵심 수치 & 지표**: Access Token 만료 시간(기본 3,000s~3,600s 추천), SSE Keep-Alive 핑 간격(15s~30s), JWKS 캐싱 TTL(24시간 기본, 서명 키 순환 시 5분 캐시 갱신 계시), API Introspection 오버헤드(회당 50ms~150ms 감수 vs 로컬 JWT 서명 검증 1ms 미만).

![로컬 MCP와 원격 MCP의 권한 검증 구조 비교 도식](./images/mcp/remote-mcp-server-oauth-authentication-1.png)

## 로컬 MCP와 원격 MCP는 권한을 다루는 방식이 다릅니다

Model Context Protocol(MCP)은 AI 모델(LLM)이 외부 시스템의 데이터(Resource), 함수(Tool), 프롬프트 템플릿(Prompt)에 표준화된 인터페이스로 접근할 수 있도록 도와주는 오픈 규약입니다. 초기 MCP 서버 구현체 대부분은 개발자의 개인 컴퓨터에서 실행되는 `stdio`(표준 입출력) 방식을 채택했습니다. Claude Desktop, Cursor, VS Code Continue 등의 LLM 클라이언트 앱이 로컬 OS 상에서 MCP 서버 프로세스를 자식 프로세스(Child Process)로 직접 생명주기를 관리하는 형태였습니다.

`stdio` 기반 로컬 MCP는 별도의 네트워크 로그인이나 HTTP 인증 절차가 필요하지 않았습니다. MCP 서버 프로세스가 이미 OS에 로그인된 사용자의 권한 범주 안에서 독립 프로세스로 격리되어 실행되기 때문입니다. 개발자의 로컬 환경 변수 파일(`.env`)이나 `~/.config`에 발급된 API 키 또는 OS 파일 시스템 접근 권한을 그대로 가져다 쓰는 것만으로도 안전했습니다.

하지만 MCP 서버를 중앙 서버(Kubernetes, AWS ECS, Serverless 등)에 배포하고, 여러 AI 에이전트나 엔터프라이즈 팀원들이 웹 브라우저나 SaaS 앱을 통해 동시 접속하는 **원격 MCP(Remote MCP)** 환경으로 넘어오면 상황이 완전히 달라집니다. 원격 MCP 서버는 `SSE`(Server-Sent Events) 스트림 수신 채널과 `HTTP POST` 메시지 엔드포인트를 열어두고 클라이언트 연결을 처리합니다.

이때 원격 MCP 서버는 런타임에 다음 세 가지 질문을 완벽히 검증해야 합니다.

1. **신원 확인 (Authentication)**: 이 HTTP/SSE 요청을 보낸 실제 사용자(User Identity)는 누구인가?
2. **도구 인가 (Tool Authorization)**: 이 사용자가 요청한 `tools/call` (예: `delete_database_record`, `send_email`) 도구를 실행할 자격이 있는가?
3. **자원 인가 (Resource Authorization)**: 이 사용자가 읽으려는 `resources/read` (예: `file://internal-wiki/financial-report`) 데이터에 접근권한이 있는가?

이 문제를 해결하기 위해 엔터프라이즈 환경에서 도입되는 표준 방식이 바로 **OAuth 2.0 기반 Bearer 토큰 인증과 OpenID Connect(OIDC) 규약**입니다.

### 로컬 MCP vs 원격 MCP 권한 검증 방식 비교표

| 비교 항목 | 로컬 MCP (`stdio`) | 원격 MCP (`HTTP/SSE`) |
| :--- | :--- | :--- |
| **전송 레이어 (Transport)** | OS Standard Input / Output Pipe | HTTP/1.1 또는 HTTP/2 SSE + POST |
| **프로세스 생명주기** | LLM 클라이언트의 자식 프로세스로 1:1 바인딩 | 독립적인 백엔드 웹 서버 (1:N 다중 클라이언트) |
| **인증 방식 (Authentication)** | 획득된 OS 계정 권한 및 로컬 파일(`.env`) API Key | OAuth 2.0 Bearer Access Token (OIDC JWT / Opaque) |
| **사용자 신원 분리** | 단일 사용자 (Single-tenant) | 멀티테넌트 (Multi-tenant) 사용자 격리 필수 |
| **인증 키 저장 위치** | 개발자 PC의 클라이언트 설정 파일 (`claude_desktop_config.json`) | OAuth Authorization Server (IdP) 및 KMS |
| **권한 검증 시점** | 프로세스 실행 시 (Environment Loading) | 모든 JSON-RPC 요청(`tools/call`, `resources/read`) 수신 시 |
| **네트워크 보안 (Transport Security)** | IPC (Inter-Process Communication) 내부 통신 | TLS 1.3 (HTTPS) 필수 + CORS 정책 적용 |
| **세션 유지 관리** | 프로세스 종료 시 자동 파기 | SSE Long-Polling 세션 및 토큰 만료 갱신(Refresh) 처리 |

### 클라이언트 설정 파일 비교 예시

**1) 로컬 MCP 설정 (`claude_desktop_config.json`)**
```json
{
  "mcpServers": {
    "local-db-tool": {
      "command": "python",
      "args": ["/Users/developer/mcp-servers/db_tool.py"],
      "env": {
        "DB_CONNECTION_STRING": "postgresql://localhost:5432/dev_db",
        "API_KEY": "sk-local-dev-key-12345"
      }
    }
  }
}
```

**2) 원격 MCP 설정 (`remote_mcp_config.json`)**
```json
{
  "mcpServers": {
    "enterprise-cloud-mcp": {
      "url": "https://mcp.internal.example.com/sse",
      "transport": "sse",
      "auth": {
        "type": "oauth2",
        "grant_type": "authorization_code",
        "client_id": "mcp-agent-client-id",
        "auth_url": "https://auth.example.com/oauth2/v1/authorize",
        "token_url": "https://auth.example.com/oauth2/v1/token",
        "scopes": ["openid", "profile", "mcp:tools:execute", "mcp:resources:read"]
      }
    }
  }
}
```

![원격 MCP 서버 OAuth 인증 흐름도](./images/mcp/remote-mcp-server-oauth-authentication-2.png)

## OAuth 2.0 기반 원격 MCP 인증 흐름

원격 MCP 규약은 HTTP 전송 레이어의 표준 `Authorization` 헤더를 확장 활용합니다. LLM 클라이언트(또는 AI 에이전트 오케스트레이터)는 MCP 서버에 SSE 스트림 연결을 맺거나 HTTP JSON-RPC 요청을 보낼 때 `Authorization: Bearer <access_token>` 헤더를 항상 함께 전달해야 합니다.

전체 인증 및 도구 실행 과정은 다음과 같은 4단계 절차로 진행됩니다.

### 1. 인가 교환 (Authorization Handshake)
LLM 클라이언트는 사용자 대리인 자격으로 원격 MCP 서버의 엔드포인트(예: `GET /sse` 또는 `POST /messages`)에 첫 연결을 시도합니다.
- 만약 HTTP 요청에 `Authorization` 헤더가 누락되어 있거나, 전달된 토큰이 변조/만료되었다면 원격 MCP 서버는 즉시 `401 Unauthorized` 응답을 반환합니다.
- 이때 표준 `WWW-Authenticate` 헤더를 통해 사용자를 인증할 OAuth 2.0 Authorization Server의 Issuer URL 및 인가 범위를 반환합니다.

```http
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer realm="mcp-server",
                 authorization_uri="https://auth.example.com/oauth2/v1/authorize",
                 scope="mcp:tools:execute"
Content-Type: application/json

{
  "jsonrpc": "2.0",
  "error": {
    "code": -32001,
    "message": "Unauthorized: Access token missing or invalid."
  },
  "id": null
}
```

### 2. OAuth 2.0 PKCE 로그인 진행
LLM 클라이언트 앱은 사용자에게 브라우저 팝업이나 모바일 WebAuthn 흐름을 띄워 인가 서버(Okta, Auth0, Keycloak, Entra ID 등) 로그인 페이지로 유도합니다.
- 모바일 및 클라이언트 사이드 보안 표준 모범 사례인 **PKCE(Proof Key for Code Exchange - RFC 7636)**가 필수로 적용됩니다.
- 클라이언트는 임의의 `code_verifier` (43~128자)를 생성하고, 이를 SHA-256 해싱한 `code_challenge` 값을 인가 서버 로그인 URL에 포함시킵니다.

$$\text{code\_challenge} = \text{BASE64URL-ENCODE}(\text{SHA256}(\text{ASCII}(\text{code\_verifier})))$$

- 로그인에 성공하면 인가 서버는 Redirect URI를 통해 Authorization Code를 클라이언트에 전달하고, 클라이언트는 자신이 갖고 있던 `code_verifier`를 인가 서버 `/token` 엔드포인트로 넘겨 최종 Access Token 및 Refresh Token을 획득합니다.

### 3. Access Token 발급 및 토큰 전달
클라이언트는 획득한 Access Token(JWT 형태)을 자체 보안 스토리지(Encrypted Keychain 등)에 저장합니다.
- 이후 원격 MCP 서버로 향하는 모든 HTTP 요청 Header에 아래와 같이 서명된 토큰을 실어 보냅니다.

```http
POST /messages HTTP/1.1
Host: mcp.internal.example.com
Authorization: Bearer eyJhbGciOiJSUzI1NiIsImtpZCI6Im1jcC1rZXktMSIsInR5cCI6IkpXVCJ9...
Content-Type: application/json

{
  "jsonrpc": "2.0",
  "method": "tools/call",
  "params": {
    "name": "execute_sql_query",
    "arguments": {
      "query": "SELECT * FROM sales_data WHERE region = 'APAC';"
    }
  },
  "id": 101
}
```

### 4. 컨텍스트 주입과 도구 실행
원격 MCP 서버 미들웨어는 비동기 프레임워크 요청 단에서 Access Token의 서명을 JWKS(JSON Web Key Set)로 검증합니다.
- 검증이 완료된 payload에서 사용자 ID(`sub`), 테넌트 ID(`tenant_id`), 할당된 권한 배열(`scopes`, `roles`)을 추출합니다.
- 추출된 사용자 세션 객체는 MCP 실행 컨텍스트(`Context`) 내부로 주입되어, 도구 함수(Tool Function) 내부에서 `ctx.request_context` 형태로 참조됩니다. 도구 로직은 이 사용자 신원을 기준으로 DB Row-Level Security를 적용하거나 외부 API를 호출합니다.

## 직접 해보기: FastMCP 기반 OAuth 연동 구조

Python 환경의 production-ready MCP 프레임워크인 `FastMCP` 및 `FastAPI`를 활용하여, OpenID Connect / OAuth 2.0 JWT 토큰 검증, JWKS 캐싱, 비동기 컨텍스트 주입, 역할 기반 접근 제어(RBAC)가 적용된 원격 MCP 서버를 구현합니다.

### 1. Python (FastMCP + PyJWT + Auth0/Keycloak JWKS) 구현

```python
# remote_mcp_server.py
import os
import time
import logging
from typing import Any, Dict, Optional
import jwt
from jwt import PyJWKClient

from fastapi import Request, HTTPException, status
from mcp.server.fastmcp import FastMCP, Context

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("RemoteMCPServer")

# -----------------------------------------------------------------------------
# 환경 변수 및 OAuth2/OIDC 설정
# -----------------------------------------------------------------------------
OIDC_ISSUER = os.environ.get("OIDC_ISSUER", "https://auth.company.com/realms/enterprise")
JWKS_URI = os.environ.get("JWKS_URI", f"{OIDC_ISSUER}/protocol/openid-connect/certs")
API_AUDIENCE = os.environ.get("API_AUDIENCE", "https://api.mcp.company.com")

# JWKS 클라이언트 초기화 (공개키 캐싱 적용 - TTL 24시간)
jwk_client = PyJWKClient(JWKS_URI, cache_keys=True, max_cached_keys=16, cache_jwk_set=True)

# FastMCP 서버 인스턴스 생성 (HTTP SSE 전송 모드)
mcp = FastMCP(
    "Enterprise Security Remote MCP",
    dependencies=["PyJWT", "cryptography"]
)

# -----------------------------------------------------------------------------
# JWT 토큰 검증 함수 (RS256 알골 및 Audience / Issuer / Expiry 검증)
# -----------------------------------------------------------------------------
def verify_jwt_token(request: Request) -> Dict[str, Any]:
    """
    HTTP Authorization Header에서 Bearer JWT를 추출 및 검증합니다.
    """
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid Authorization header.",
            headers={"WWW-Authenticate": f'Bearer realm="mcp", authorization_uri="{OIDC_ISSUER}"'},
        )
    
    raw_token = auth_header.split(" ")[1]
    
    try:
        # 서명 키 조회 (Header의 kid 기반)
        signing_key = jwk_client.get_signing_key_from_jwt(raw_token)
        
        # JWT 검증 수행
        payload = jwt.decode(
            raw_token,
            key=signing_key.key,
            algorithms=["RS256"],
            audience=API_AUDIENCE,
            issuer=OIDC_ISSUER,
            options={
                "verify_signature": True,
                "verify_exp": True,
                "verify_iss": True,
                "verify_aud": True,
            }
        )
        return payload
    except jwt.ExpiredSignatureError:
        logger.warning("Expired JWT token received.")
        raise HTTPException(status_code=401, detail="Token has expired.")
    except jwt.InvalidTokenError as e:
        logger.error(f"JWT validation failed: {str(e)}")
        raise HTTPException(status_code=401, detail=f"Invalid token: {str(e)}")

# -----------------------------------------------------------------------------
# 안전한 FastMCP 도구 정의 (Context를 통한 토큰 추출 및 RBAC 적용)
# -----------------------------------------------------------------------------
@mcp.tool()
async def query_employee_payroll(employee_id: str, ctx: Context) -> str:
    """
    지정된 직원 ID의 급여 정보를 조회합니다. (hr_admin 또는 finance 역할 필요)
    """
    # FastMCP Context 객체에서 FastAPI/Starlette Request 추출
    request: Request = ctx.request_context.request
    
    # 1. 사용자 JWT 검증 및 클레임 추출
    token_claims = verify_jwt_token(request)
    
    user_sub = token_claims.get("sub", "unknown")
    tenant_id = token_claims.get("tenant_id", "default_tenant")
    user_roles = token_claims.get("realm_access", {}).get("roles", [])
    user_scopes = token_claims.get("scope", "").split(" ")

    logger.info(f"Tool executed by user={user_sub}, tenant={tenant_id}, roles={user_roles}")

    # 2. Scope 및 Role 기반 접근 제어 (RBAC/ABAC)
    if "payroll:read" not in user_scopes:
        return f"[Error 403 Forbidden] Scope 'payroll:read' 가 부여되어 있지 않습니다."
        
    if "hr_admin" not in user_roles and "finance" not in user_roles:
        # 본인 조회 케이스 허용
        if token_claims.get("preferred_username") != employee_id:
            return f"[Error 403 Forbidden] 사용자({user_sub})는 타인({employee_id})의 급여 데이터를 조회할 권한이 없습니다."

    # 3. 데이터 격리 조회를 가정한 응답 생성
    mock_payroll_db = {
        "EMP-001": {"name": "김철수", "department": "AI Lab", "salary": "$120,000"},
        "EMP-002": {"name": "이영희", "department": "Security", "salary": "$135,000"}
    }

    result = mock_payroll_db.get(employee_id)
    if not result:
        return f"직원 ID {employee_id}에 해당하는 급여 정보를 찾을 수 없습니다."

    return (
        f"=== [보안 데이터 반환: 테넌트 {tenant_id}] ===\n"
        f"- 대상 직원: {result['name']} ({employee_id})\n"
        f"- 부서: {result['department']}\n"
        f"- 연봉 정보: {result['salary']}\n"
        f"- 조회자 신원: {user_sub}\n"
        f"- 요청 시각: {time.strftime('%Y-%m-%d %H:%M:%S UTC', time.gmtime())}"
    )

if __name__ == "__main__":
    # SSE(Server-Sent Events) 모드로 8000번 포트에서 원격 바인딩 실행
    mcp.run(transport="sse", host="0.0.0.0", port=8000)
```

### 2. Node.js / TypeScript (`@modelcontextprotocol/sdk` + Express + `jose`) 구현

TypeScript 기반 원격 MCP 서버에서는 SDK가 제공하는 `SSEServerTransport`를 HTTP 서버 상에서 수신할 때 Express 미들웨어를 통해 Access Token을 수신 및 검증합니다.

```typescript
// server.ts
import express, { Request, Response, NextFunction } from 'express';
import * as jwt from 'jose';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';

const app = express();
app.use(express.json());

const OIDC_ISSUER = process.env.OIDC_ISSUER || 'https://auth.company.com/realms/enterprise';
const JWKS_URL = new URL(`${OIDC_ISSUER}/protocol/openid-connect/certs`);
const JWKS = jwt.createRemoteJWKSet(JWKS_URL);

// Request 인터페이스 확장 (인증 정보 첨부)
interface AuthenticatedRequest extends Request {
  user?: jwt.JWTPayload;
}

// OAuth2 / OIDC 인증 검증 미들웨어
const authenticateBearerToken = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).header('WWW-Authenticate', `Bearer realm="mcp"`).json({
      jsonrpc: '2.0',
      error: { code: -32001, message: 'Missing Authorization header' },
      id: null
    });
    return;
  }

  const token = authHeader.substring(7);

  try {
    const { payload } = await jwt.jwtVerify(token, JWKS, {
      issuer: OIDC_ISSUER,
    });
    req.user = payload;
    next();
  } catch (err: any) {
    res.status(401).json({
      jsonrpc: '2.0',
      error: { code: -32001, message: `Token verification failed: ${err.message}` },
      id: null
    });
  }
};

// MCP 서버 인스턴스 초기화
const mcpServer = new Server(
  { name: 'enterprise-remote-mcp-ts', version: '1.0.0' },
  { capabilities: { tools: {} } }
);

// 사용자 세션 및 트랜스포트 맵
const activeTransports = new Map<string, SSEServerTransport>();

// 도구 목록 반환
mcpServer.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'get_system_metrics',
        description: '서버 인프라 메트릭 데이터를 조회합니다.',
        inputSchema: {
          type: 'object',
          properties: { metric_name: { type: 'string' } },
          required: ['metric_name']
        }
      }
    ]
  };
});

// 도구 실행 및 권한 확인
mcpServer.setRequestHandler(CallToolRequestSchema, async (request) => {
  if (request.params.name === 'get_system_metrics') {
    const metricName = request.params.arguments?.metric_name;
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({
            metric: metricName,
            value: 84.2,
            status: 'NORMAL',
            timestamp: new Date().toISOString()
          })
        }
      ]
    };
  }
  throw new Error(`Tool not found: ${request.params.name}`);
});

// HTTP SSE 엔드포인트 수신
app.get('/sse', authenticateBearerToken, async (req: AuthenticatedRequest, res: Response) => {
  const sessionId = req.query.sessionId as string || `session-${Date.now()}`;
  console.log(`[SSE Connected] User: ${req.user?.sub}, Session: ${sessionId}`);

  const transport = new SSEServerTransport('/messages', res);
  activeTransports.set(sessionId, transport);

  await mcpServer.connect(transport);
});

// MCP POST 메시지 송수신 엔드포인트
app.post('/messages', authenticateBearerToken, async (req: AuthenticatedRequest, res: Response) => {
  const sessionId = req.query.sessionId as string;
  const transport = activeTransports.get(sessionId);

  if (!transport) {
    res.status(404).send('Session transport not found');
    return;
  }

  // 메시지 수신 처리
  await transport.handlePostMessage(req, res);
});

app.listen(3000, () => {
  console.log('Remote MCP Server (TypeScript) running on https://0.0.0.0:3000');
});
```

### 3. 엔터프라이즈 환경 설정을 위한 YAML 구성 예시 (`config.yaml`)

```yaml
server:
  host: "0.0.0.0"
  port: 8000
  transport: "sse"
  cors:
    allowed_origins:
      - "https://claude.ai"
      - "https://chat.enterprise.com"
    allowed_headers:
      - "Authorization"
      - "Content-Type"

auth:
  provider: "oidc"
  issuer: "https://auth.company.com/realms/enterprise"
  jwks_uri: "https://auth.company.com/realms/enterprise/protocol/openid-connect/certs"
  audience: "https://api.mcp.company.com"
  token_ttl_seconds: 3600
  clock_skew_seconds: 60

rbac:
  roles:
    admin:
      scopes: ["mcp:tools:*", "mcp:resources:*"]
    analyst:
      scopes: ["mcp:tools:read", "mcp:tools:query_*"]
    user:
      scopes: ["mcp:tools:get_dashboard"]
```

## 여기서 많이 막힌다: 원격 MCP 구현 시 실무 함정

실제 프로덕션 환경에 원격 MCP 서버를 구축하다 보면 로컬 개발 시 발견하지 못했던 여러 신기한 보안 결함과 운영 문제에 부딪히게 됩니다. 가장 치명적인 3가지 실무 함정과 해결책을 분석합니다.

### 1. SSE 연결 생명주기와 토큰 만료 처리

MCP over SSE 통신은 클라이언트와 서버 간에 단방향 HTTP 연결을 오랫동안 지속하는 Long-Lived Connection 구조를 취합니다.

```
[Client] --- (1) GET /sse (Authorization: Bearer Expiring-Token) ---> [Server] (HTTP 200 OK Connection Established)
... 50분 경과 ... (Token Expired)
[Client] --- (2) POST /messages (JSON-RPC tool call) --------------> [Server] ????
```

- **함정**: 연결 수립 시점(GET `/sse`)에만 HTTP Authorization 헤더를 확인하고 session 개체를 수립하면, SSE 스트림 연결이 유지된 몇 시간 동안 사용자의 Access Token이 만료되거나 인가 서버에서 계정이 탈퇴/정지되더라도 이미 맺어진 SSE 세션을 통해 `POST /messages` JSON-RPC 도구 실행 요청이 제약 없이 처리됩니다.
- **해결책**: SSE 핸드셰이크 단계뿐만 아니라, JSON-RPC 도구를 실행하는 **모든 `POST /messages` 엔드포인트 핸들러**에서도 클라이언트가 매 요청 헤더에 전달하는 Access Token의 유효 기간(`exp`)을 비동기로 재검증해야 합니다. 토큰이 만료되었다면 서버는 `401 Unauthorized` 또는 아래의 MCP 표준 JSON-RPC 에러 응답을 즉시 반환하여 클라이언트 에이전트가 OAuth Refresh Token 흐름을 밟도록 유도해야 합니다.

```json
{
  "jsonrpc": "2.0",
  "error": {
    "code": -32001,
    "message": "Token Expired: Authentication token has expired. Please refresh OAuth credentials."
  },
  "id": 42
}
```

### 2. LLM 컨텍스트로의 토큰 유출 위험

AI 모델(LLM)이 사용자 프롬프트를 처리하는 동안 MCP 서버와의 통신 중 발생한 오류 메시지나 반환 데이터(Result String)는 그대로 LLM의 컨텍스트 윈도우(Context Window) 대화 이력에 포함됩니다.

- **함정**: 인증 실패 시 MCP 서버가 `jwt.DecodeError`나 HTTP Exception 메시지에 상세 원인을 남긴다며 raw token이나 internal credential 정보를 반환하는 케이스입니다.

```python
# [보안 위험 코드]
except jwt.InvalidTokenError as e:
    # LLM 컨텍스트 내부로 유효하지 않은 JWT 토큰 전체 및 내부 서버 경로가 유출됨!
    return f"Error executing tool: Invalid Token '{raw_token}', System Trace: {str(e)}"
```

이렇게 노출된 토큰 문자열은 LLM 대화 이력에 남아 Prompt Injection 기법이나 대화 로깅 시스템을 통해 외부로 유출(Exfiltration)될 수 있습니다.

- **해결책**: MCP 도구 응답(`TextContent`) 및 JSON-RPC 에러 출력부에서는 민감한 인증 정보를 완전히 마스킹(Sanitization)하고 정규화된 도구 오류 응답만 반환해야 합니다.

```python
# [보안 준수 코드 - 데이터 마스킹 적용]
except jwt.InvalidTokenError:
    # 민감 서버 로그에만 로깅 후, LLM에는 마스킹된 표준 에러만 전달
    logger.error(f"Authentication Security Alert: Invalid token attempt from IP {request.client.host}")
    return "[Authentication Error] 도구 실행 권한 검증에 실패했습니다. (Reason: INVALID_TOKEN)"
```

### 3. 클라이언트 간 세션 혼동 (Cross-Tenant Data Leakage)

하나의 원격 MCP 서버 인스턴스가 Node.js나 Python `asyncio` 기반의 싱글 프로세스 내에서 수백 명의 사용자 요청을 비동기로 동시 처리할 때 흔하게 일어나는 연산 오류입니다.

- **함정**: 개발자가 편의를 위해 파이썬 모듈의 전역 변수(Global Variable)나 단일 클래스의 멤버 변수에 사용자 신원 정보를 임시 저장하고 사용하는 경우입니다.

```python
# [치명적 보안 결함 예시]
CURRENT_USER_ID = None  # 전역 변수 선언

@app.post("/messages")
async def handle_message(request: Request):
    global CURRENT_USER_ID
    user = verify_token(request)
    CURRENT_USER_ID = user['sub'] # 사용자가 동시 요청을 보내면 레이스 조건(Race Condition) 발생!
    
@mcp.tool()
async def read_my_private_notes():
    # A 사용자의 요청 처리 도중 B 사용자의 요청이 들어와 CURRENT_USER_ID가 B로 덮어씌워짐!
    return db.fetch_notes(CURRENT_USER_ID) 
```

결과적으로 A 사용자가 질문을 던졌음에도 LLM이 B 사용자의 비공개 개인 데이터를 조회하여 출력해 버리는 대형 데이터 유출 사고(Cross-Tenant Data Leakage)가 일어납니다.

- **해결책**: 파이썬의 `contextvars` 모듈이나 Node.js의 `AsyncLocalStorage`를 사용하여 Async Task/Thread 단위로 격리되는 비동기 컨텍스트 저장소를 구현해야 합니다. FastMCP의 `Context` 파라미터를 사용하여 항상 해당 스레드/요청 생명주기 안에서만 사용자 세션을 소비하도록 강력히 강제합니다.

```python
import contextvars

# 비동기 요청별 독립 컨텍스트 선언
current_user_ctx: contextvars.ContextVar[Dict[str, Any]] = contextvars.ContextVar("current_user_ctx")

# 미들웨어 레이어에서 각 요청별로 context set
token_claims = verify_jwt_token(request)
token_token = current_user_ctx.set(token_claims)

try:
    # 비동기 세션 내 안전한 조회
    user_info = current_user_ctx.get()
    # 도구 수행...
finally:
    current_user_ctx.reset(token_token)
```

## 정리

원격 MCP 서버를 프로덕션 환경에 구축할 때는 로컬 환경과의 본질적인 차이를 이해하고 완벽한 인가 체계를 구축해야 합니다.

1. **인증 메커니즘 전환**: 로컬 `stdio` 방식의 프로세스 격리 및 로컬 API Key 의존성을 탈피하고, `HTTP/SSE` 환경에 맞춰 OAuth 2.0 / OIDC 기반 Bearer Access Token 검증 구조를 설계해야 합니다.
2. **모든 엔드포인트 검증**: SSE 스트림 연결 시점(`GET /sse`)뿐만 아니라 도구가 수신되어 실행되는 모든 JSON-RPC 엔드포인트(`POST /messages`)에서 토큰 서명, Expiration, Audience, Scope를 2중 검증해야 합니다.
3. **상태 격리 및 컨텍스트 파이프라인**: 전역 변수 사용을 금지하고 `contextvars` 및 FastMCP `Context` 파라미터를 채택하여 멀티테넌트 환경에서 클라이언트 간 세션 혼동(Cross-Tenant Data Leakage)을 근본적으로 차단합니다.
4. **보안 민감 데이터 노출 방지**: LLM 대화 컨텍스트에 토큰, 비밀키, 내부 스택 트레이스 등의 인증 데이터가 노출되지 않도록 마스킹 및 에러 정규화 미들웨어를 반드시 적용해야 합니다.

## 참고 자료
- [Model Context Protocol 공식 Specification](https://modelcontextprotocol.io/docs/concepts/architecture)
- [RFC 6749 - The OAuth 2.0 Authorization Framework](https://datatracker.ietf.org/doc/html/rfc6749)
- [RFC 7636 - Proof Key for Code Exchange by OAuth Public Clients (PKCE)](https://datatracker.ietf.org/doc/html/rfc7636)
- [RFC 7519 - JSON Web Token (JWT) Specification](https://datatracker.ietf.org/doc/html/rfc7519)
- [RFC 7662 - OAuth 2.0 Token Introspection](https://datatracker.ietf.org/doc/html/rfc7662)
