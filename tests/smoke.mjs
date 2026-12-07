/**
 * smoke.mjs — 데일리 아케이드 정적 사이트 검사.
 *   node tests/smoke.mjs            # 검사만
 *   node tests/smoke.mjs --shots    # tests/screens/ 에 스크린샷
 *
 * 확인: 홈 렌더·콘솔 오류 0·가로 스크롤 0, 네 게임 시작 화면, 연속 플레이 표시,
 *       한 판을 끝냈을 때 오늘 기록(da.streak.v1)과 결과 모달의 연속 줄.
 */
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, 'tests/screens');
const wantShots = process.argv.includes('--shots');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.xml': 'application/xml',
};

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
};

const kstToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
const shift = (dateKey, n) => new Date(Date.parse(dateKey + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

const server = http.createServer(async (req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  try {
    const body = await readFile(f);
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    const notFound = path.join(ROOT, '404.html');
    res.writeHead(404, { 'content-type': MIME['.html'] });
    res.end(existsSync(notFound) ? await readFile(notFound) : 'not found');
  }
});

let browser;
try {
  const { chromium } = await import('playwright');
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  if (wantShots) await mkdir(SHOTS, { recursive: true });
  browser = await chromium.launch({ args: ['--no-sandbox'] });

  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));

  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

  await page.goto(base, { waitUntil: 'networkidle' });
  check('홈 렌더', (await page.locator('.hero__title').count()) === 1);
  check('홈 가로 스크롤 없음', (await overflow()) <= 1, `${await overflow()}px`);
  const cardCount = await page.locator('[data-card]').count();
  check('게임 카드 5개(살아본 적 없는 오늘 포함)', cardCount >= 5, `${cardCount}개`);
  const posTitle = (await page.textContent('[data-card="possession"] h3')) || '';
  check('아케이드 카드 제목', posTitle.includes('살아본 적 없는 오늘'), posTitle.trim());
  check('효과음 토글 버튼', (await page.locator('#da-sound').count()) === 1);
  if (wantShots) await page.screenshot({ path: path.join(SHOTS, 'arcade-home.png') });

  // 연속 3일을 심으면 홈에 배지가 보인다.
  const today = kstToday();
  await page.evaluate(({ days }) => {
    localStorage.setItem('da.streak.v1', JSON.stringify({ v: 1, days, best: 2 }));
  }, { days: [shift(today, -2), shift(today, -1), today] });
  await page.reload({ waitUntil: 'networkidle' });
  const streakText = (await page.textContent('[data-streak]')) || '';
  check('홈 연속 3일 badge', streakText.includes('3일 연속') && streakText.includes('사흘의 손'), streakText.trim());
  if (wantShots) await page.screenshot({ path: path.join(SHOTS, 'arcade-home-streak.png') });

  // 네 게임 페이지가 열리고 콘솔 오류가 없다.
  for (const g of ['2048', 'reaction', 'memory', 'baseball']) {
    await page.goto(`${base}games/${g}.html`, { waitUntil: 'networkidle' });
    const title = await page.title();
    check(`게임 페이지 ${g}`, !!title, title);
  }

  // 한 판을 끝내면 오늘 날짜가 기록되고 결과 모달에 연속 줄이 보인다.
  // 야구 게임은 10번의 기회가 끝나면 결과 모달을 띄운다 — 서로 다른 조합으로 채운다.
  await page.goto(`${base}games/baseball.html`, { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.removeItem('da.streak.v1'));
  await page.reload({ waitUntil: 'networkidle' });
  const guesses = ['1234', '5678', '9123', '4567', '8912', '3456', '7891', '2345', '6789', '9124', '9187'];
  for (const g of guesses) {
    if (await page.locator('#da-modal.is-open').count()) break;
    for (const d of g) await page.click(`[data-key="${d}"]`);
    if (await page.locator('[data-submit]:not([disabled])').count()) await page.click('[data-submit]');
    await page.waitForTimeout(120);
  }
  await page.waitForSelector('#da-modal.is-open', { timeout: 4000 });
  const modal = await page.locator('#da-modal.is-open').count();
  const saved = await page.evaluate(() => {
    try { return JSON.parse(localStorage.getItem('da.streak.v1') || 'null'); } catch { return null; }
  });
  const modalStreak = (await page.textContent('#da-modal-streak')) || '';
  check('한 판 종료 후 모달', modal === 1, `${modal}`);
  check('오늘 날짜 기록', !!saved?.days?.includes(today), JSON.stringify(saved?.days || null));
  check('모달 연속 줄', modalStreak.includes('1일 연속'), modalStreak.trim());
  const rankInfo = await page.evaluate(() => ({
    rank: document.querySelector('#da-modal-rank')?.getAttribute('data-rank') || '',
    stamp: document.querySelector('#da-modal-rank-letter')?.textContent || '',
    card: !!document.querySelector('#da-modal-card') && !document.querySelector('#da-modal-card').hidden,
    stats: document.querySelectorAll('#da-modal-stats li').length,
    save: !!document.querySelector('#da-modal-save-btn') && !document.querySelector('#da-modal-save-btn').hidden,
  }));
  check('결과 랭크 S/A/B/C', ['S', 'A', 'B', 'C'].includes(rankInfo.rank) && rankInfo.stamp === rankInfo.rank, `${rankInfo.rank} · ${rankInfo.stamp}`);
  check('결과 카드 캔버스·저장', rankInfo.card && rankInfo.save);
  check('결과 세부 지표', rankInfo.stats >= 3, `${rankInfo.stats}개`);
  if (wantShots) await page.screenshot({ path: path.join(SHOTS, 'arcade-result.png') });

  check('콘솔 오류 0', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) {
  check('테스트 실행', false, String(e?.message || e));
  console.error(e);
} finally {
  if (browser) await browser.close();
  server.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${failed.length ? '실패' : '통과'} — 검사 ${results.length}개, 실패 ${failed.length}개`);
process.exit(failed.length ? 1 : 0);
