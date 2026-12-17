# 데일리 아케이드 (Daily Arcade)

매일 한국 시간 자정에 새 판이 열리는 무료 브라우저 게임 5종(미니게임 4종 + 매일 바뀌는 인터랙티브 스토리 1종).
순수 HTML / CSS / Vanilla JS · 외부 라이브러리·CDN·폰트·이미지 파일 없음 · 서버 불필요.

## 현재 배포 상태

- 저장소: <https://github.com/tlschs10038/Game>
- 라이브 사이트: <https://tlschs10038.github.io/Game/> (2026-12-06 19:55 KST 확인, 모든 페이지 HTTP 200)
- GitHub Pages 소스: **`gh-pages` 브랜치 `/` 루트**. 라이브 사이트는 이 브랜치에서 배포됩니다.
  - 데일리 아케이드(`/Game/` 루트 파일들)는 `gh-pages`에서 직접 고쳐 커밋합니다.
  - 『살아본 적 없는 오늘』(`possession/`)은 별도 제작 파이프라인이 매일 23:00(KST)에 `possession/` 폴더를 통째로 교체해 배포하므로, `possession/` 아래 파일은 그 파이프라인의 원본에서 고쳐야 다음 날 되돌아가지 않습니다.
  - `main` 브랜치는 과거 스냅샷이라 `possession/`이 없습니다. `main`을 `gh-pages`로 밀어 넣으면 하위 사이트가 사라지므로 사용하지 마세요.
- 사이트 주소(canonical · og:url · JSON-LD · `sitemap.xml` · `robots.txt` · `assets/js/daily.js`의 `SITE_URL`)는 위 주소로 교체 완료.
- 문의 이메일: **`tlschs10038@gmail.com`** (`about.html`, `contact.html`, `privacy.html` 반영 완료).

## 구성

```
Game/
├── index.html                 홈 (오늘의 스탬프, 게임 5종, 카운트다운)
├── guide.html                 게임 방법 & 공략 (FAQ 포함)
├── about.html                 소개
├── privacy.html               개인정보처리방침 (쿠키·AdSense 안내 포함)
├── terms.html                 이용약관
├── contact.html               문의
├── 404.html                   없는 페이지
├── robots.txt
├── sitemap.xml
├── games/
│   ├── 2048.html              오늘의 숫자 퍼즐
│   ├── reaction.html          순간 반응속도
│   ├── memory.html            패턴 기억력
│   └── baseball.html          데일리 숫자야구
├── possession/                『살아본 적 없는 오늘』(영어판 en/ 포함, 매일 23:00 자동 배포)
├── tests/smoke.mjs             Playwright 검사 (홈·게임 4종·연속 플레이·결과 모달)
└── assets/
    ├── css/style.css
    ├── img/favicon.svg
    └── js/
        ├── daily.js           KST 날짜·결정적 난수·저장·공유·모달·연속 플레이
        ├── site.js            테마·모바일 메뉴·카운트다운·스탬프·연속 플레이 배지
        ├── game-2048.js
        ├── game-reaction.js
        ├── game-memory.js
        └── game-baseball.js
```

## 배포

- 이미 GitHub Pages(저장소 `tlschs10038/Game`, 브랜치 `gh-pages` 루트)로 운영 중입니다. 새로 만들 필요는 없습니다.
- 수정은 `gh-pages` 브랜치에서 커밋·푸시하면 30~90초 뒤 라이브에 반영됩니다.
- 하위 폴더(`games/`, `possession/`)는 상대 경로로 연결되어 별도 설정이 필요 없습니다.

Cloudflare Pages / Netlify도 동일하게 폴더를 그대로 올리면 됩니다(빌드 명령 없음, 출력 디렉터리 = 루트).

## 배포 후 확인할 것

사이트 주소와 문의 이메일은 실제 값으로 들어가 있습니다(자리표시자 없음).

| 무엇 | 값 |
| --- | --- |
| 사이트 주소 | `https://tlschs10038.github.io/Game` |
| 문의 이메일 | `tlschs10038@gmail.com` |

주소는 canonical, og:url, JSON-LD, `sitemap.xml`, `robots.txt`, `assets/js/daily.js`의 `SITE_URL`에 들어 있습니다.
새 페이지를 추가하면 `sitemap.xml`의 `<loc>`에도 같은 주소 형식으로 넣고 `<lastmod>`를 실제 수정일로 적습니다.
> GitHub Pages 프로젝트 사이트는 주소 끝에 `/Game`이 붙습니다. 커스텀 도메인을 붙이면 해당 값들을 함께 바꿉니다.

## Google AdSense 준비 상태

- `ca-pub-3579535751257390` 메타(`google-adsense-account`)와 광고 스크립트만 남아 있고, **화면에 노출되는 광고 자리(빈 박스)는 두지 않았습니다**. 2026-12-17 정리.
- 실제 광고 단위 ID가 발급되면 아래처럼 자리를 만들고 스크립트를 이미 로드된 상태에서 `push`합니다.
  ```html
  <aside class="ad-slot" aria-label="광고">
    <ins class="adsbygoogle"
         style="display:block"
         data-ad-client="ca-pub-3579535751257390"
         data-ad-slot="실제 광고단위ID"
         data-ad-format="auto"
         data-full-width-responsive="true"></ins>
    <script>(adsbygoogle = window.adsbygoogle || []).push({});</script>
  </aside>
  ```
- `ads.txt`는 도메인 루트(`https://tlschs10038.github.io/ads.txt`)에 있습니다. `possession/ads.txt`는 루트 ads.txt와 같은 내용의 사본입니다.
- 『살아본 적 없는 오늘』의 광고 슬롯은 `possession/assets/js/config.js`의 `ADS.enabled`가 `false`인 동안 `hidden`으로 처리되어 화면에 나오지 않습니다. 승인 뒤 `enabled: true`와 실제 슬롯 ID를 채우면 그때부터 표시됩니다.
- 심사 신청 전에 사이트맵(`/Game/sitemap.xml`)을 Google Search Console에 제출하고, 페이지가 실제로 열리는지 확인하세요.

## Google AdSense 준비 상태

- 광고 자리는 실제 광고 단위 ID가 나오기 전까지 만들지 않습니다(빈 자리표시자를 노출하지 않음).
- 승인 후에는 각 페이지의 콘텐츠 사이에 `<aside class="ad-slot">` + `<ins class="adsbygoogle" ...>` 블록을 넣고,
  `assets/css/style.css`에 광고 영역 스타일을 다시 추가합니다.
- AdSense는 `https://사이트/ads.txt` 파일이 있어야 합니다. 도메인 루트에 발급받은 게시자 ID로 두었습니다:
  ```
  google.com, pub-3579535751257390, DIRECT, f08c47fec0942fa0
  ```

## 심사 대비 체크리스트

- [x] 고유 콘텐츠: 게임 5종(미니게임 4 + 스토리 1) + 공략/소개/약관/방침 (각 게임 페이지에 규칙·점수·FAQ 수록)
- [x] 개인정보처리방침(쿠키·제3자 광고·거부 방법 포함), 이용약관, 문의 페이지
- [x] 명확한 내비게이션과 사이트맵
- [x] 모바일 대응, 빠른 로딩(외부 요청 0건), 접근성(건너뛰기 링크, 키보드 조작, 대비)
- [x] 콘텐츠와 무관한 자동 생성 페이지·빈 페이지 없음
- [x] 배포 도메인으로 canonical/sitemap 교체 (`https://tlschs10038.github.io/Game`)
- [x] 실제 문의 이메일 반영 (`tlschs10038@gmail.com`)
- [x] Search Console 등록 · AdSense 신청(2026-12-15 심사 결과: 콘텐츠 가치 부족으로 거절 → 수정 후 재심사 대기)

## 로컬에서 확인

```bash
cd Game
python3 -m http.server 8000
# 브라우저에서 http://localhost:8000
```

`file://`로 직접 열어도 게임은 동작하지만, 공유(클립보드) 기능은 로컬 서버나 HTTPS에서 더 안정적입니다.

## 매일 자동 갱신 방식

`assets/js/daily.js`가 한국 시간 날짜(`YYYY-MM-DD`)를 씨앗으로 난수를 만듭니다.

```js
DA.dailyRng('2048')   // 오늘 날짜로 고정된 난수기
```

- 날짜가 바뀌면 씨앗이 바뀌므로 서버·크론·수동 작업 없이 새 문제가 열립니다.
- 같은 날 접속한 모든 방문자는 같은 시작 판·같은 정답을 받습니다.
- 게임 코드 수정 없이 문제만 바꾸고 싶다면 `dailyRng`의 씨앗 문자열(`'2048'`, `'baseball'` 등)을 바꾸면 됩니다.

## 라이선스 / 저작권

게임 규칙 구현, 코드, SVG·CSS 그래픽, 문구는 모두 이 사이트를 위해 직접 제작했습니다.
외부 라이브러리, 폰트 파일, 이미지, 사운드를 사용하지 않았습니다.

## 연속 플레이와 시대빙의 연결

- 한 판을 끝내면 `localStorage['da.streak.v1']`에 오늘 날짜를 남깁니다. 키와 규칙은 시대빙의(`/Game/possession/`)의 `streak.js`와 같아서, 두 사이트 중 하나만 해도 연속 일수가 이어집니다.
- 3일 `사흘의 손` · 7일 `일주일의 손` · 14일 `보름의 손` · 30일 `한 달의 손` 칭호가 홈과 결과 모달에 표시됩니다.
- 시대빙의는 3일부터 시작 운 +3 부적을 받습니다. 아케이드 승리 부적(+5)과 함께 적용됩니다.

```bash
node tests/smoke.mjs          # 12개 검사 (tests/는 main 브랜치에 있음)
node tests/smoke.mjs --shots  # tests/screens/ 에 스크린샷
```
