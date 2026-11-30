---
date: '2026-12-01'
title: '🔒 Permissions API 완벽 가이드: navigator.permissions로 브라우저 권한 상태 동적 감지와 UX 최적화'
categories: ['Web']
summary: '사용자가 승인했는지 묻지 않고 미리 안다'
thumbnail: './images/web/permissions-api-guide.png'
comments: true
---
# 🔒 Permissions API 완벽 가이드: navigator.permissions로 브라우저 권한 상태 동적 감지와 UX 최적화

> 마이크, 카메라, 위치 데이터 등 민감한 브라우저 API를 사용할 때 갑자기 나타나는 팝업 때문에 사용자가 당황한 적이 있나요?
> **Permissions API**를 사용하면 브라우저 팝업을 무작정 띄우지 않고도 현재 권한 상태를 미리 조회하고, 권한 변경을 실시간 감지하여 최상의 사용자 경험(UX)을 구축할 수 있습니다.

---

## 📌 목차
1. 🧭 [Permissions API란 무엇인가?](#1-permissions-api란-무엇인가)
2. ❓ [기존 API 호출 방식의 한계와 UX 문제점](#2-기존-api-호출-방식의-한계와-ux-문제점)
3. 🔍 [Permissions API 기본 핵심 개념과 상태(PermissionState)](#3-permissions-api-기본-핵심-개념과-상태permissionstate)
4. 💻 [Permissions API 실전 사용법: navigator.permissions.query()](#4-permissions-api-실전-사용법-navigatorpermissionsquery)
5. ⚡ [실시간 권한 변경 이벤트 감지: onchange 활용하기](#5-실시간-권한-변경-이벤트-감지-onchange-활용하기)
6. 🎨 [권한 상태별 맞춤형 UI/UX 설계 패턴](#6-권한-상태별-맞춤형-uiux-설계-패턴)
7. 📊 [지원하는 대표적 Permission Names 비교표](#7-지원하는-대표적-permission-names-비교표)
8. 🛠️ [실무 적용: 위치 정보(Geolocation) 권한 스마트 래퍼 제작](#8-실무-적용-위치-정보geolocation-권한-스마트-래퍼-제작)
9. ⚠️ [실무 함정 및 브라우저 파편화 이슈](#9-실무-함정-및-브라우저-파편화-이슈)
10. 🚫 [Permissions API를 쓸 때 피해야 할 잘못된 패턴](#10-permissions-api를-쓸-때-피해야-할-잘못된-패턴)
11. 🧾 [정리](#11-정리)
12. 📚 [참고 자료](#12-참고-자료)

---

## 🧭 1. Permissions API란 무엇인가?

모던 웹 브라우저는 위치(Geolocation), 마이크 및 카메라(MediaDevices), 푸시 알림(Notifications), 클립보드(Clipboard) 등 사용자 프라이버시와 직결되는 강력한 하드웨어 및 OS 기능들을 제공합니다.

과거 웹 생태계에서는 해당 API를 **직접 실행해 보아야만** 사용자가 권한을 허용했는지, 거절했는지 알 수 있었습니다. 예컨대 `navigator.geolocation.getCurrentPosition()`을 호출하기 전에는 위치 권한이 승인되어 있는지 여부를 미리 파악할 수 없었습니다.

**Permissions API**는 `navigator.permissions` 객체를 통해 **사용자에게 팝업을 띄우지 않고도 특정 기능의 권한 허용 상태를 사전에 조회(Query)하고 변경 사항을 관찰(Listen)** 할 수 있게 해주는 표준 웹 API(W3C Permission specification)입니다.

이 API는 프런트엔드 애플리케이션이 사용자 프라이버시 권한 생태계를 능동적으로 제어할 수 있도록 돕습니다. 단, 보안 정책에 따라 Permissions API는 반드시 **보안 컨텍스트(Secure Context - HTTPS 또는 localhost)** 환경에서만 동작합니다.

![Permissions API 흐름도](./images/web/permissions-api-guide-1.png)

---

## ❓ 2. 기존 API 호출 방식의 한계와 UX 문제점

기존 방식과 Permissions API를 사용한 방식의 차이는 사용자 경험(UX) 및 전환율(Conversion Rate) 측면에서 매우 큽니다.

![권한 요청 방식 비교](./images/web/permissions-api-guide-2.png)

기존 방식은 다음과 같은 3가지 심각한 문제점을 가지고 있습니다:

1. **갑작스러운 브라우저 팝업과 이탈률 증가**: 페이지 진입 직후 context 없이 `getUserMedia()`나 `getCurrentPosition()`을 실행하면 사용자는 상황 맥락 없이 등장하는 브라우저 프롬프트에 거부감을 느껴 **'거절(Block)'**을 누를 확률이 급격히 높아집니다. 통계에 따르면 로딩 즉시 권한을 요청할 경우 사용자 거절 비율이 **80% 이상**에 달합니다.
2. **거절(Denied) 상태 처리의 어려움**: 사용자가 이미 권한을 거절한 상태에서 관련 버튼을 클릭하면, 브라우저는 팝업을 다시 띄우지 않고 곧바로 에러 콜백을 실행합니다. 개발자는 이 에러가 '사용자가 방금 거절 버튼을 눌러 발생한 것'인지, 아니면 '과거에 거절되어 브라우저가 프롬프트를 차단한 것'인지 명확히 구별하기 까다롭습니다.
3. **상태 동기화 부재**: 사용자가 브라우저 주소창 옆의 락(Lock) 아이콘이나 사이트 설정 메뉴를 통해 권한을 직접 변경하더라도, 웹 애플리케이션은 페이지를 새로고침(Reload)하기 전까지 권한 변화를 감지하지 못해 잘못된 UI를 계속 보여주게 됩니다.

아래 코드 예시는 전통적인 API 호출 방식이 가진 한계점을 명확히 보여줍니다.

```javascript
// ❌ 레거시 방식: 무작정 위치 정보를 요청하여 팝업을 유발하는 구조
function fetchUserLocationLegacy() {
  // 호출하는 순간 브라우저 권한 팝업이 즉시 차단/승인 여부와 상관없이 뜸
  navigator.geolocation.getCurrentPosition(
    (position) => {
      console.log('위치 획득 성공:', position.coords.latitude, position.coords.longitude);
      renderMap(position.coords);
    },
    (error) => {
      // PERMISSION_DENIED(1), POSITION_UNAVAILABLE(2), TIMEOUT(3)
      if (error.code === error.PERMISSION_DENIED) {
        // 방금 거절한 것인지, 이미 거절되어 있던 것인지 구분 불가능!
        alert('위치 권한이 거부되었습니다. 주소창 락 아이콘을 눌러 허용으로 바꿔주세요.');
      }
    },
    { timeout: 5000 }
  );
}
```

---

## 🔍 3. Permissions API 기본 핵심 개념과 상태(PermissionState)

Permissions API가 반환하는 `PermissionStatus` 객체는 `state`라는 핵심 속성을 갖습니다. 이 값은 W3C 사양에 의해 정의된 3가지 문자열 값 중 하나를 가집니다:

| PermissionState | 설명 | 추천 UI Action | 사용자 프롬프트 발생 여부 |
| :--- | :--- | :--- | :--- |
| `'granted'` | 사용자가 해당 권한을 **허용**한 상태 | 즉시 기능 실행 가능. 별도 권한 요청 버튼 숨김 처리 | 발생 안 함 |
| `'denied'` | 사용자가 해당 권한을 **거절**했거나 정책상 차단된 상태 | 브라우저 팝업 실행 불가. 브라우저 설정 변경 가이드 모달 제공 | 발생 안 함 (자동 rejection) |
| `'prompt'` | 사용자가 아직 **선택하지 않은** 최초 상태 | 기능의 필요성을 알리는 사전 설명(Pre-prompt) UI 노출 | API 실행 시 팝업 발생함 |

### 1회성 권한(One-Time Permission)과 상태 변화
최근 모던 브라우저(Chrome 116+, Safari iOS 17+)는 **'이번만 허용(Allow this time)'**이라는 1회성 권한 모델을 도입했습니다. 1회성 권한을 선택한 경우:
- 탭이 활성화되어 있는 동안 `PermissionStatus.state`는 `'granted'`를 유지합니다.
- 사용자가 탭을 닫거나 일정 시간 세션이 비활성화되면 다음 방문 시 상태가 다시 `'prompt'`로 자동으로 원복됩니다.
- 개발자는 Permissions API를 사용할 때 `'granted'` 상태라 하더라도 세션 만료 가능성을 염두에 두고 방어적으로 코드를 작성해야 합니다.

---

## 💻 4. Permissions API 실전 사용법: navigator.permissions.query()

Permissions API의 메인 메서드는 `navigator.permissions.query()`입니다. 이 메서드는 쿼리 대상 권한 명세를 객체 형태로 받아 비동기 `Promise<PermissionStatus>`를 반환합니다.

### 기본 쿼리 작성법

```typescript
// TypeScript 환경에서의 권한 조회 함수 예시
async function checkCameraPermissionState(): Promise<PermissionState | 'unsupported'> {
  // 1. Feature Detection (API 지원 여부 확인)
  if (!navigator || !('permissions' in navigator)) {
    console.warn('이 브라우저는 Permissions API를 지원하지 않습니다.');
    return 'unsupported';
  }

  try {
    // 2. camera 권한 쿼리 요청
    const status: PermissionStatus = await navigator.permissions.query({ name: 'camera' as PermissionName });
    
    console.log(`[Camera Permission State]: ${status.state}`);
    return status.state;
  } catch (error) {
    // 파이어폭스나 사파리에서 지원하지 않는 permission name을 넘겼을 때 TypeError 발생
    console.error('권한 쿼리 중 오류 발생:', error);
    return 'unsupported';
  }
}
```

### 디스크립터(Descriptor) 옵션이 필요한 권한
일부 디바이스 및 API는 `name` 속성 외에 추가 파라미터를 요구합니다.

#### 1. Push 알림 (Push API)
Push API 쿼리 시에는 `userVisibleOnly` 옵션을 명시하는 것이 표준 사양입니다.

```javascript
async function checkPushPermission() {
  try {
    const status = await navigator.permissions.query({
      name: 'push',
      userVisibleOnly: true // 사용자에게 시각적 알림을 반드시 보여주는지 여부
    });
    console.log(`Push 알림 권한 상태: ${status.state}`);
  } catch (err) {
    console.error('Push 권한 조회 실패:', err);
  }
}
```

#### 2. MIDI (Web MIDI API)
MIDI 장치 제어 시 System Exclusive(sysex) 메시지 송수신 필요 여부에 따라 옵션을 세부 지정할 수 있습니다.

```javascript
async function checkMidiPermission() {
  const status = await navigator.permissions.query({
    name: 'midi',
    sysex: true // System Exclusive 메시지 접근 권한 여부
  });
  console.log(`MIDI Sysex 권한 상태: ${status.state}`);
}
```

---

## ⚡ 5. 실시간 권한 변경 이벤트 감지: onchange 활용하기

`navigator.permissions.query()`가 반환하는 `PermissionStatus` 객체는 `EventTarget` 인터페이스를 구현하고 있습니다. 따라서 사용자가 웹 애플리케이션을 이용하던 중 **브라우저 주소창 락(Lock) 아이콘을 클릭하여 권한을 '허용'에서 '차단'으로 바꾸거나 그 반대로 변경할 때** `change` 이벤트를 즉시 감지할 수 있습니다.

### Vanilla JavaScript를 활용한 리스너 등록 및 해제

```javascript
class GeolocationMonitor {
  constructor() {
    this.permissionStatus = null;
    this.boundHandleChange = this.handleChange.bind(this);
  }

  async startMonitoring() {
    if (!navigator.permissions) return;

    try {
      this.permissionStatus = await navigator.permissions.query({ name: 'geolocation' });
      
      // 초기 상태 반영
      this.updateUI(this.permissionStatus.state);

      // 이벤트 리스너 등록
      this.permissionStatus.addEventListener('change', this.boundHandleChange);
    } catch (err) {
      console.error('위치 권한 감지 실패:', err);
    }
  }

  handleChange(event) {
    // event.target 또는 this.permissionStatus를 통해 변경된 state 확인
    const newState = event.target.state;
    console.log(`🔔 위치 권한 상태 변경됨: ${newState}`);
    this.updateUI(newState);
  }

  stopMonitoring() {
    if (this.permissionStatus) {
      // 메모리 누수 방지를 위한 리스너 제거
      this.permissionStatus.removeEventListener('change', this.boundHandleChange);
      this.permissionStatus = null;
    }
  }

  updateUI(state) {
    const statusBanner = document.getElementById('geo-status-banner');
    if (!statusBanner) return;

    switch (state) {
      case 'granted':
        statusBanner.className = 'banner banner-success';
        statusBanner.textContent = '🟢 실시간 위치 서비스가 활성화되었습니다.';
        break;
      case 'denied':
        statusBanner.className = 'banner banner-danger';
        statusBanner.textContent = '🔴 위치 권한이 차단되었습니다. 사이트 설정에서 허용해주세요.';
        break;
      case 'prompt':
        statusBanner.className = 'banner banner-info';
        statusBanner.textContent = '🟡 위치 서비스를 사용하려면 권한 동의가 필요합니다.';
        break;
    }
  }
}
```

### React Custom Hook 패턴: `usePermission`
리액트 환경에서는 커스텀 훅으로 추상화하여 상태 변화에 따른 UI 재렌더링을 깔끔하게 처리할 수 있습니다.

```typescript
import { useState, useEffect } from 'react';

export type ExtendedPermissionName = PermissionName | 'clipboard-read' | 'clipboard-write';

export function usePermission(name: ExtendedPermissionName) {
  const [state, setState] = useState<PermissionState | 'loading' | 'unsupported'>('loading');

  useEffect(() => {
    let statusObj: PermissionStatus | null = null;
    let isMounted = true;

    async function initPermission() {
      if (!navigator || !('permissions' in navigator)) {
        if (isMounted) setState('unsupported');
        return;
      }

      try {
        statusObj = await navigator.permissions.query({ name: name as PermissionName });
        
        if (isMounted) {
          setState(statusObj.state);
        }

        const handleChange = () => {
          if (isMounted && statusObj) {
            setState(statusObj.state);
          }
        };

        statusObj.addEventListener('change', handleChange);

        return () => {
          if (statusObj) {
            statusObj.removeEventListener('change', handleChange);
          }
        };
      } catch (error) {
        console.warn(`[usePermission] ${name} 조회를 지원하지 않습니다.`, error);
        if (isMounted) setState('unsupported');
      }
    }

    const cleanupPromise = initPermission();

    return () => {
      isMounted = false;
      cleanupPromise.then(cleanup => cleanup && cleanup());
    };
  }, [name]);

  return state;
}
```

---

## 🎨 6. 권한 상태별 맞춤형 UI/UX 설계 패턴

Permissions API의 핵심 목적은 **권한 상태에 따른 차별화된 UX 설계**입니다. 3가지 상태(`granted`, `prompt`, `denied`)에 맞춰 적용할 수 있는 표준 디자인 패턴은 다음과 같습니다.

### 1. Pre-prompt (사전 설명 모달) 패턴 (`prompt` 상태일 때)
브라우저 네이티브 팝업을 바로 띄우지 않고, 앱 내부 모달이나 배너를 통해 **"왜 이 권한이 필요한지"** 명분과 혜택을 설명합니다. 사용자가 '동의함'을 클릭했을 때 비로소 실제 브라우저 API(예: `navigator.geolocation.getCurrentPosition`)를 호출합니다.

### 2. Direct Execution (직접 실행) 패턴 (`granted` 상태일 때)
이미 권한이 승인된 상태이므로 사용자가 기능을 요청했을 때 추가 확인 절차 없이 즉시 디바이스 기능을 수행하여 지연 없는 경험을 제공합니다.

### 3. Recovery Guide (복구 가이드) 패턴 (`denied` 상태일 때)
`denied` 상태에서는 브라우저 팝업을 다시 띄울 수 없습니다. 따라서 API 요청 버튼을 비활성화하고, 브라우저 주소창의 락 아이콘을 클릭하여 권한을 해제하는 방법을 시각적 아티팩트(이미지/GIF/툴팁)로 친절히 안내해야 합니다.

### React 완성형 UX 컴포넌트 예제

```tsx
import React from 'react';
import { usePermission } from './usePermission';

export function SmartCameraScanner() {
  const cameraPermission = usePermission('camera');

  const handleStartScan = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      const videoElement = document.getElementById('scanner-video') as HTMLVideoElement;
      if (videoElement) {
        videoElement.srcObject = stream;
      }
    } catch (err) {
      console.error('카메라 스트림 획득 실패:', err);
    }
  };

  if (cameraPermission === 'loading') {
    return <div className="spinner">권한 상태 확인 중...</div>;
  }

  // 1. granted 상태: 즉시 스캐너 작동 버튼 제공
  if (cameraPermission === 'granted') {
    return (
      <div className="scanner-container">
        <video id="scanner-video" autoPlay playsInline className="w-full h-64 bg-black" />
        <button onClick={handleStartScan} className="bg-green-600 text-white px-4 py-2 rounded mt-2">
          📷 QR코드 스캔 시작
        </button>
      </div>
    );
  }

  // 2. denied 상태: 차단 해제 가이드 UI 노출
  if (cameraPermission === 'denied') {
    return (
      <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-800">
        <h4 className="font-bold flex items-center gap-2">
          🚫 카메라 권한이 차단되어 있습니다
        </h4>
        <p className="text-sm mt-1">
          QR 코드를 스캔하려면 카메라 접근 허용이 필요합니다. 아래 순서대로 설정해 주세요:
        </p>
        <ol className="list-decimal list-inside text-xs mt-2 space-y-1 bg-white p-3 rounded border">
          <li>브라우저 상단 주소창 좌측의 <strong>🔒(잠금 아이콘)</strong>을 클릭합니다.</li>
          <li><strong>카메라</strong> 항목 스위치를 <strong>'허용'</strong>으로 변경합니다.</li>
          <li>페이지를 새로고침하거나 잠시 기다려 주십시오.</li>
        </ol>
      </div>
    );
  }

  // 3. prompt 또는 unsupported 상태: 사전 설득(Pre-prompt) UI 노출
  return (
    <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg text-blue-900">
      <h4 className="font-bold">📷 카메라 권한 동의 안내</h4>
      <p className="text-sm mt-1">
        모바일 쿠폰 확인 및 빠른 로그인을 위해 QR 코드 스캔 기능이 필요합니다.
      </p>
      <button
        onClick={handleStartScan}
        className="mt-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded shadow"
      >
        권한 허용하고 스캔 시작하기
      </button>
    </div>
  );
}
```

---

## 📊 7. 지원하는 대표적 Permission Names 비교표

W3C 사양 명세에 포함된 주요 Permission Name과 브라우저별 호환성 현황입니다.

| Permission Name | 관련 API 및 기능 설명 | Chrome / Edge | Firefox | Safari | 추가 Descriptor 파라미터 |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `'geolocation'` | `navigator.geolocation` 위치 데이터 | ✅ 지원 | ✅ 지원 | ✅ (16.4+) | 없음 |
| `'notifications'` | `Notification`, Web Push 알림 | ✅ 지원 | ✅ 지원 | ✅ (16.4+) | 없음 |
| `'camera'` | `navigator.mediaDevices.getUserMedia` 동영상 | ✅ 지원 | ⚠️ (제한적) | ✅ (16.4+) | `{ name: 'camera' }` |
| `'microphone'` | `navigator.mediaDevices.getUserMedia` 오디오 | ✅ 지원 | ⚠️ (제한적) | ✅ (16.4+) | `{ name: 'microphone' }` |
| `'clipboard-read'` | `navigator.clipboard.readText` 읽기 | ✅ 지원 | ❌ 미지원 | ❌ 미지원 | `{ name: 'clipboard-read' }` |
| `'clipboard-write'` | `navigator.clipboard.writeText` 쓰기 | ✅ 지원 | ✅ (123+) | ❌ 미지원 | `{ allowWithoutGesture: false }` |
| `'persistent-storage'` | `navigator.storage.persist()` 용량 삭제 방지 | ✅ 지원 | ✅ 지원 | ❌ 미지원 | 없음 |
| `'screen-wake-lock'` | `navigator.wakeLock` 화면 켜짐 유지 | ✅ 지원 | ❌ 미지원 | ✅ (16.4+) | `{ name: 'screen-wake-lock' }` |
| `'midi'` | `navigator.requestMIDIAccess` 미디 디바이스 | ✅ 지원 | ✅ 지원 | ❌ 미지원 | `{ sysex: boolean }` |
| `'storage-access'` | Third-party cookie 접근 권한 | ✅ 지원 | ✅ 지원 | ✅ 지원 | 없음 |
| `'accelerometer'` | `Accelerometer` 가속도계 센서 | ✅ 지원 | ❌ 미지원 | ❌ 미지원 | 없음 |

---

## 🛠️ 8. 실무 적용: 위치 정보(Geolocation) 권한 스마트 래퍼 제작

실무 프로덕션 환경에서는 Permissions API 미지원 브라우저, 타임아웃, 예외 처리, Safari의 특이 동작을 모두 흡수하는 견고한 **위치 서비스 스마트 래퍼(Smart Location Service)**를 구축해 사용해야 합니다.

아래는 TypeScript로 작성된 완전한 실무형 위치 권한 모듈입니다.

```typescript
export interface LocationResult {
  latitude: number;
  longitude: number;
  accuracy: number;
}

export type GeolocationErrorCode =
  | 'PERMISSIONS_API_UNSUPPORTED'
  | 'PERMISSION_DENIED'
  | 'POSITION_UNAVAILABLE'
  | 'TIMEOUT'
  | 'UNKNOWN_ERROR';

export class SmartGeolocationService {
  private static DEFAULT_TIMEOUT = 8000;

  /**
   * 브라우저 권한 상태를 안전하게 조회 (오류 시 'prompt' 또는 'unknown'으로 Safe Fallback)
   */
  public static async getPermissionState(): Promise<PermissionState | 'unknown'> {
    if (typeof window === 'undefined' || !navigator.permissions) {
      return 'unknown';
    }

    try {
      const status = await navigator.permissions.query({ name: 'geolocation' });
      return status.state;
    } catch (error) {
      console.warn('[SmartGeolocation] permissions.query 실패 (Fallback 처리):', error);
      return 'unknown';
    }
  }

  /**
   * 상태를 감지하여 최적의 UX 흐름으로 위치 데이터를 가져옵니다.
   */
  public static async getCurrentLocation(options?: PositionOptions): Promise<LocationResult> {
    const currentState = await this.getPermissionState();

    // 이미 거절된 상태라면 브라우저 팝업 시도 없이 즉시 커스텀 에러 던짐
    if (currentState === 'denied') {
      const error = new Error('사용자에 의해 위치 권한이 미리 차단되어 있습니다.');
      (error as any).code = 'PERMISSION_DENIED';
      throw error;
    }

    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        return reject({
          code: 'PERMISSIONS_API_UNSUPPORTED',
          message: '이 브라우저는 Geolocation API를 지원하지 않습니다.'
        });
      }

      const mergedOptions: PositionOptions = {
        enableHighAccuracy: true,
        timeout: this.DEFAULT_TIMEOUT,
        maximumAge: 30000, // 30초 이내 캐시 사용 허용
        ...options
      };

      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy
          });
        },
        (error: GeolocationPositionError) => {
          let code: GeolocationErrorCode = 'UNKNOWN_ERROR';
          switch (error.code) {
            case error.PERMISSION_DENIED:
              code = 'PERMISSION_DENIED';
              break;
            case error.POSITION_UNAVAILABLE:
              code = 'POSITION_UNAVAILABLE';
              break;
            case error.TIMEOUT:
              code = 'TIMEOUT';
              break;
          }
          reject({ code, message: error.message });
        },
        mergedOptions
      );
    });
  }
}
```

---

## ⚠️ 9. 실무 함정 및 브라우저 파편화 이슈

Permissions API 사용 시 현업 개발자들이 흔히 겪는 5가지 크로스 브라우징 문제와 함정을 정리했습니다.

### 1. Safari(iOS / macOS)의 약한 파편화 현상
Safari 16.4부터 Permissions API 지원이 대폭 강화되었으나, `clipboard-read`나 `persistent-storage` 같은 일부 사양을 쿼리할 경우 `Promise Rejection`을 던지거나 `TypeError`를 발생시킵니다. Safari 환경을 고려해 `navigator.permissions.query()` 호출부는 항상 `try...catch` 블록으로 보호해야 합니다.

### 2. Firefox의 `camera` / `microphone` 쿼리 특이점
파이어폭스는 보안 정책상 페이지가 활성화된 통신 세션을 가지고 있지 않은 경우 `navigator.permissions.query({ name: 'camera' })` 실행 시 항상 `'prompt'`를 반환하거나 거절하는 경우가 존재합니다. 이는 미디어 스트림 장치 정보 보호를 위한 무분별한 지문 수집(Fingerprinting) 방지 대책 때문입니다.

### 3. Permissions Policy (HTTP Header / iframe allow) 이슈
웹 페이지가 `<iframe>` 내부에서 동작하거나 서버가 `Permissions-Policy` HTTP 헤더를 설정한 경우, Javascript 상에서 Permissions API가 `'denied'`로 무조건 반환될 수 있습니다.

#### HTTP 응답 헤더 예시
```http
Permissions-Policy: geolocation=(self "https://my-app.com"), camera=()
```

#### HTML iframe 올바른 속성 부여
```html
<!-- iframe 내부에서 위치 및 카메라 권한을 사용하도록 허용하는 예시 -->
<iframe 
  src="https://child-domain.com/map" 
  allow="geolocation; camera"
  sandbox="allow-scripts allow-same-origin">
</iframe>
```

### 4. 1회성 허용(One-time grant) 시 `change` 이벤트 부재
사용자가 Chrome 프롬프트에서 **"이번만 허용"**을 선택했을 경우, 탭이 살아있는 동안 권한 상태는 `'granted'`입니다. 그러나 브라우저 백그라운드 정책에 의해 권한이 만료되어 도로 `'prompt'`로 전환되는 순간에 `change` 이벤트가 항상 보장되어 발생하지 않을 수 있습니다. API 호출 시 반환되는 에러 처리를 반드시 보완해야 합니다.

### 5. Secure Context (HTTPS) 미적용 환경
`http://localhost`를 제외한 일반 HTTP 접속 환경에서는 `navigator.permissions` 객체 자체가 `undefined`로 지정됩니다. 운영 Server 배포 시 SSL 적용이 필수적입니다.

---

## 🚫 10. Permissions API를 쓸 때 피해야 할 잘못된 패턴

### ❌ 안 좋은 패턴 1: 로딩 시점에 무작정 권한 조회 후 프롬프트 실행하기

```javascript
// BAD: 사용자의 동의나 행동 맥락 없이 페이지 로드와 동시에 팝업 유도
window.addEventListener('DOMContentLoaded', async () => {
  const status = await navigator.permissions.query({ name: 'notifications' });
  if (status.state === 'prompt') {
    // 거절률 80% 이상을 유발하는 나쁜 UX
    Notification.requestPermission();
  }
});
```

```javascript
// GOOD: 사용자가 알림 구독 버튼을 클릭했을 때 맥락에 맞춰 요청
document.getElementById('subscribe-btn').addEventListener('click', async () => {
  const status = await navigator.permissions.query({ name: 'notifications' });
  if (status.state === 'prompt') {
    showPrePromptModal(() => {
      Notification.requestPermission();
    });
  }
});
```

### ❌ 안 좋은 패턴 2: `denied` 상태에서 무한 재시도 API 호출하기

```javascript
// BAD: 이미 차단된 권한에 계속 접근하여 콘솔 에러 폭탄과 CPU 자원 허비 유발
async function startAudioRecording() {
  const status = await navigator.permissions.query({ name: 'microphone' });
  
  // denied 상태여도 무작정 getUserMedia 호출
  try {
    await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (e) {
    console.error('차단되었는데 지속 시도함', e);
  }
}
```

```javascript
// GOOD: denied 상태일 경우 브라우저 팝업을 차단하고 설정 안내 UI만 표시
async function startAudioRecordingSmart() {
  const status = await navigator.permissions.query({ name: 'microphone' });

  if (status.state === 'denied') {
    openSettingsGuideModal('microphone');
    return;
  }

  // prompt 또는 granted일 때만 실행
  await navigator.mediaDevices.getUserMedia({ audio: true });
}
```

### ❌ 안 좋은 패턴 3: `change` 이벤트 리스너의 메모리 누수 방치

```javascript
// BAD: 컴포넌트 언마운트 시 리스너를 해제하지 않음 (React 예시)
useEffect(() => {
  navigator.permissions.query({ name: 'geolocation' }).then(status => {
    status.onchange = () => {
      setGeoState(status.state); // 언마운트 후 호출 시 메모리 누수 발생
    };
  });
}, []);
```

```javascript
// GOOD: clean-up 함수를 통해 리스너 정확히 해제
useEffect(() => {
  let statusObj = null;
  const handler = () => setGeoState(statusObj.state);

  navigator.permissions.query({ name: 'geolocation' }).then(status => {
    statusObj = status;
    statusObj.addEventListener('change', handler);
  });

  return () => {
    if (statusObj) statusObj.removeEventListener('change', handler);
  };
}, []);
```

---

## 11. 정리

Permissions API는 단순한 상태 확인 도구를 넘어 **사용자 친화적이고 신뢰할 수 있는 웹 애플리케이션 프런트엔드 UX 구축의 필수 요소**입니다.

### 핵심 요약 체크리스트
- 💡 **사전 상태 조회**: `navigator.permissions.query()`를 통해 `granted`, `prompt`, `denied` 상태를 미리 판단하고 브라우저 팝업의 무분별한 조기 노출을 방지합니다.
- ⚡ **실시간 상태 반응**: `PermissionStatus`의 `change` 이벤트를 구독하여 사용자가 브라우저 주소창 락 메뉴에서 권한을 변경했을 때 즉시 화면 UI를 동기화합니다.
- 🎨 **상태별 맞춤 UI 설계**:
  - `prompt`: 권한 획득 목적을 설명하는 Pre-prompt 모달 안내.
  - `granted`: 무절차 기능 즉시 실행.
  - `denied`: 설정 변경 방법을 안내하는 모달/툴팁 유도.
- 🛡️ **크로스 브라우징 방어적 코딩**: Safari 및 Firefox의 일부 API 미지원 가능성에 대비해 `try...catch` 및 Feature Detection fallback을 반드시 구비합니다.

---

## 📚 12. 참고 자료

- [W3C Permissions API Specification (Candidate Recommendation)](https://www.w3.org/TR/permissions/)
- [MDN Web Docs: Permissions API](https://developer.mozilla.org/en-US/docs/Web/API/Permissions_API)
- [Chrome Developers: Chrome 116 One-Time Permissions UI](https://developer.chrome.com/blog/one-time-permissions/)
- [WebKit Blog: Safari 16.4 Release Notes (Permissions API Support)](https://webkit.org/blog/13966/webkit-features-in-safari-16-4/)
