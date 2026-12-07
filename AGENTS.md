# AGENTS.md — 《책장 너머 (Beyond the Shelf)》

이 프로젝트는 **1인칭 3D Pitch `0°` 고정(둠 클래식 문법) · 모바일 세로(9:16) 인크리멘탈 수집 정리 웹게임** 프로토타입입니다.
현재 코드는 **v4** 입니다 — 구조와 검증 방법은 아래 5장을 먼저 읽으세요.
전체 기획 문서는 [docs/beyond_the_shelf_deep_design.md](./docs/beyond_the_shelf_deep_design.md)를 참조하세요.

---

## 1. 절대 개발 원칙 (100% 코드 절차적 생성 — Zero External Assets)

1. **외부 에셋 파일 금지 (1단계 프로토타입 기준):**
   - 외부 `.glb`/`.gltf`, `.png`/`.jpg`, `.mp3`/`.wav` 파일을 생성하거나 외부 생성 API(`threejs-3d-generator`의 Tripo, `threejs-image-generator`의 Gemini Image, `threejs-audio-generator`의 ElevenLabs)를 호출하지 않습니다.
   - 모든 그래픽과 오디오는 **100% TypeScript/Three.js 코드 절차적 생성(PCG)**으로 구현합니다:
     - **3D 메시:** 폭·높이·두께·모서리 라운딩이 다양한 책, 다층 원목 서가, 작업대, 꽃병 소품을 `BufferGeometry` / `InstancedMesh`로 절차적 생성.
     - **책등 파노라마 텍스처:** Offscreen/HTML5 `CanvasTexture` 또는 TSL/GLSL 셰이더로 전체 풍경(예: 《달빛 우체국》 6권, 《설악산 사계》 8권, 《별이 내리는 심야 다방》 4권)을 절차적 드로잉 후 **권수별 UV 슬라이싱 + 판본 2종 팔레트 스왑 + 장서표 문양 엠보싱 + 종이 질감 디더링** 적용.
     - **촉각 ASMR 사운드:** Web Audio API 절차적 신디사이징(목재 타격음 180Hz *탁!*, 종이 마찰 필터 노이즈 *스으윽*, 크라프트 테이프 찢기, 펜타토닉 콤보 상승음).
2. **시드 기반 결정론적 난수 (Seeded RNG):**
   - 배송 상자 구성, 의뢰 배치, 책 폭/색 분포는 `Math.random()` 대신 결정론적 Seeded RNG를 사용해 테스트 및 디버깅 재현성을 보장합니다.

---

## 2. 핵심 카메라 · UX · 게임 필 스펙 (위반 금지)

* **타깃 뷰포트:** 모바일 세로 `9:16` 우선(테스트 기준 `390×844`, 데스크톱 브라우저에서도 중앙 세로 프레임 또는 반응형 지원).
* **Pitch `0°` 완전 잠금:** 일반 자유 시점 FPS 회전을 금지합니다. 수직선 왜곡이 0인 직교 판독성(Orthogonal Clarity)을 유지하며, 이동은 **사다리 X/Y 평면 슬라이드**, **베젤 스와이프 `0.24s` 180° Yaw 피벗(작업대 ↔ 소장 책방)**, **하단 홈바 스와이프 업 앱 스위처(`FOV 65°→88°`)**로 처리합니다.
* **엄지 가림 제로 (Floating Inspection Lift):** 책을 집는 즉시 `1.45배` 확대 및 터치 포인트 대비 **`+105px` 위쪽**에 부양시켜 책등 색·문양·그림 조각이 100% 보이게 합니다.
* **접근성 이중 코딩:** 모든 색상은 고대비 장서표 문양(태양/파도/잎/별/나비)을 책등에 함께 각인합니다.
* **소장 책장 보호:** 개인 소장 책장은 기본 `[감상·보호 모드]`이며, 작업대 의뢰용 책과 엄격히 분리합니다.

---

## 3. 설치된 워크스페이스 스킬 활용 가이드 (`.agents/skills/`)

이 저장소에는 `majidmanzarpour/threejs-game-skills`(10종)와 `CloudAI-X/threejs-skills`(13종)가 통합 설치되어 있습니다. 작업 유형에 따라 아래 스킬을 우선 로드하세요.

| 작업 단계 | 우선 참조 스킬 | 용도 |
| :--- | :--- | :--- |
| **스캐폴드 · 코어 루프 · 입력 · 게임 필** | `threejs-game-director`, `threejs-gameplay-systems`, `threejs-interaction` | Vite+TS+Three.js 구조, 세로 터치/마우스 입력, 스냅·히트스톱·FOV 펀치 |
| **절차적 메시 · 셰이더 · 책등 파노라마** | `threejs-geometry`, `threejs-materials`, `threejs-textures`, `threejs-shaders`, `threejs-aaa-graphics-builder` | 절차적 책/서가 메시, `CanvasTexture` 파노라마 슬라이싱, 종이 디더링·금박 셰이더 |
| **리빙 파노라마 연출 · 30초 개화 VFX** | `threejs-aaa-vfx-builder`, `threejs-animation`, `threejs-lighting`, `threejs-postprocessing` | 마지막 1권 삽입 시 빛 파동, 단풍잎/반딧불이 3D 낙하, 햇살 갓레이 |
| **HUD · 둠 상태바 · 반응형 세로 UI** | `threejs-game-ui-designer` | 하단 미니멀 원목 상태바(사서/고양이 초상화), 9:16 세이프 에어리어 |
| **성능 프로파일링 · 자동 시각 QA** | `threejs-performance`, `threejs-debug-profiler`, `threejs-qa-release` | 60fps 드로우콜 방어, Playwright 세로 뷰포트(`390×844`) 자동 스크린샷·회귀 테스트 |

---

## 4. 1단계 조작 프로토타입 목표 범위 (Go/No-Go 검증용)

* **공간:** 원-룸 1인칭 서재 (남쪽 의뢰/개봉 작업대 ↔ 북쪽 소장 책장 1개, 180° 피벗 전환)
* **콘텐츠:** 절차적 생성 책 30종, 책등 연결 파노라마 3세트(《별이 내리는 심야 다방》 4권, 《달빛 우체국》 6권, 《설악산 사계》 8권) + 판본 2종 팔레트
* **핵심 검증 장면:** 흩어진 책 중 마지막 1권을 꽂고 엄지로 좌→우 **마감 쓸기(Flush Sweep)**를 했을 때 책등 경계가 녹아내리며 살아 움직이는 **30초 풍경 개화 연출**

---

## 5. v4 구조 (Claude Code 재구성 · 2026-12)

v3(안티그라비티 제작)는 `archive/v3-antigravity/` 에 그대로 보존되어 있습니다. v4 는 v3 의 게임 규칙만 남기고 나머지를 다시 쓴 것입니다.

```
src/
  core/rng.ts        시드 난수 (mulberry32) · 스트림 분리 (loot / layout / misc)
  core/ecs.ts        데이터 지향 ECS — 책 1권 = 엔티티 1개, 컴포넌트는 타입 배열(SoA)
  data/catalog.ts    세트 3종 · 판본 2종 · 낱권 12종 · 책장 · 도구 · 지역
  sim/sim.ts         규칙 전부 (three·DOM 의존성 0). 입력은 sim.run(명령) 한 곳으로만 들어온다
  gen/               절차적 생성: 레이아웃 · 캔버스 그림(책등 파노라마 · 아틀라스) · 텍스처 · Web Audio 합성
  render/            ECS 를 읽어 그리기만 하는 계층: 책 InstancedMesh(드로콜 1) · 방 · 카메라 · 연출 · 손
  ui/hud.ts          DOM HUD (Sim 상태를 비추기만 한다)
  qa/hooks.ts        자동 검증 훅 (__THREE_GAME_TEST_HOOKS__ · __THREE_GAME_DIAGNOSTICS__ · __BTS__)
  game.ts            고정 틱(1/60) 루프 · 입력 · 이벤트 분배 · 저장 · 자동 품질 조절
```

**지켜야 할 경계**

* 규칙을 바꿀 때는 `sim/sim.ts` 만 고친다. 렌더·HUD 는 Sim 을 읽기만 하고, 연출은 `sim.events` 로 받는다.
* 난수는 반드시 `core/rng.ts` 를 쓴다. 같은 시드 + 같은 명령열 = 같은 `sim.hash()` 가 깨지면 테스트가 실패한다.
* 책을 그리는 메시를 따로 만들지 않는다. 새 책 상태는 ECS 컴포넌트로 추가하고 `render/bookBatch.ts` 가 읽게 한다.
* HUD 가 화면을 가리는 높이는 `Hud.insets()` 로 재서 카메라 구도와 손 위치에 반영한다 (`Game.layoutView`).

**검증 루프** (개발 서버 `npm run dev` = 127.0.0.1:5188)

| 명령 | 내용 |
| :--- | :--- |
| `npm run test:sim` | 헤드리스 규칙 검증: 결정론 · 명령 로그 재생 · 불변식 퍼즈 · 세이브 왕복 · 봇 완주 (약 2초) |
| `npm test` | 위 + 실제 입력 E2E(모바일 390 세로 / 데스크톱) · 버튼만 누르는 봇 완주 · 프레임 예산 · 배포본 스모크 |
| `npm run inspect:canvas` | `artifacts/evidence.json` 에 선언한 상태별 스틸 캡처 + 캔버스 지표 |
| `npm run build:artifact` | 단일 HTML 배포본 (`share/beyond-the-shelf-artifact.html`, three 는 jsDelivr 고정 버전) |

화면을 바꿨다면 캡처한 PNG 를 직접 열어 본다. 수치가 통과해도 구도·가림 문제는 눈으로만 잡힌다.
