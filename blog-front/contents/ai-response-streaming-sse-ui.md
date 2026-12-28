---
date: '2026-12-29'
title: 'AI 답변은 왜 한 글자씩 쪼개져서 화면에 뜰까: SSE 스트리밍 UI'
categories: ['AI', 'Web']
summary: '빙글빙글 로딩바 대신 글자 흐름 만들기'
thumbnail: './images/AI/ai-response-streaming-sse-ui.png'
comments: true
---
# AI 답변은 왜 한 글자씩 쪼개져서 화면에 뜰까: SSE 스트리밍 UI

> AI가 긴 문장을 끝까지 다 쓸 때까지 기다리지 않고, 만들어진 글자부터 브라우저 화면에 실시간으로 흘려보내는 원리와 웹 스트리밍 구현법을 다룹니다.

## 30초 요약
- **무엇인가요**: 대규모 언어 모델이 추론한 토큰(Token)을 서버 전송 이벤트(SSE, Server-Sent Events)를 통해 브라우저로 한 덩어리씩 연속해서 밀어주는 기법입니다.
- **왜 필요한가요**: 생성형 AI는 수백 글자를 완성하기까지 수초에서 수십 초가 걸리기 때문에, 전체를 한꺼번에 받으려 하면 사용자는 멈춘 화면을 보며 이탈합니다.
- **언제 쓰나요**: 챗봇, 요약 에이전트, 문서 생성기처럼 사용자와 마주하는 모든 생성형 웹 인터페이스에서 첫 글자 노출 체감 지연(TTFT)을 줄이고 싶을 때 사용합니다.

## AI 화면에서 로딩 스피너가 사라진 이유

우리가 게시판 글 목록을 조회하거나 날씨를 물어볼 때 웹은 단순한 왕복 구조를 사용합니다. 브라우저가 서버에 요청을 보내면, 데이터베이스에서 값을 긁어모아 100ms 안팎으로 완성된 JSON 데이터를 돌려줍니다. 이때는 화면 중앙에 빙글빙글 도는 스피너를 잠깐 띄워도 사용자 경험을 해치지 않습니다.

하지만 대규모 언어 모델(LLM)은 미리 계산된 정적 데이터를 반환하지 않습니다. 직전에 나온 낱말들을 바탕으로 다음 나올 글자 단위(토큰)의 확률을 매번 다시 계산합니다. 1,000자짜리 글을 완성하려면 수백 번의 순차적 계산 루프를 거쳐야 하므로, 전체 응답을 완성하는 데 5초에서 10초 이상 걸리기도 합니다.

만약 전통적인 단일 HTTP 방식으로 이를 처리한다면 어떻게 될까요? 사용자는 모델이 모든 답변 작성을 마칠 때까지 흰 화면이나 로딩 바만 멍하니 바라보아야 합니다. 네트워크 오류로 멈춘 것인지, 모델이 생각하고 있는 것인지 구별할 수도 없습니다.

![일반 HTTP 요청과 SSE 스트리밍의 응답 전달 방식 비교 다이어그램](./images/AI/ai-response-streaming-sse-ui-1.png)

이 문제를 해결하는 핵심 지표가 바로 **TTFT(Time to First Token)**, 즉 요청 후 첫 번째 토큰이 사용자 눈앞에 보이기까지 걸리는 시간입니다. 모델이 전체 문장을 끝마치지 못했더라도, 첫 번째 단어가 200~300ms 만에 화면에 타이핑되듯 나타나면 사용자는 AI가 내 질문에 즉시 반응하고 있음을 직관적으로 느낍니다. 이 첫 단어부터 문장 끝까지 글자를 물 흐르듯 화면으로 이어주는 핵심 통신 규약이 바로 SSE(Server-Sent Events)입니다.

## SSE는 왜 웹소켓 대신 AI의 표준이 되었을까

브라우저와 서버 간에 실시간 데이터를 주고받는 방식이라고 하면 흔히 웹소켓(WebSocket)을 먼저 떠올립니다. 하지만 ChatGPT, Claude 등 대다수의 생성형 AI 인터페이스는 웹소켓이 아니라 HTTP 기반의 SSE를 표준으로 채택하고 있습니다. 그 이유는 두 통신 방식의 구조적 차이에서 비롯됩니다.

### 1. 단방향 통신에 최적화된 단순함
웹소켓은 클라이언트와 서버가 서로 자유롭게 말을 주고받아야 하는 양방향(Full-duplex) 실시간 통신을 위해 만들어졌습니다. 온라인 멀티플레이 게임이나 여러 사용자가 동시에 그리는 공유 캔버스처럼 양쪽 모두가 빈번하게 데이터를 쏴야 할 때 유용합니다.

반면 AI와의 대화는 패턴이 단순합니다.
1. 사용자가 질문이나 프롬프트를 전송한다 (클라이언트 → 서버)
2. AI 모델이 글자를 순차적으로 밀어준다 (서버 → 클라이언트)

질문이 서버에 도착한 뒤에는 서버가 일방적으로 토큰을 아래로 흘려보내기만 하면 충분합니다. SSE는 일반 HTTP(HTTP/1.1, HTTP/2, HTTP/3) 연결 위에서 동작하는 단방향 스트리밍 기술이므로, 웹소켓처럼 복잡한 프로토콜 전환(Handshake)이나 별도의 프로토콜 터널링 설정이 필요하지 않습니다.

### 2. 네트워크 인프라와 캐시 친화성
웹소켓은 일반 HTTP 포트를 공유하더라도 프로토콜 자체가 `ws://`로 업그레이드되기 때문에 기업 방화벽, 역방향 프록시(Nginx, Envoy), 클라우드 엣지(Cloudflare 등)에서 연결이 끊기거나 타임아웃 세부 규칙을 별도로 관리해야 하는 번거로움이 있습니다.

반면 SSE는 요청 헤더에 `Accept: text/event-stream`, 응답 헤더에 `Content-Type: text/event-stream`을 붙인 일반 HTTP 응답입니다. 로드밸런서와 방화벽을 그대로 통과하며, 인증 토큰(Bearer Token)이나 쿠키 전달 방식도 기존 REST API와 완전히 동일하게 처리할 수 있습니다.

## SSE 데이터는 어떻게 생겼을까

서버-전송 이벤트(SSE) 규약은 사람이 눈으로 읽을 수 있는 아주 단순한 일반 텍스트 포맷을 따릅니다. 서버는 HTTP 연결을 끊지 않은 채로, 새 데이터가 생길 때마다 특정 접두사를 붙여 텍스트 라인을 전송합니다.

```text
event: message
data: 안녕

event: message
data: 하세요

event: message
data: , 오늘

event: done
data: [DONE]

```

규약의 핵심 규칙은 다음과 같습니다.
- 모든 필드는 줄바꿈(`\n`)으로 구분됩니다.
- 데이터 본문은 `data: ` 접두사 뒤에 적습니다.
- 하나의 완전한 이벤트 메시지가 끝났음을 알릴 때는 **빈 줄 하나(`\n\n`)**를 연달아 보냅니다.
- `event: ` 필드로 이벤트의 종류를 나눌 수 있어, 텍스트 데이터(`message`)와 추론 종료 신호(`done`), 에러 신호(`error`)를 브라우저가 쉽게 가려낼 수 있습니다.

현대 AI 백엔드는 보통 `data:` 뒤에 직렬화된 JSON 문자열을 담아 보냅니다. 예를 들어 OpenAI 호환 API는 아래와 같은 조각을 쏟아냅니다.

```text
data: {"choices": [{"delta": {"content": "반갑"}}]}

data: {"choices": [{"delta": {"content": "습니다"}}]}

data: [DONE]

```

## 프론트엔드에서 SSE를 받는 두 가지 방법

웹 브라우저에서 SSE 데이터를 받아내는 방식에는 전통적인 `EventSource` 웹 표준 API와 모던 `fetch` + `ReadableStream` 조합이 있습니다.

### EventSource API의 한계
브라우저에는 SSE를 다루기 위해 만들어진 내장 `EventSource` 인터페이스가 있습니다.

```javascript
const evtSource = new EventSource("/api/chat");
evtSource.onmessage = (event) => {
  console.log("받은 데이터:", event.data);
};
```

사용법은 매우 간단하지만, 생성형 AI 시스템에서는 치명적인 약점이 있습니다.
- **GET 요청만 가능합니다**: 질문 프롬프트, 시스템 지침, 이전 대화 기록처럼 수십 킬로바이트에 달하는 방대한 JSON 페이로드를 URL 쿼리 파라미터로 넘길 수 없습니다.
- **요청 헤더를 자유롭게 커스텀할 수 없습니다**: `Authorization: Bearer <TOKEN>` 같은 인증 헤더를 자바스크립트 레벨에서 기본 `EventSource`에 주입할 수 없습니다.

따라서 실무 AI 웹 애플리케이션에서는 거의 100% **`fetch()`의 POST 요청과 `ReadableStream`**을 직접 조합해 스트리밍을 처리합니다.

![ReadableStream 청크 수신부터 UTF-8 디코딩, 라인 버퍼링, UI 반영 흐름도](./images/AI/ai-response-streaming-sse-ui-2.png)

## 직접 만들어보는 스트리밍 클라이언트

외부 라이브러리 없이 순수 브라우저 API만을 이용해 AI 서버로부터 오는 SSE 스트림을 한 글자씩 받아 화면에 반영하는 견고한 구현체를 만들어 봅니다.

네트워크 통신에서 가장 중요한 점은 **네트워크 패킷(Chunk)의 경계와 SSE 라인의 경계가 일치하지 않는다**는 점입니다. 즉, `data: {"con` 까지만 먼저 잘려 들어오고, 그 뒤의 `tent": "안녕"}\n\n`은 다음 패킷으로 쪼개져 들어올 수 있습니다. 따라서 아직 줄바꿈(`\n`)을 만나지 못한 미완성 문자열은 버퍼에 보관해 두었다가 이어붙이는 로직이 반드시 필요합니다.

```javascript
async function streamAiResponse(prompt, onChunk, onDone, onError) {
  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "text/event-stream"
      },
      body: JSON.stringify({ prompt })
    });

    if (!response.ok) {
      throw new Error(`HTTP 오류 발생: ${response.status}`);
    }

    // 1. 응답 바디의 스트림 리더와 UTF-8 디코더 준비
    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }

      // 2. 바이트 청크를 문자열로 디코딩하여 버퍼에 누적
      buffer += decoder.decode(value, { stream: true });

      // 3. 줄바꿈을 기준으로 완전한 문장들을 분리
      const lines = buffer.split("\n");
      // 마지막 조각은 아직 덜 끝난 문장일 수 있으므로 버퍼에 보관
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith(":")) {
          // 빈 줄이나 SSE 주석은 건너뜁니다
          continue;
        }

        if (trimmed.startsWith("data: ")) {
          const dataStr = trimmed.slice(6);

          // 스트림 종료 규약 확인
          if (dataStr === "[DONE]") {
            onDone();
            return;
          }

          try {
            const parsed = JSON.parse(dataStr);
            const textChunk = parsed.choices?.[0]?.delta?.content ?? "";
            if (textChunk) {
              onChunk(textChunk);
            }
          } catch (e) {
            console.warn("JSON 파싱 대기 또는 파싱 오류:", dataStr);
          }
        }
      }
    }

    onDone();
  } catch (err) {
    onError(err);
  }
}
```

이제 React 컴포넌트나 순수 HTML에서 이 함수를 연결해 상태를 점진적으로 업데이트할 수 있습니다.

```javascript
// 사용 예시
const resultContainer = document.getElementById("output");

streamAiResponse(
  "타입스크립트의 장점을 3가지로 설명해줘",
  (chunk) => {
    // 글자가 들어올 때마다 이어붙여 타이핑 효과 구현
    resultContainer.textContent += chunk;
  },
  () => {
    console.log("답변 작성이 완료되었습니다.");
  },
  (err) => {
    console.error("에러 발생:", err);
  }
);
```

## 여기서 많이 막힌다: 실무 함정 4가지

스트리밍 UI를 구현할 때 로컬 환경에서는 잘 되다가 배포 후 프로덕션 서버에서 작동하지 않는 경우가 매우 흔합니다. 가장 빈번히 마주치는 4가지 함정을 정리합니다.

### 1. Nginx나 프록시의 응답 버퍼링(Buffering)
서버 코드에서 아무리 토큰 단위로 `res.write()`를 뿜어내도, 중간에 위치한 Nginx나 인프라 프록시가 "응답을 모아서 한 번에 보내야지" 하고 버퍼에 쌓아두면 스트리밍이 완전히 무력화됩니다. 사용자는 결국 몇 초 뒤에 한꺼번에 글자가 와르르 쏟아지는 현상을 겪게 됩니다.

이를 방지하기 위해 백엔드 응답 헤더에 프록시 버퍼링을 끄는 헤더를 명시해야 합니다.

```http
Content-Type: text/event-stream
Cache-Control: no-cache, no-transform
Connection: keep-alive
X-Accel-Buffering: no
```
`X-Accel-Buffering: no`는 Nginx에게 응답을 버퍼링하지 말고 즉시 클라이언트로 바이패스하라는 표준 지시어입니다.

### 2. 마크다운(Markdown) 파싱 중 깨진 문법 렌더링
AI는 마크다운 형식으로 자주 답변합니다. 예를 들어 볼드 텍스트(`**강조**`)나 코드 블록(```js)을 출력할 때, 토큰이 쪼개져 들어오는 도중에는 문법 기호가 미완성 상태가 됩니다.

첫 청크로 `**안`이 들어왔을 때 완성되지 않은 아스타리스크(`**`)를 그대로 HTML 마크다운 파서에 집어넣으면, 파서가 닫히지 않은 태그로 인식해 뒤따르는 전체 레이아웃 돔 트리가 일시적으로 깨지거나 깜빡거리는 현상이 발생합니다.

- **해결책**: 스트리밍 중에는 불완전한 구문도 유연하게 닫힌 태그로 추정해 처리해 주는 스트리밍 전용 파서(예: `marked`에 커스텀 렉서 결합)를 사용하거나, 마크다운 렌더링 주기를 RequestAnimationFrame(rAF) 단위로 스로틀링(Throttling)하여 브라우저 리플로우(Reflow) 부하를 줄여야 합니다.

### 3. 과도한 리액트 상태 업데이트와 브라우저 렉
모델이 초당 수십 개의 토큰을 쏟아낼 때마다 React의 `setText(prev => prev + chunk)`를 무작정 호출하면 1초에 수십 번의 가상 돔(Virtual DOM) 재조정 및 리렌더링이 일어납니다. 저사양 모바일 기기에서는 입력창과 전체 UI가 굳어버리는 메인 스레드 병목 현상이 발생합니다.

- **해결책**: 들어오는 토큰을 자바스크립트 메모리 변수(또는 `useRef`)에 쌓아두고, 브라우저가 화면을 그릴 준비가 되었을 때(`requestAnimationFrame` 타이밍) 16ms~50ms 간격으로 배치(Batch) 업데이트하는 기법이 필요합니다.

### 4. 사용자가 도중에 탭을 닫거나 새 질문을 했을 때(중단 처리)
답변이 길어질 때 사용자가 '답변 중단' 버튼을 누르거나 다른 페이지로 이탈할 수 있습니다. 이때 네트워크 연결을 끊어주지 않으면 백엔드의 LLM API는 끝까지 토큰을 계속 생성하여 불필요한 과금이 누적됩니다.

반드시 브라우저의 `AbortController`를 생성하여 `fetch`의 `signal` 옵션에 연결해야 합니다. 중단 버튼이 눌렸을 때 `controller.abort()`를 호출하면 즉시 HTTP 연결이 닫히고, 백엔드에서도 연결 종료 이벤트를 감지하여 상위 LLM 호출을 즉시 취소할 수 있습니다.

```javascript
const controller = new AbortController();

fetch("/api/chat", {
  method: "POST",
  signal: controller.signal,
  // ...
});

// 사용자가 멈춤 버튼을 누른 경우
stopButton.addEventListener("click", () => {
  controller.abort();
});
```

## 단어 단위 부드러운 애니메이션 만들기

단순히 텍스트를 이어붙이기만 하면 글자가 계단식으로 뚝뚝 끊겨 다소 거칠게 느껴질 수 있습니다. 최신 AI 앱들은 CSS를 이용해 새로 나타나는 텍스트에 부드러운 페이드인과 페이드업 효과를 살짝 가미합니다.

```css
@keyframes streamFadeIn {
  from {
    opacity: 0;
    transform: translateY(2px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.streaming-token {
  display: inline;
  animation: streamFadeIn 0.15s ease-out forwards;
}

/* 깜빡이는 타이핑 커서 효과 */
.streaming-cursor::after {
  content: "▋";
  display: inline-block;
  margin-left: 2px;
  vertical-align: baseline;
  animation: blink 1s step-start infinite;
}

@keyframes blink {
  50% {
    opacity: 0;
  }
}
```

스트리밍이 진행 중일 때는 답변 끝에 커서 클래스를 붙여두고, 스트림이 완료(`[DONE]`)되는 순간 커서를 제거하면 사람이 실시간으로 타이핑하고 있는 듯한 자연스러운 생동감을 완성할 수 있습니다.

## 정리

1. **체감 지연 해소**: 생성형 AI는 전체 응답을 만드는 데 오랜 시간이 걸리므로, 첫 번째 단어가 나오자마자 브라우저로 쏴주는 스트리밍 UI가 사용자 경험의 기본값입니다.
2. **SSE의 경제성**: 양방향 소켓 연결 없이도 일반 HTTP 위에서 단방향 텍스트 스트림을 가볍고 안전하게 구현할 수 있습니다.
3. **경계 처리와 프록시 점검**: 네트워크 버퍼의 임의 절단에 대비한 줄바꿈 버퍼링 로직을 갖추고, Nginx의 `X-Accel-Buffering: no` 설정과 `AbortController` 취소 처리를 누락하지 않아야 합니다.

## 참고 자료
- [MDN Web Docs: Server-sent events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events)
- [MDN Web Docs: Using readable streams](https://developer.mozilla.org/en-US/docs/Web/API/Streams_API/Using_readable_streams)
- [Fetch Living Standard: ReadableStream in Response](https://fetch.spec.whatwg.org/#body-mixin)
