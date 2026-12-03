---
date: '2026-12-03'
title: '🪪 Web Identity and Digital Credentials 완벽 가이드'
categories: ['Web']
summary: '브라우저에서 안전하게 디지털 신원 증명하기'
thumbnail: './images/web/web-identity-api-digital-credentials-guide.png'
comments: true
---
# 🪪 Web Identity and Digital Credentials 완벽 가이드

> 브라우저가 직접 관리하고 증명하는 차세대 디지털 신원 인증 생태계
> Web Identity API와 디지털 자격 증명(Digital Credentials)의 핵심 개념부터 실무 적용까지 완벽하게 알아봅니다.

---

## 📌 목차
1. 🌐 디지털 신원 인증과 Web Identity API 개요
2. 🏗️ 아키텍처와 동작 원리
3. 💻 navigator.credentials API 활용법
4. 🔐 디지털 자격 증명(Digital Credentials) 연동
5. 🛡️ 보안 메커니즘과 프라이버시 보호
6. 🔄 기존 페더레이션 로그인(OAuth/OIDC)과의 차이
7. 🌐 브라우저 호환성 및 표준 동향
8. ⚠️ 실무 함정 및 보안 취약점 주의사항
9. 🚫 쓰면 안 되는 경우와 대안
10. 🧾 정리 및 요약
11. 📚 참고 자료

---

## 🌐 1. 디지털 신원 인증과 Web Identity API 개요

현대 웹 애플리케이션에서 사용자의 신원을 증명하는 일은 보안의 핵심입니다. 그러나 전통적인 아이디/비밀번호 조합이나 서드파티 로그인 방식은 프라이버시 침해, 토큰 탈취, 크로스 사이트 추적 등의 문제를 안고 있습니다.

Web Identity API는 브라우저 레벨에서 안전하고 표준화된 방식으로 사용자의 디지털 신원(Digital Identity)을 관리하고 검증할 수 있도록 돕는 차세대 웹 표준입니다. 사용자는 제3자에게 불필요한 개인정보를 노출하지 않고도 웹사이트에 자신의 신원을 증명할 수 있습니다.

| 인증 방식 | 데이터 주체 | 프라이버시 보호 수준 | 주요 취약점 |
|---|---|---|---|
| 전통적 ID/PW | 서버 중심 | 낮음 (패스워드 재사용 위험) | 크리덴셜 스터핑, 피싱 |
| 서드파티 OIDC | IdP(서드파티) 중심 | 중간 (트래킹 쿠키 허용 가능성) | 리디렉션 피싱, 서드파티 트래킹 |
| Web Identity API | 사용자(클라이언트) 중심 | 매우 높음 (브라우저 제어) | 구형 브라우저 미지원 |

![Web Identity and Digital Credentials flow diagram](./images/web/web-identity-api-digital-credentials-guide-1.png)

---

## 🏗️ 2. 아키텍처와 동작 원리

Web Identity API는 크게 세 주체(User, Relying Party, Identity Provider) 간의 신뢰 관계를 기반으로 동작합니다.

- **Relying Party (RP)**: 로그인을 요청하는 웹 서비스 (`https://rp.example.com`)
- **Identity Provider (IdP)**: 사용자의 신원을 증명해 주는 인증 기관 (`https://idp.example.com` 또는 OS 레벨 지갑)
- **User Agent (Browser)**: 사용자의 기기에서 두 주체 간의 통신을 안전하게 중개하는 브라우저

이 구조는 서드파티 쿠키의 폐지 흐름 속에서 사용자의 동의를 명확히 받고, 투명한 데이터 공유를 보장합니다.

```
+------------------+        1. 인증 요청         +------------------+
|                  | -------------------------> |                  |
|  Relying Party   |                            |   User Agent     |
|      (RP)        | <------------------------- |   (Browser)      |
|                  |        4. 토큰 전달        |                  |
+------------------+                            +------------------+
         ^                                               |
         |                                               | 2. 자격 증명 요청
         |                                               v
         |        3. 자격 증명 응답 (IdToken)   +------------------+
         +------------------------------------- | Identity Provider|
                                                |      (IdP)       |
                                                +------------------+
```

---

## 💻 3. navigator.credentials API 활용법

웹 개발자는 JavaScript를 통해 브라우저의 자격 증명 관리 시스템과 상호작용할 수 있습니다. 가장 기본적인 인증 요청 코드와 백엔드 검증 로직은 다음과 같습니다.

```js
// 프론트엔드: 자격 증명 요청 함수
async function requestDigitalIdentity() {
  try {
    const credential = await navigator.credentials.get({
      digital: {
        providers: [{
          protocol: 'openid-connect',
          configURL: 'https://idp.example.com/.well-known/openid-configuration',
          clientId: 'rp-client-id-xyz',
          nonce: 'a8f9c2e14b7d3f6a8b9c2e14b7d3f6a8'
        }]
      }
    });

    if (credential) {
      console.log('인증 성공, 토큰 전송 중...', credential);
      await sendTokenToServer(credential.token);
    }
  } catch (error) {
    console.error('신원 증명 실패:', error.name, error.message);
  }
}

async function sendTokenToServer(token) {
  const response = await fetch('/api/auth/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token })
  });
  if (!response.ok) throw new Error('서버 검증 실패');
  window.location.href = '/dashboard';
}
```

위 코드는 브라우저가 지원하는 디지털 자격 증명 프로토콜을 이용해 외부 신원 제공자로부터 안전한 토큰을 받아오는 과정을 보여줍니다.

---

## 🔐 4. 디지털 자격 증명(Digital Credentials) 연동

디지털 자격 증명은 단순히 이메일과 비밀번호를 넘어 운전면허증, 사원증, 신용카드 정보 등 다양한 신원 관련 클레임을 웹에서 직접 안전하게 교환할 수 있게 해줍니다.

- **선택적 공개(Selective Disclosure)**: 전체 정보 중 필요한 최소한의 정보만 제공
- **영지식 증명(Zero-Knowledge Proofs) 연동 가능성**: 정보의 진위만 증명하고 원본 데이터는 숨김

| 구분 | 기존 쿠키/토큰 | 디지털 자격 증명 |
|------|----------------|------------------|
| 저장소 | 브라우저 쿠키/LocalStorage | OS/브라우저 보안 저장소 |
| 제어권 | 웹사이트(서버) 주도 | 사용자(클라이언트) 주도 |
| 프라이버시 | 트래킹 용이 | 개인정보 최소화 |
| 표준 스펙 | RFC 6749 (OAuth 2.0) | W3C Digital Credentials |

실무 연동을 위한 상세 설정 예시는 다음과 같습니다.

```json
{
  "digital": {
    "providers": [
      {
        "protocol": "openid-connect",
        "configURL": "https://gov-wallet.example.gov/.well-known/openid-configuration",
        "clientId": "service-provider-id",
        "scope": "openid profile driving_license",
        "nonce": "secure-random-nonce-value"
      }
    ]
  }
}
```

![Comparison between traditional login and digital credentials API](./images/web/web-identity-api-digital-credentials-guide-2.png)

---

## 🛡️ 5. 보안 메커니즘과 프라이버시 보호

Web Identity API는 사용자의 프라이버시를 최우선으로 설계되었습니다.

- **도메인 간 추적 방지**: 사용자가 동의하지 않은 사이트 간의 신원 정보 공유가 원천 차단됩니다.
- **암호화된 통신**: 모든 자격 증명 교환은 브라우저가 보증하는 안전한 채널을 통해 이루어집니다.
- **명시적 동의 UI**: 사용자는 어떤 정보가 공유되는지 브라우저의 표준화된 UI를 통해 직접 확인하고 승인합니다.

```js
// 보안 컨텍스트 검증 예시
if (!window.isSecureContext) {
  console.error('Web Identity API는 HTTPS 환경에서만 동작합니다.');
}
```

---

## 🔄 6. 기존 페더레이션 로그인(OAuth/OIDC)과의 차이

기존의 OAuth 2.0 및 OpenID Connect(OIDC)는 팝업 창이나 리디렉션을 통해 이루어지므로 피싱 공격에 취약할 수 있습니다.

반면, Web Identity API는 브라우저가 직접 UI를 제공하므로 악성 웹사이트가 위장된 로그인 창을 띄우는 피싱을 방지할 수 있습니다. 또한 별도의 리디렉션 없이 비동기로 안전하게 자격 증명을 획득할 수 있습니다.

| 비교 항목 | 기존 OAuth 2.0 / OIDC | Web Identity API |
|---|---|---|
| UX 흐름 | 리디렉션 또는 팝업 창 | 브라우저 네이티브 바텀시트/모달 |
| 피싱 취약성 | 높음 (위조된 로그인 페이지 가능) | 낮음 (브라우저가 오리진 보증) |
| 네트워크 요청 | 다중 리디렉션 왕복 | 단일 비동기 API 호출 |
| 서드파티 쿠키 의존도 | 높음 | 없음 |

---

## 🌐 7. 브라우저 호환성 및 표준 동향

현재 이 기술은 W3C 및 주요 브라우저 벤더(Chromium, Safari, Firefox)들에 의해 활발히 표준화가 진행 중입니다.

- 최신 데스크톱 및 모바일 브라우저에서 점진적으로 지원 범위가 확대되고 있습니다.
- PWA(Progressive Web App) 및 네이티브 앱과의 긴밀한 연동이 강화되고 있습니다.

| 브라우저 | 최소 지원 버전 | 지원 상태 | 비고 |
|---|---|---|---|
| Google Chrome | 120+ | 안정화 단계 (Stable) | 활성화 권장 |
| Apple Safari | 17+ | 실험적 지원 (Experimental) | 플래그 설정 필요 |
| Mozilla Firefox | - | 개발 중 (In Development) | 표준안 반영 대기 |

---

## ⚠️ 8. 실무 함정 및 보안 취약점 주의사항

1. **HTTPS 필수**: 이 API는 보안 컨텍스트(`window.isSecureContext === true`)에서만 동작합니다. 로컬 개발 환경 외에는 반드시 HTTPS가 설정되어 있어야 합니다.
2. **Nonce 검증 누락**: 백엔드 서버에서 `nonce` 값을 철저히 검증하지 않으면 리플레이 공격(Replay Attack)에 노출될 수 있습니다.
3. **IdP 설정 오류**: `configURL`이나 `clientId`가 잘못 설정되면 브라우저 콘솔에 CORS 또는 프로토콜 에러가 발생합니다.

```js
// [함정 사례] try-catch 블록 누락으로 인한 Unhandled Rejection
// 잘못된 코드:
navigator.credentials.get({ digital: { ... } }); // 에러 발생 시 앱 중단 위험

// 올바른 코드:
try {
  const cred = await navigator.credentials.get({ digital: { ... } });
} catch (err) {
  if (err.name === 'AbortError') {
    console.log('사용자가 인증을 취소했습니다.');
  } else {
    console.error('인증 처리 중 예외 발생:', err);
  }
}
```

---

## 🚫 9. 쓰면 안 되는 경우와 대안

- **구형 브라우저 지원이 필수인 서비스**: Internet Explorer나 구형 모바일 브라우저 환경에서는 작동하지 않으므로 폴백(Fallback) 로직이 필수입니다.
- **단순 내부망 전용 서비스**: 복잡한 디지털 신원 증명이 필요 없고 내부 사내망만 사용하는 경우, 기존 세션 기반 인증이 더 단순하고 구현하기 쉬울 수 있습니다.

```js
// 폴백 로직 구현 예시
async function handleLogin() {
  if (window.navigator.credentials && window.isSecureContext) {
    try {
      await requestDigitalIdentity();
      return;
    } catch (e) {
      console.warn('Web Identity 실패, 기존 OIDC로 폴백합니다.');
    }
  }
  // 기존 OAuth/OIDC 리디렉션 로직으로 폴백
  window.location.href = '/api/auth/fallback-login';
}
```

---

## 🧾 10. 정리 및 요약

- Web Identity API는 브라우저 중심의 안전한 신원 증명 표준입니다.
- 서드파티 쿠키 폐지 시대에 사용자의 프라이버시를 보호하면서 강력한 보안을 제공합니다.
- `navigator.credentials.get()`을 통해 표준화된 자격 증명을 손쉽게 요청할 수 있습니다.
- 백엔드 검증과 명시적 사용자 동의 UI가 필수적입니다.

> ✨ **한 줄 요약**
> 웹의 신원 인증을 브라우저와 사용자 중심의 안전한 패러다임으로 전환하는 열쇠입니다.

---

## 📚 참고 자료
- [MDN Web Docs: Credential Management API](https://developer.mozilla.org/en-US/docs/Web/API/Credential_Management_API)
- [W3C Digital Credentials Specification](https://w3c.github.io/digital-credentials/)
- [Google Developers: Web Identity and Privacy](https://developers.google.com/privacy-sandbox)
