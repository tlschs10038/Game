# 데일리 아케이드 (Daily Arcade)

매일 한국 시간 자정에 새 판이 열리는 무료 브라우저 미니게임 4종.
순수 HTML / CSS / Vanilla JS · 외부 라이브러리·CDN·폰트·이미지 파일 없음 · 서버 불필요.

## 현재 배포 상태

- 저장소: <https://github.com/tlschs10038/Game>
- 라이브 사이트: <https://tlschs10038.github.io/Game/> (2026-12-06 19:55 KST 확인, 모든 페이지 HTTP 200)
- GitHub Pages 소스: **`gh-pages` 브랜치 `/` 루트**. 이 저장소는 `main`이 아니라 `gh-pages`에서 배포됩니다.
  수정한 뒤에는 배포 브랜치도 함께 갱신하세요: `git push origin main:gh-pages`
- 사이트 주소(canonical · og:url · JSON-LD · `sitemap.xml` · `robots.txt` · `assets/js/daily.js`의 `SITE_URL`)는 위 주소로 교체 완료.
- 문의 이메일: **`tlschs10038@gmail.com`** (`about.html`, `contact.html`, `privacy.html` 반영 완료).

## 구성

```
daily-arcade/
├── index.html                 홈 (오늘의 스탬프, 게임 4종, 카운트다운)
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

## 배포 (GitHub Pages 기준, 무료)

1. GitHub에 새 저장소를 만듭니다. (예: `daily-arcade`)
2. 이 폴더의 **안쪽 내용물**(`index.html`부터)을 저장소 루트에 올립니다.
   - 웹 업로드: 저장소 → **Add file → Upload files** → 파일과 폴더를 끌어다 놓기
   - 또는 터미널:
     ```bash
     cd daily-arcade
     git init && git add . && git commit -m "daily arcade"
     git branch -M main
     git remote add origin https://github.com/<사용자명>/daily-arcade.git
     git push -u origin main
     ```
3. 저장소 → **Settings → Pages** → Source를 `Deploy from a branch`, Branch를 `main` / `/ (root)`로 저장.
4. 1~2분 뒤 `https://<사용자명>.github.io/daily-arcade/` 에서 열립니다.
5. 하위 폴더(`games/`)까지 그대로 동작합니다. 상대 경로로 연결되어 있어 별도 설정이 필요 없습니다.

Cloudflare Pages / Netlify도 동일하게 폴더를 그대로 올리면 됩니다(빌드 명령 없음, 출력 디렉터리 = 루트).

## 배포 후 반드시 바꿀 것 2가지

지금 파일에는 자리표시자(placeholder)가 들어 있습니다.

| 무엇 | 현재 값 | 바꿀 값 |
| --- | --- | --- |
| 사이트 주소 | ✅ `https://tlschs10038.github.io/Game` | (교체 완료) |
| 문의 이메일 | ✅ `tlschs10038@gmail.com` | (교체 완료) |

주소는 canonical, og:url, JSON-LD, sitemap.xml, robots.txt, `assets/js/daily.js`의 `SITE_URL`에 들어 있습니다. 한 번에 바꾸려면:

```bash
cd daily-arcade
grep -rl "https://daily-arcade.example.com" . | xargs sed -i 's#https://daily-arcade.example.com#https://아이디.github.io/daily-arcade#g'
grep -rl "contact@daily-arcade.example.com" . | xargs sed -i 's#contact@daily-arcade.example.com#내이메일@example.com#g'
```

> GitHub Pages 프로젝트 사이트는 주소 끝에 `/daily-arcade`가 붙습니다. sitemap의 `<loc>`에도 그대로 포함해야 합니다.
> 커스텀 도메인을 붙이면 `https://내도메인.com`으로 바꾸고, 저장소 Settings → Pages → Custom domain에 입력합니다.

## Google AdSense 준비 상태

- 광고 자리는 `<!-- AdSense Ad Slot: ... -->` 주석과 `data-ad-slot` 속성이 붙은 `<aside>` 6곳입니다.
  (홈 2, 게임 페이지 각 1, 공략 중간 1, 소개/문의 하단)
- 광고는 게임 조작 버튼·보드와 겹치지 않고, 화면을 가로막는 팝업이나 전면 광고가 없습니다.
- 승인 후 각 `<aside class="ad-slot">` 안의 안내 문구를 AdSense 광고 코드(`<ins class="adsbygoogle" ...>`)로 바꾸면 됩니다.
  ```html
  <aside class="ad-slot" aria-label="광고">
    <ins class="adsbygoogle"
         style="display:block"
         data-ad-client="ca-pub-XXXXXXXXXXXXXXXX"
         data-ad-slot="0000000000"
         data-ad-format="auto"
         data-full-width-responsive="true"></ins>
    <script>(adsbygoogle = window.adsbygoogle || []).push({});</script>
  </aside>
  ```
- AdSense는 `https://사이트/ads.txt` 파일이 있어야 합니다. 승인 후 발급되는 게시자 ID로 저장소 루트에 `ads.txt`를 추가하세요:
  ```
  google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0
  ```
- 심사 신청 전에 사이트맵(`/sitemap.xml`)을 Google Search Console에 제출하고, 페이지가 실제로 열리는지 확인하세요.

## 심사 대비 체크리스트

- [x] 고유 콘텐츠: 게임 4종 + 공략/소개/약관/방침 (각 게임 페이지에 규칙·점수·FAQ 수록)
- [x] 개인정보처리방침(쿠키·제3자 광고·거부 방법 포함), 이용약관, 문의 페이지
- [x] 명확한 내비게이션과 사이트맵
- [x] 모바일 대응, 빠른 로딩(외부 요청 0건), 접근성(건너뛰기 링크, 키보드 조작, 대비)
- [x] 콘텐츠와 무관한 자동 생성 페이지·빈 페이지 없음
- [x] 배포 도메인으로 canonical/sitemap 교체 (`https://tlschs10038.github.io/Game`)
- [ ] 실제 문의 이메일로 교체
- [ ] Search Console 등록 + AdSense 신청

## 로컬에서 확인

```bash
cd daily-arcade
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
node tests/smoke.mjs          # 12개 검사
node tests/smoke.mjs --shots  # tests/screens/ 에 스크린샷
```

## v7 — 오락실 리뉴얼 (2026-12-07)

네 게임을 "오락실" 감성으로 다시 입혔다. 외부 파일은 여전히 0개다.

- **자체 합성 효과음** (`assets/js/arcade.js`): 병합·정답·레벨업·콤보·실패·코인·랭크 팡파르를 Web Audio로 합성. 헤더의 스피커 버튼으로 끄고 켜며 `da.sound`에 기억한다.
- **콤보·플로팅 점수·섬광·셰이크·색종이**: `DA.arcade.combo`, `DA.arcade.float`, `flash`, `confetti`.
- **S/A/B/C 랭크**: 게임별 기준(점수·평균 ms·레벨·시도)으로 판정하고 결과 모달에 스탬프 애니메이션으로 찍는다.
- **공유 카드**: 1080×1350 Canvas 포스터(랭크·점수·지표·콤보·연속·CTA)를 모달에서 미리 보고 PNG로 저장한다.
- **연동 유지**: `da.streak.v1` 연속 기록, `da.daily.cleared`(살아본 적 없는 오늘 시작 운 +5), 오늘의 스탬프는 그대로다. 결과 모달에서 `/possession/`으로 바로 가는 CTA를 추가했다.

검증: `tests/smoke.mjs` 17검사 통과(랭크·카드·효과음 토글 포함), 콘솔 오류 0.
