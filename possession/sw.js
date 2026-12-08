/**
 * sw.js — 살아본 적 없는 오늘 PWA 서비스 워커.
 *
 * 원칙
 *  · 항상 네트워크를 먼저 본다. 성공하면 캐시를 갱신하고, 실패할 때만 캐시를 쓴다.
 *    (매일 바뀌는 게임 JSON·가이드가 절대 낡지 않게)
 *  · 오프라인이어도 마지막으로 연 화면과 자산은 열린다.
 *  · TWA(구글 플레이) 요구사항: fetch 핸들러 + 오프스크린 시작 화면 + 아이콘은 manifest.json.
 */
const CACHE = 'unlived-today-v11';
const SHELL = [
  './',
  './index.html',
  './archive.html',
  './guide.html',
  './about.html',
  './privacy.html',
  './terms.html',
  './manifest.json',
  './assets/css/style.css',
  './assets/css/stage.css',
  './assets/css/v9.css',
  './assets/css/interact.css',
  './assets/css/stage3d.css',
  './assets/css/subpage.css',
  './assets/js/app.js',
  './assets/js/stage.js',
  './assets/js/stage3d.js',
  './assets/js/secrets.js',
  './assets/js/clues.js',
  './assets/js/v13.js',
  './assets/vendor/three/three.module.min.js',
  './assets/vendor/three/three.core.min.js',
  './assets/js/interact.js',
  './assets/js/era-art.js',
  './assets/js/dialog.js',
  './assets/js/sfx.js',
  './assets/js/share.js',
  './assets/js/match-core.js',
  './assets/js/destiny.js',
  './assets/js/codex.js',
  './assets/js/v4.js',
  './assets/js/flavor.js',
  './assets/js/narration.js',
  './assets/js/streak.js',
  './assets/js/ads.js',
  './assets/js/feedback.js',
  './assets/js/config.js',
  './assets/js/bgm.js',
  './assets/js/i18n.js',
  './assets/js/foreshadow.js',
  './assets/js/challenge.js',
  './images/favicon.svg',
  './images/icons/icon-192.png',
  './images/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.allSettled(SHELL.map((url) => cache.add(url)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
      }
      return res;
    } catch {
      const hit = await caches.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === 'navigate') {
        const shell = await caches.match('./index.html');
        if (shell) return shell;
      }
      return new Response('offline', { status: 503, statusText: 'offline' });
    }
  })());
});
