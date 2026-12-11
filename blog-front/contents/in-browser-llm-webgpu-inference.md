---
date: '2026-12-12'
title: '서버 없이 브라우저에서 언어 모델을 돌릴 수 있을까'
categories: ['AI', 'Web']
summary: '내 GPU로 브라우저에서 직접 돌리는 작은 AI'
thumbnail: './images/AI/in-browser-llm-webgpu-inference.png'
comments: true
---
# 서버 없이 브라우저에서 언어 모델을 돌릴 수 있을까

> 중앙 서버로 한 글자도 보내지 않고, 사용자의 웹 브라우저 안에서 그래픽카드를 직접 사용해 언어 모델을 돌리는 방법을 알아봅니다.

## 30초 요약
- **무엇인가요**: 차세대 웹 그래픽 표준인 WebGPU를 활용해 별도 네이티브 프로그램 설치 없이 브라우저 탭 안에서 양자화된 소형 언어 모델(sLLM)을 고속으로 직접 실행하는 기술입니다.
- **왜 필요한가요**: 백엔드 추론 GPU 클러스터 유지비와 토큰 API 호출 비용을 0원으로 만들고, 민감한 개인정보나 기밀 데이터가 네트워크 패킷 형태로 클라우드에 전송되는 위험을 물리적으로 차단합니다.
- **언제 쓰나요**: 엄격한 망분리 및 오프라인 환경, 기밀 문서를 다루는 기업용 웹 에디터, PII(개인식별정보) 필터링, 그리고 고정 서버 운영비 감당이 어려운 B2C 대규모 무료 서비스에 적합합니다.

---

## 질문 하나 던지면 왜 서버 청구서가 올라갈까요

우리가 웹 애플리케이션에 대화형 AI나 문서 요약 기능을 구현할 때 채택하는 기본 아키텍처는 대부분 클라우드 API 중계 방식이었습니다. 브라우저에서 텍스트를 입력받으면, 백엔드 서버가 이를 검증한 뒤 OpenAI, Anthropic 등의 모델 제공자 엔드포인트로 넘깁니다. 클라우드에서 토큰을 계산해 서버로 스트리밍하고, 서버가 이를 브라우저로 SSE(Server-Sent Events)나 WebSocket을 통해 전달하는 방식입니다.

이 전통적인 클라우드 중앙 집중식 추론 구조는 3가지 실무적 한계를 마주합니다.

### 1. 지수함수적으로 증가하는 인프라 비용

상용 LLM API는 입출력 토큰 단위로 과금됩니다. 월간 활성 사용자(MAU)가 증가할수록 인프라 청구서는 선형을 넘어 지수함수적으로 치솟습니다.

| 운영 규모 (MAU) | 일일 평균 요청 수 (유저당 5회) | 월간 토큰 소비량 (요청당 1,500 토큰) | 월 예상 API 비용 (입력 $0.15/1M, 출력 $0.6/1M 기준) |
| :--- | :--- | :--- | :--- |
| **1,000명** | 5,000건 | 2억 2,500만 토큰 | 약 $84 (약 11만 원) |
| **10,000명** | 50,000건 | 22억 5,000만 토큰 | 약 $840 (약 115만 원) |
| **100,000명** | 500,000건 | 225억 토큰 | 약 $8,437 (약 1,160만 원) |
| **1,000,000명** | 5,000,000건 | 2,250억 토큰 | 약 $84,375 (약 1억 1,600만 원) |

수익 모델이 명확하지 않은 무료 서비스나 사이드 프로젝트에 사용자가 몰릴 경우, 인프라 비용 감당이 불가능해져 서비스를 강제 중단해야 하는 상황이 발생합니다.

### 2. 규제 준수(Compliance)와 데이터 프라이버시

엔터프라이즈 환경에서 데이터 유출 방지는 타협할 수 없는 과제입니다. 사용자가 입력창에 붙여넣는 데이터에는 주민등록번호, 계좌 정보, 사내 소스코드, 특허 문서 초안 등 외부 서버로 나가서는 안 되는 데이터가 빈번히 포함됩니다. 

SOC 2, GDPR, HIPAA, 금융보안원 가이드라인을 준수하려면 데이터 전송 구간 암호화(In-Transit), 저장소 암호화(At-Rest), 모델 제공자의 데이터 무학습 보증 계약(Zero Data Retention)이 필수적입니다. 데이터가 물리적으로 클라이언트 단말 내부 메모리를 벗어나지 않는 온디바이스(On-Device) 방식은 이러한 규제 부담을 원천적으로 해결합니다.

### 3. 네트워크 왕복 시간(RTT)과 가용성

클라우드 기반 LLM은 첫 번째 토큰이 화면에 표시되기까지의 시간(TTFT: Time to First Token)이 물리적 네트워크 상태에 크게 좌우됩니다. 브라우저에서 리전 서버까지의 RTT(Round Trip Time), 게이트웨이 큐 대기 시간, 모델 인퍼런스 큐 지연이 누적되어 네트워크 상태가 나쁜 모바일 환경에서는 2~4초 이상의 지연이 발생합니다. 지하철, 항공기, 선박 등 오프라인 환경에서는 서비스 자체가 중단됩니다.

"클라이언트의 강력한 CPU와 GPU 자원을 브라우저 환경에서 직접 활용해 추론을 돌릴 수 없을까?"라는 발상이 실현되기 어려웠던 이유는, 자바스크립트 엔진의 단일 스레드 구조와 WebAssembly(WASM)의 순수 CPU 연산 성능 한계 때문이었습니다.

이 병목을 걷어낸 핵심 기술이 바로 **WebGPU**입니다.

![클라우드 API 호출 방식과 WebGPU 로컬 추론 방식의 비교 다이어그램](./images/AI/in-browser-llm-webgpu-inference-1.png)

---

## WebGPU는 WebGL과 무엇이 다를까요

브라우저에서 GPU 연산을 다루기 위해 과거에는 WebGL(Web Graphics Library)을 주로 사용했습니다. 그러나 WebGL은 태생적인 구조적 한계로 인해 대규모 병렬 수학 연산을 수행하는 딥러닝 추론용으로는 심각한 비효율을 안고 있었습니다.

### WebGL vs WebGPU 기술 사양 비교

| 비교 항목 | WebGL 2.0 | WebGPU |
| :--- | :--- | :--- |
| **기반 저수준 API** | OpenGL ES 3.0 (1990년대 레거시 설계) | DirectX 12, Metal, Vulkan (차세대 저수준 API) |
| **파이프라인 구조** | 그래픽 렌더링 파이프라인 단일 지원 | **렌더 파이프라인**과 **컴퓨트 파이프라인**의 분리 |
| **연산 방식 (GPGPU)** | 텍스처(Texture)와 픽셀 셰이더를 통한 우회 트릭 | **컴퓨트 셰이더(Compute Shader)** 네이티브 실행 |
| **셰이더 언어** | GLSL (OpenGL Shading Language) | **WGSL (WebGPU Shading Language)** |
| **공유 메모리** | 지원하지 않음 | **Workgroup Shared Memory (16KB~32KB)** 지원 |
| **멀티스레딩** | Web Worker 지원 불완전, 컨텍스트 스위칭 오버헤드 | **Web Worker에서 완전 비동기/멀티스레드 지원** |
| **커맨드 제출** | 즉시 모드(Immediate mode) 드라이버 오버헤드 | 커맨드 버퍼 기록 후 **일괄 제출(Batch Submit)** |

### WebGL의 텍스처 인코딩 트릭과 WebGPU의 순수 연산

WebGL로 행렬 연산(GEMM: General Matrix Multiply)을 수행하려면, 행렬의 부동소수점 데이터(FP32)를 강제로 이미지의 RGBA 픽셀 색상 값(0~255 또는 부동소수점 텍스처)으로 패킹해야 했습니다. GPU 내부에서는 렌더링 엔진을 속여 가상 평면(Quad) 위에 픽셀을 그리는 척하면서 프래그먼트 셰이더 내부에서 수학 연산을 수행했습니다. 이로 인해 메모리 대역폭 낭비와 포맷 변환 오버헤드가 막대했습니다.

반면 WebGPU는 그래픽 렌더링 단계(버텍스, 래스터라이저, 프래그먼트)를 완전히 건너뛰는 **컴퓨트 파이프라인(Compute Pipeline)**을 제공합니다. 개발자는 임의의 1차원/2차원 버퍼를 직접 GPU 메모리에 할당하고, 수만 개의 스레드를 그리드 단위로 할당하여 순수 수학 연산만 실행할 수 있습니다.

### WGSL 행렬 곱셈 컴퓨트 셰이더 예제

아래는 LLM의 기본 연산인 행렬 곱셈($C = A \times B$)을 처리하는 표준적인 WGSL 셰이더의 기본 구조입니다. 고속 공유 메모리(`var<workgroup>`)를 활용해 글로벌 VRAM 접근 빈도를 낮추는 구조를 보여줍니다.

```wgsl
// matmul.wgsl: 타일링(Tiling) 기법을 사용한 고속 행렬 곱셈
struct Uniforms {
  M: u32,
  N: u32,
  K: u32,
};

@group(0) @binding(0) var<uniform> uniforms: Uniforms;
@group(0) @binding(1) var<storage, read> matrixA: array<f32>;
@group(0) @binding(2) var<storage, read> matrixB: array<f32>;
@group(0) @binding(3) var<storage, read_write> matrixC: array<f32>;

const TILE_SIZE: u32 = 16u;
var<workgroup> tileA: array<array<f32, TILE_SIZE>, TILE_SIZE>;
var<workgroup> tileB: array<array<f32, TILE_SIZE>, TILE_SIZE>;

@compute @workgroup_size(16, 16, 1)
fn main(
  @builtin(global_invocation_id) global_id: vec3<u32>,
  @builtin(local_invocation_id) local_id: vec3<u32>
) {
  let row = global_id.y;
  let col = global_id.x;
  var sum = 0.0;

  let numTiles = (uniforms.K + TILE_SIZE - 1u) / TILE_SIZE;

  for (var t = 0u; t < numTiles; t = t + 1u) {
    // 글로벌 VRAM에서 고속 로컬 Workgroup Shared Memory로 데이터 복사
    let aCol = t * TILE_SIZE + local_id.x;
    if (row < uniforms.M && aCol < uniforms.K) {
      tileA[local_id.y][local_id.x] = matrixA[row * uniforms.K + aCol];
    } else {
      tileA[local_id.y][local_id.x] = 0.0;
    }

    let bRow = t * TILE_SIZE + local_id.y;
    if (bRow < uniforms.K && col < uniforms.N) {
      tileB[local_id.y][local_id.x] = matrixB[bRow * uniforms.N + col];
    } else {
      tileB[local_id.y][local_id.x] = 0.0;
    }

    // 워크그룹 내 모든 스레드의 메모리 복사가 완료될 때까지 동기화 배리어
    workgroupBarrier();

    // 로컬 메모리 기반 곱셈 누적 (글로벌 메모리 대비 지연 시간 10배 이상 단축)
    for (var k = 0u; k < TILE_SIZE; k = k + 1u) {
      sum = sum + tileA[local_id.y][k] * tileB[k][local_id.x];
    }

    workgroupBarrier();
  }

  // 최종 결과값을 행렬 C에 저장
  if (row < uniforms.M && col < uniforms.N) {
    matrixC[row * uniforms.N + col] = sum;
  }
}
```

WebGPU는 이러한 워크그룹 공유 메모리(`workgroupBarrier()`) 제어권을 자바스크립트 레벨에서 완전히 개방했기 때문에, 트랜스포머 아키텍처의 핵심인 Multi-Head Self-Attention 및 Feed-Forward 연산을 데스크톱 네이티브 프레임워크와 유사한 수준의 효율로 구현할 수 있게 되었습니다.

---

## 수 기가바이트의 모델을 브라우저에 어떻게 올릴까요

브라우저 내 구동을 가로막던 가장 큰 장벽은 '모델 가중치 용량'이었습니다. Meta의 Llama 3 8B 모델을 원본 FP16(16비트 부동소수점) 포맷으로 다운로드하려면 약 16GB의 네트워크 트래픽과 VRAM이 필요합니다. 이는 상용 웹 서비스 관점에서 로딩 자체가 불가능한 크기입니다.

이 장벽은 **1) 소형 특화 모델(sLLM)의 급격한 성능 향상**과 **2) 저비트 정밀 양자화(Low-bit Quantization)**의 결합으로 무너졌습니다.

### 1. 양자화 정밀도와 메모리 요구량의 상관관계

양자화는 가중치의 정밀도를 낮추어 표현하는 기법입니다. FP16(2바이트) 대신 4비트(0.5바이트) 정수 포맷을 채택하면 파일 크기와 추론 시 필요한 메모리 대역폭이 산술적으로 75% 감소합니다.

| 양자화 포맷 | 비트 수 | 파라미터 1B당 가중치 용량 | 0.5B 모델 크기 | 1.5B 모델 크기 | 성능 보존율 (Perplexity 기준) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **FP32 (단정밀도)** | 32-bit | 약 4.0 GB | 약 2.0 GB | 약 6.0 GB | 100% (베이스라인) |
| **FP16 (반정밀도)** | 16-bit | 약 2.0 GB | 약 1.0 GB | 약 3.0 GB | 99.9% 보존 |
| **INT8 (8비트 정수)** | 8-bit | 약 1.0 GB | 약 500 MB | 약 1.5 GB | 99.5% 보존 |
| **INT4 (AWQ / GPTQ)**| 4-bit | 약 0.55 GB | **약 280 MB** | **약 850 MB** | 96~98% 보존 |
| **Q4_K_M (GGUF 4비트)**| 가변 4-bit| 약 0.60 GB | 약 320 MB | 약 920 MB | 97~98.5% 보존 |

0.5B~1.5B 수준의 최신 sLLM(예: Qwen 2.5, SmolLM2, Llama 3.2 1B)을 4비트 양자화하면 300MB~800MB 범위로 압축됩니다. 이는 사용자가 대형 웹 게임이나 고화질 동영상 플랫폼에 진입할 때 다운로드받는 리소스 용량과 큰 차이가 없는 수준입니다.

### 2. 컨텍스트 길이에 따른 KV Cache 메모리 계산 공식

추론 시 가중치 용량 외에 반드시 계산해야 하는 숨겨진 메모리가 있습니다. 바로 이전에 생성된 토큰들의 어텐션 상태를 저장하는 **KV Cache(Key-Value Cache)**입니다.

KV Cache의 메모리 요구량은 다음 공식으로 계산됩니다.

$$\text{Memory}_{\text{KVCache}} = 2 \times \text{Layers} \times \text{Heads} \times \text{HeadDim} \times \text{SeqLen} \times \text{Precision (Bytes)}$$

예를 들어, Llama 3.2 1B 모델(32개 레이어, 8개 KV 헤드, 64 헤드 차원, FP16 정밀도)에서 대화 길이가 늘어날 때 필요한 KV Cache 메모리 변화는 다음과 같습니다.

| 컨텍스트 길이 (SeqLen) | 순수 모델 가중치 (INT4) | KV Cache 메모리 (FP16) | 총 VRAM 점유량 | 브라우저 충돌 위험도 |
| :--- | :--- | :--- | :--- | :--- |
| **512 토큰** | 700 MB | 33.5 MB | 약 733.5 MB | 매우 안전 |
| **2,048 토큰** | 700 MB | 134.2 MB | 약 834.2 MB | 안전 |
| **4,096 토큰** | 700 MB | 268.4 MB | 약 968.4 MB | 보통 |
| **8,192 토큰** | 700 MB | 536.8 MB | 약 1,236.8 MB | 주의 (모바일 탭 크래시) |
| **16,384 토큰** | 700 MB | 1,073.7 MB | 약 1,773.7 MB | 심각 (대부분 탭 강제 종료) |

웹 브라우저 환경에서는 메모리 누수를 방지하기 위해 컨텍스트 윈도우 길이를 적절히 슬라이스하거나, 어텐션 가중치를 INT8/INT4로 양자화하여 캐시 크기를 줄여야 합니다.

![모델 캐시 적재부터 셰이더 연산과 스트리밍 출력까지의 파이프라인](./images/AI/in-browser-llm-webgpu-inference-2.png)

### 3. 브라우저 스토리지와 GPU 버퍼 전송 메커니즘

수백 메가바이트의 바이너리 데이터를 웹에서 다룰 때, 매번 CDN에서 다운로드할 수는 없습니다. 브라우저 런타임은 다음과 같은 순서로 데이터를 다룹니다.

1. **Origin Private File System (OPFS)**: 과거 IndexedDB나 Cache API는 대용량 바이너리 파일을 다룰 때 브라우저 락(Lock)이나 트랜잭션 오버헤드로 인해 읽기 속도가 초당 수십 MB에 불과했습니다. 반면 OPFS는 가상화된 파일 시스템에 직접 바이트 스트림을 쓰고 읽을 수 있어 네이티브 파일 I/O 속도에 근접합니다.
2. **청크 분할 스트리밍 다운로드**: 서버로부터 대용량 ONNX/SafeTensors 파일을 가져올 때 `ReadableStream`을 통해 가중치 조각을 수신하는 즉시 OPFS에 동기화합니다.
3. **GPUBuffer 매핑 전송**: 디스크에 캐시된 모델 바이너리는 시스템 RAM으로 불러온 뒤, `device.createBuffer()`와 `queue.writeBuffer()`를 거쳐 GPU 전용 VRAM 공간으로 직접 맵핑됩니다.

---

## 직접 해보기: Transformers.js로 구현하는 브라우저 번역기

웹 환경에서 WebGPU 기반 AI 모델을 다루는 가장 표준적인 라이브러리는 Hugging Face의 `@huggingface/transformers` (v3+)입니다. WebAssembly로 컴파일된 ONNX Runtime Web을 백엔드로 사용하며, 번거로운 WGSL 셰이더 작성 없이 고수준 API로 추론 파이프라인을 구축할 수 있습니다.

단순 실행 예제가 아닌, **1) WebGPU 하드웨어 스펙 정밀 감지**, **2) OPFS 영구 캐싱**, **3) 비동기 스트리밍 추론**을 포함한 실무 코드를 구성해 보겠습니다.

### 프로젝트 초기화 및 의존성 설정

```bash
npm install @huggingface/transformers
```

### 1. WebGPU 하드웨어 및 한계치(Limits) 검증 유틸리티

모든 WebGPU 구현체가 동일한 사양을 지원하지 않습니다. 특히 모바일 GPU는 셰이더 저장 버퍼 크기나 바인딩 용량에 엄격한 제한이 있습니다.

```typescript
// gpuChecker.ts
export interface GPUCapability {
  supported: boolean;
  adapterInfo?: GPUAdapterInfo;
  maxBufferSizeMB?: number;
  maxStorageBufferBindingSizeMB?: number;
  errorMessage?: string;
}

export async function checkWebGPUSupport(): Promise<GPUCapability> {
  if (!navigator.gpu) {
    return {
      supported: false,
      errorMessage: 'WebGPU API가 이 브라우저에 구현되어 있지 않습니다. Chrome 113+ 또는 Edge 최신 버전을 권장합니다.'
    };
  }

  try {
    // 고성능 그래픽 장치 요청 (내장 그래픽 대신 외장 GPU 우선 선택)
    const adapter = await navigator.gpu.requestAdapter({
      powerPreference: 'high-performance'
    });

    if (!adapter) {
      return {
        supported: false,
        errorMessage: '적합한 GPU 어댑터를 초기화할 수 없습니다. 시스템 드라이버를 확인하세요.'
      };
    }

    const info = await adapter.requestAdapterInfo();
    const limits = adapter.limits;

    const maxBufferSizeMB = Math.floor(limits.maxBufferSize / (1024 * 1024));
    const maxStorageBufferBindingSizeMB = Math.floor(limits.maxStorageBufferBindingSize / (1024 * 1024));

    // LLM 실행을 위한 최소 하드웨어 리밋 검증 (단일 버퍼 최소 256MB 지원 여부)
    if (maxStorageBufferBindingSizeMB < 256) {
      return {
        supported: false,
        adapterInfo: info,
        errorMessage: `GPU 메모리 바인딩 한계가 너무 낮습니다. (최대 ${maxStorageBufferBindingSizeMB}MB 지원, 최소 256MB 필요)`
      };
    }

    return {
      supported: true,
      adapterInfo: info,
      maxBufferSizeMB,
      maxStorageBufferBindingSizeMB
    };
  } catch (error) {
    return {
      supported: false,
      errorMessage: `WebGPU 초기화 실패: ${(error as Error).message}`
    };
  }
}
```

### 2. 백그라운드 Web Worker 파이프라인 구현

브라우저 메인 스레드에서 모델을 직접 로드하면 토크나이저 연산 시 화면 UI가 완전히 멈춥니다. 따라서 모델 로딩과 추론은 반드시 `Web Worker` 스레드로 분리해야 합니다.

```javascript
// worker.js: 모델 로딩 및 인퍼런스 전담 워커
import { pipeline, env, TextStreamer } from '@huggingface/transformers';

// 브라우저 캐시 환경 설정
env.allowLocalModels = false;
env.useBrowserCache = true; // Cache API 및 OPFS 내부 활용

let generator = null;

self.onmessage = async (event) => {
  const { type, payload } = event.data;

  if (type === 'INIT') {
    try {
      self.postMessage({ type: 'STATUS', message: '가중치 다운로드 및 GPU 파이프라인 구성 중...' });

      generator = await pipeline(
        'text-generation',
        'onnx-community/Qwen2.5-0.5B-Instruct',
        {
          device: 'webgpu',
          dtype: 'q4', // 4비트 양자화 모델 지정
          progress_callback: (progress) => {
            if (progress.status === 'progress') {
              self.postMessage({
                type: 'PROGRESS',
                file: progress.file,
                loaded: progress.loaded,
                total: progress.total,
                percent: Math.round((progress.loaded / progress.total) * 100)
              });
            } else if (progress.status === 'ready') {
              self.postMessage({ type: 'STATUS', message: `${progress.file} 로드 완료` });
            }
          }
        }
      );

      self.postMessage({ type: 'READY' });
    } catch (error) {
      self.postMessage({ type: 'ERROR', message: error.message });
    }
  }

  if (type === 'GENERATE') {
    if (!generator) {
      self.postMessage({ type: 'ERROR', message: '모델이 아직 초기화되지 않았습니다.' });
      return;
    }

    const { prompt, systemPrompt, maxTokens, temperature } = payload;

    const messages = [
      { role: 'system', content: systemPrompt || 'You are an expert translator. Translate text accurately and naturally.' },
      { role: 'user', content: prompt }
    ];

    try {
      // 실시간 토큰 방출을 위한 커스텀 스트리머 구성
      const streamer = new TextStreamer(generator.tokenizer, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: (tokenText) => {
          self.postMessage({ type: 'TOKEN', token: tokenText });
        }
      });

      const startTime = performance.now();

      const output = await generator(messages, {
        max_new_tokens: maxTokens || 256,
        temperature: temperature || 0.3,
        do_sample: temperature > 0,
        top_k: 20,
        streamer: streamer
      });

      const totalTimeSec = (performance.now() - startTime) / 1000;
      const generatedTokens = output[0].generated_text.at(-1).content.length; // 대략적인 토큰 수

      self.postMessage({
        type: 'COMPLETE',
        fullText: output[0].generated_text.at(-1).content,
        metrics: {
          durationSec: totalTimeSec.toFixed(2),
          tokensPerSec: (generatedTokens / totalTimeSec).toFixed(2)
        }
      });
    } catch (error) {
      self.postMessage({ type: 'ERROR', message: `추론 중단: ${error.message}` });
    }
  }
};
```

### 3. 메인 스레드 UI 컨트롤러 및 제어 루프

메인 스레드는 UI 렌더링, 사용자 입력 처리, 다운로드 진행률 바 업데이트만 전담하여 부드러운 60fps 인터랙션을 유지합니다.

```typescript
// main.ts: UI 이벤트 리스너 및 워커 바인딩
import { checkWebGPUSupport } from './gpuChecker';

const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });

const downloadSection = document.getElementById('download-progress')!;
const progressBar = document.getElementById('progress-bar') as HTMLProgressElement;
const statusText = document.getElementById('status-text')!;
const inputTextArea = document.getElementById('input-text') as HTMLTextAreaElement;
const outputContainer = document.getElementById('output-text')!;
const submitButton = document.getElementById('submit-btn') as HTMLButtonElement;

async function bootstrap() {
  submitButton.disabled = true;

  // 1. WebGPU 하드웨어 가용성 체크
  const checkResult = await checkWebGPUSupport();
  if (!checkResult.supported) {
    statusText.innerText = `실행 불가: ${checkResult.errorMessage}`;
    return;
  }

  statusText.innerText = `GPU 감지 완료: ${checkResult.adapterInfo?.vendor} (${checkResult.adapterInfo?.architecture || 'Unknown'}). 모델 초기화 중...`;

  // 2. 워커에 모델 초기화 지시
  worker.postMessage({ type: 'INIT' });
}

// 워커 메시지 프로토콜 핸들러
worker.onmessage = (event) => {
  const { type, message, file, percent, token, fullText, metrics } = event.data;

  switch (type) {
    case 'STATUS':
      statusText.innerText = message;
      break;

    case 'PROGRESS':
      downloadSection.style.display = 'block';
      progressBar.value = percent;
      statusText.innerText = `다운로드 중... [${file}]: ${percent}%`;
      break;

    case 'READY':
      downloadSection.style.display = 'none';
      statusText.innerText = '엔진 준비 완료. 번역을 시작할 수 있습니다.';
      submitButton.disabled = false;
      break;

    case 'TOKEN':
      // 브라우저 렌더링 틱에 맞춰 실시간 텍스트 누적
      outputContainer.innerText += token;
      break;

    case 'COMPLETE':
      statusText.innerText = `생성 완료: ${metrics.durationSec}초 소요 (초당 약 ${metrics.tokensPerSec} 토큰)`;
      submitButton.disabled = false;
      break;

    case 'ERROR':
      statusText.innerText = `오류 발생: ${message}`;
      submitButton.disabled = false;
      break;
  }
};

// 번역 트리거 함수
submitButton.addEventListener('click', () => {
  const sourceText = inputTextArea.value.trim();
  if (!sourceText) return;

  outputContainer.innerText = '';
  submitButton.disabled = true;
  statusText.innerText = '로컬 GPU 추론 진행 중...';

  worker.postMessage({
    type: 'GENERATE',
    payload: {
      prompt: `Translate the following Korean text to natural, fluent English:\n\n${sourceText}`,
      systemPrompt: 'You are a professional translator. Provide only the translated English sentence without any extra explanations.',
      maxTokens: 512,
      temperature: 0.1
    }
  });
});

bootstrap();
```

---

## 여기서 많이 막힌다: 실무에서 마주치는 현실적인 벽

브라우저 내 WebGPU 추론 기술을 상용 서비스에 적용할 때 엔지니어들이 가장 자주 겪는 장애 사례와 그에 대한 아키텍처적 대응책을 정리합니다.

### 1. `device.lost` 에러와 브라우저 탭 강제 종료

사용자가 추론 도중 다른 탭으로 이동하거나, 윈도우 창 크기를 조절하거나, OS가 화면 보호기 모드로 진입하면 GPU 디바이스 컨텍스트가 초기화되면서 `GPUDevice.lost` 이벤트가 트리거됩니다.

```javascript
// WebGPU 디바이스 복구 핸들러 등록 패턴
device.lost.then((info) => {
  console.error(`WebGPU 디바이스 소실 발생. 원인: ${info.reason}, 메시지: ${info.message}`);
  
  if (info.reason !== 'destroyed') {
    // 디바이스 재생성 및 모델 파이프라인 재구축 시도
    reinitializePipeline();
  }
});
```

특히 VRAM 한도를 초과하면 브라우저는 별도의 예외 처리 기회조차 주지 않고 해당 탭의 렌더러 프로세스를 강제 종료(OOM Crash)합니다. 

- **실무 대응책**: 대화 턴이 끝날 때마다 사용하지 않는 텐서 및 임베딩 캐시 버퍼의 `.destroy()` 메서드를 명시적으로 호출해야 합니다. 자바스크립트의 가비지 컬렉터(GC)는 VRAM 자원의 해제 타이밍을 알지 못하므로 수동 관리가 필요합니다.

```javascript
// 메모리 해제 명시적 호출
function cleanUpTensor(gpuBuffer) {
  if (gpuBuffer && typeof gpuBuffer.destroy === 'function') {
    gpuBuffer.destroy(); // VRAM 즉시 반환
  }
}
```

### 2. 크로스 오리진 격리(COOP/COEP)와 멀티스레딩 성능

브라우저 환경에서 토크나이저와 어텐션 연산 병렬 처리를 극대화하기 위해 WebAssembly 기반 스레딩(`SharedArrayBuffer`)을 사용하는 경우가 많습니다. 이때 웹 서버 응답 헤더에 크로스 오리진 격리 정책이 빠져 있으면 보안 정책상 `SharedArrayBuffer`가 완전히 비활성화되어 추론 속도가 최대 5~10배 저하됩니다.

- **실무 대응책**: 서비스 웹 서버(Nginx, Caddy, Cloudflare 등)에 다음 HTTP 헤더를 반드시 주입해야 합니다.

```http
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

### 3. 모바일 기기의 발열, 스로틀링, 그리고 하드웨어 파편화

데스크톱 환경의 고성능 외장 그래픽카드(RTX 3060 이상)에서는 1.5B 모델 기준 초당 25~45 토큰 이상의 쾌적한 속도를 보여줍니다. 반면 스마트폰이나 태블릿 같은 모바일 장비에서는 심각한 성능 편차와 발열 문제가 나타납니다.

| 디바이스 플랫폼 | GPU 칩셋 | 사용 모델 | 첫 토큰 지연 (TTFT) | 생성 속도 (Tokens/s) | 발열 및 스로틀링 특이사항 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **데스크톱 PC** | NVIDIA RTX 4070 | Qwen 2.5 1.5B (Q4) | 45ms | 58.2 t/s | 장시간 구동 시에도 안정적 |
| **M2 MacBook Air** | Apple Silicon M2 (통합 16GB) | Llama 3.2 1B (Q4) | 120ms | 31.5 t/s | 팬리스 모델 기준 10분 연속 사용 시 15% 감속 |
| **최신 플래그십 폰** | Snapdragon 8 Gen 3 | SmolLM2 360M (Q4) | 280ms | 18.4 t/s | 3분 이상 연속 대화 시 배터리 온도 급상승 |
| **보급형 스마트폰** | Mali-G57 (중저가 AP) | SmolLM2 135M (Q4) | 1,850ms | 3.2 t/s | 실사용 불가 수준, 탭 메모리 부족 크래시 빈번 |

모바일 웹 환경에서는 사용자의 배터리 소모와 기기 발열에 대한 불만이 즉각적으로 터져 나올 수 있습니다. 따라서 모바일 기기 접속 시에는 0.5B 이하 초경량 모델로 전환하거나 클라우드 폴백으로 유도하는 분기 로직이 필수적입니다.

### 4. 하이브리드 폴백(Fallback) 라우팅 아키텍처

로컬 WebGPU 환경이 모든 사용자에게 완벽하게 작동할 수는 없습니다. 따라서 프로덕션 아키텍처는 **클라이언트 환경 점진적 향상(Progressive Enhancement)** 기법을 따라야 합니다.

```typescript
// hybridInferenceRouter.ts: 인프라 라우팅 분기 로직
export async function executeInference(prompt: string, onToken: (t: string) => void) {
  const gpuStatus = await checkWebGPUSupport();
  const isMobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
  const isCacheReady = await checkIfModelCached('Qwen2.5-0.5B-Instruct-q4');

  // 1. 데스크톱이면서 이미 모델이 캐시되어 있거나 고성능 환경인 경우 -> 브라우저 로컬 추론
  if (gpuStatus.supported && !isMobile && isCacheReady) {
    try {
      console.log('실행 경로: 클라이언트 WebGPU 로컬 추론');
      return await runLocalWebGPUInference(prompt, onToken);
    } catch (err) {
      console.warn('로컬 WebGPU 추론 실패, 서버 폴백으로 전환합니다.', err);
    }
  }

  // 2. 모바일, 저사양 기기, WebGPU 미지원 브라우저, 캐시 미완료 사용자 -> 서버 API 중계
  console.log('실행 경로: 중앙 클라우드 API 추론 (폴백)');
  return await runServerFallbackAPI(prompt, onToken);
}
```

### 아키텍처 비교 종합 분석

| 아키텍처 유형 | 브라우저 WebGPU (온디바이스) | 전통적 중앙 클라우드 API | 하이브리드 적응형 라우팅 (권장) |
| :--- | :--- | :--- | :--- |
| **인프라 비용** | **0원 (클라이언트 자원 100% 활용)** | 유저 수 및 토큰당 비용 발생 | 로컬 처리율(약 60~70%)만큼 서버 비용 절감 |
| **네트워크 비의존성** | **완전한 오프라인 작동 가능** | 인터넷 연결 필수 | 오프라인 시 로컬 모드로 자동 전환 |
| **데이터 기밀성** | **단말기 외부 유출 절대 없음** | 네트워크 전송 구간 보안 관리 필요 | 민감 데이터 모드 선택 시 로컬만 강제 가능 |
| **초기 로딩 경험** | 모델 가중치(300MB+) 첫 로드 지연 | 지연 없음 (즉시 첫 화면 렌더링) | 최초 진입 시 서버 API, 백그라운드 캐시 완료 후 로컬 전환 |
| **단말기 사양 요구도** | 높음 (GPU 가속 필수, VRAM 의존) | 낮음 (구형 스마트폰에서도 작동) | 단말 성능에 맞추어 최적 엔진 자동 선택 |
| **모델 업데이트** | 클라이언트 캐시 무효화 절차 필요 | 서버 배포 즉시 모든 유저 반영 | 서버 엔진 즉시 반영, 클라이언트는 주기적 동기화 |

---

## 정리

1. **WebGPU는 웹 플랫폼 AI의 패러다임을 바꿉니다**: 그래픽 렌더링 파이프라인의 속박을 벗어나, 하드웨어 레벨의 공유 메모리를 제어하는 순수 컴퓨트 셰이더를 지원함으로써 브라우저를 파이썬 런타임 못지않은 고성능 딥러닝 샌드박스로 변모시켰습니다.
2. **양자화와 경량 sLLM이 현실적인 열쇠입니다**: 4비트 양자화 기술을 적용한 0.5B~1.5B 파라미터 모델은 300MB~800MB 수준의 파일로 줄어들며, 이는 OPFS 및 브라우저 캐시 기술과 결합하여 서버 트래픽 비용 없이 수초 내에 브라우저 비디오 메모리에 안착할 수 있습니다.
3. **프로덕션의 성패는 예외 처리와 하이브리드 구성에 달려 있습니다**: 브라우저 메인 스레드 멈춤을 방지하기 위한 `Web Worker`의 격리 적용, 장치 소실(`device.lost`) 복구 루프, 그리고 모바일 및 저사양 단말 사용자를 배려한 클라우드 API 폴백 라우팅 설계가 갖추어져야 비로소 안정적인 상용 서비스를 만들 수 있습니다.

---

## 참고 자료
- [W3C WebGPU 공식 명세서 (Working Draft)](https://www.w3.org/TR/webgpu/)
- [WebGPU Compute Shaders 가이드 (Google Chrome Developers)](https://web.dev/articles/gpu-compute)
- [Hugging Face Transformers.js v3 문서](https://huggingface.co/docs/transformers.js/index)
- [ONNX Runtime Web 공식 문서](https://onnxruntime.ai/docs/tutorials/web/)
- [WebLLM 오픈소스 프로젝트 (MLC-AI)](https://webllm.mlc.ai/)
- [WebGPU Shading Language (WGSL) W3C 명세](https://www.w3.org/TR/WGSL/)
