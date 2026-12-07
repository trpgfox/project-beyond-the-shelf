# Claude.ai 아티팩트 배포용 핸드오프 가이드 — 《책장 너머》

아래 순서대로 진행하면 **Claude.ai Artifacts 공개 링크(Anyone with the link)**로 동료들에게 《책장 너머》 1인칭 3D 웹게임을 바로 공유할 수 있습니다.

---

## 1단계: 준비된 파일 확인
* **첨부할 HTML 파일:** `C:\UnityWorkspace\project-beyond-the-shelf\share\claude-artifact-beyond-the-shelf.html` (~101 KB)
  * Claude.ai Artifacts CSP 화이트리스트 CDN(`https://cdn.jsdelivr.net/npm/three@0.184.0/build/three.module.js`, 버전 고정) 사용
  * 외부 이미지·3D 모델·사운드 URL **0개** (100% 코드 절차적 생성 + Web Audio 합성 → CSP 차단 위험 제로)
* *(참고: 아티팩트 수정 후 다시 뽑을 때는 `node scripts/build-claude-artifact.mjs` 실행)*

---

## 2단계: Claude.ai 새 채팅에 파일 첨부 후 아래 프롬프트 복붙

```text
첨부한 `claude-artifact-beyond-the-shelf.html` 파일은 Three.js + 100% 절차적 생성으로 완성된 1인칭 3D 웹게임 《책장 너머 (Beyond the Shelf)》 데모입니다.

이 파일을 **한 줄도 생략, 축약, 수정하지 말고 그대로 하나의 완전한 HTML Artifact (`text/html`)**로 출력해 주세요.
- CDN 경로(`https://cdn.jsdelivr.net/npm/three@0.184.0/build/three.module.js`)는 고정 버전 그대로 유지하세요.
- 코드를 요약하거나 주석(`// ...`)으로 줄이지 마세요.
- 설명은 2줄 이내로 짧게 끝내고, 즉시 실행 가능한 HTML 아티팩트만 제공해 주세요.
```

---

## 3단계: 공개 링크 발행 (Publish / Share)
1. 오른쪽 아티팩트 패널에서 게임이 정상 실행되는지 10초 테스트(테이프 찢기 → 심야 다방 4권 → 책방으로 180° 피벗 → 4권 꽂기 → 마감 쓸기).
2. 아티팩트 패널 우측 하단/상단의 **Publish (또는 Share)** 버튼 클릭 → **공개 링크 복사**.
3. 복사한 링크를 동료에게 카톡/슬랙으로 공유하면 로그인 없이 스마트폰·PC 브라우저에서 바로 플레이할 수 있습니다.

---

## (트러블슈팅) 만약 Claude가 101 KB 파일 출력 시 중간에 끊기거나 CSP가 jsDelivr ESM을 막는다면?
아래 **보조 프롬프트**를 같은 Claude 세션에 이어서 보내세요:

```text
만약 ES module CDN이 샌드박스 CSP에서 차단된다면, `<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>` UMD 방식으로 바꾸고 `THREE.SRGBColorSpace`를 `THREE.sRGBEncoding`으로 치환해 동일한 게임(Pitch 0° 고정 1인칭 서재, 180° 피벗, 심야 다방/달빛 우체국/설악산 사계 책등 파노라마 3세트, 마감 쓸기 개화, 치즈 고양이 상태바, Web Audio ASMR)이 즉시 실행되는 HTML Artifact로 다시 출력해 주세요.
```
