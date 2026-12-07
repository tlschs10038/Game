# three.js (vendored)

- 패키지: `three@0.181.0` (MIT License, © 2010-2025 three.js authors)
- 원본: `build/three.module.min.js`, `build/three.core.min.js` (unpkg/jsDelivr 배포본과 동일한 파일)
- 왜 직접 넣었나: 외부 CDN 장애·CSP·오프라인(PWA) 환경에서도 3D 무대가 뜨도록. 실행 중 네트워크 요청 없음.
- 쓰는 곳: `assets/js/stage3d.js` (동적 import — 파일이 없으면 2D Canvas 무대로 자동 폴백)
- 갱신하려면: 두 파일을 같은 버전으로 함께 교체하고 `sw.js` 의 CACHE 이름을 올린다.
