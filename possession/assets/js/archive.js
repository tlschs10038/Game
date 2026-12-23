/**
 * archive.js — 지난 인생 아카이브.
 * data/index.json 을 최신순으로 그리고, 검색어로 시대·키워드를 거른다.
 */
import { SITE } from './config.js';
import { mountAds } from './ads.js';
import { mountFeedback } from './feedback.js';
import { isEN, t } from './i18n.js';
import { posterFor } from './era-art.js';

const listEl = document.querySelector('#archive-list');
const countEl = document.querySelector('#archive-count');
const searchEl = document.querySelector('#archive-search');
const emptyEl = document.querySelector('#archive-empty');

let games = [];

boot();

async function boot() {
  mountAds();
  mountFeedback(document.querySelector('#feedback'));
  try {
    const index = await fetch(isEN ? 'data/index.en.json' : 'data/index.json', { cache: 'no-cache' }).then((r) => {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    });
    games = index.games || [];
    document.title = isEN ? `Past lives archive | ${t('site.name')}` : `지난 인생 아카이브 | ${t('site.name')}`;
    const heroCount = document.querySelector('#archive-hero-count');
    if (heroCount) heroCount.textContent = isEN ? `${games.length} stories` : `${games.length}편의 시대`;
    render(games);
    if (searchEl) {
      searchEl.addEventListener('input', () => {
        const q = searchEl.value.trim().toLowerCase();
        const filtered = !q ? games : games.filter((g) =>
          [g.era_title, g.era_hook, g.page_title, g.era_intro, ...(g.keywords || []), ...(g.trending_keywords_used || [])]
            .join(' ').toLowerCase().includes(q));
        render(filtered);
      });
    }
  } catch (e) {
    listEl.innerHTML = `<p class="archive__error">${isEN ? 'Could not load the archive. Please try again in a moment.' : '아카이브를 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요.'}</p>`;
    console.error(e);
  }
}

function render(items) {
  countEl.textContent = isEN ? `${items.length} ${items.length === 1 ? 'story' : 'stories'}` : `${items.length}편`;
  emptyEl.hidden = items.length !== 0;
  if (!items.length) {
    listEl.innerHTML = '';
    return;
  }

  const groups = new Map();
  for (const g of items) {
    const key = (g.date || '').slice(0, 7);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(g);
  }

  listEl.innerHTML = [...groups.entries()].map(([month, list]) => `
    <section class="month">
      <h2 class="month__title">${isEN ? monthText(month) : month.replace('-', '년 ') + '월'}</h2>
      ${list.map(card).join('')}
    </section>
  `).join('');
}

function card(g) {
  const d = g.date.replace(/-/g, '.');
  const keywords = (g.keywords || []).slice(0, 3).map((k) => `<span class="tag">${esc(k)}</span>`).join('');
  return `
    <article class="entry">
      <a class="entry__link" href="${isEN ? 'en/' : './'}?date=${encodeURIComponent(g.date)}">
        <div class="entry__thumb" aria-hidden="true">
          <img src="${posterFor(g)}" alt="" width="320" height="180" loading="lazy" decoding="async">
        </div>
        <div class="entry__body">
          <span class="entry__date">${d}</span>
          <h3 class="entry__title">${esc(g.era_title)}</h3>
          <p class="entry__hook">${esc(g.era_hook)}</p>
          <p class="entry__desc">${esc(excerpt(g.meta_description, 90))}</p>
          <span class="entry__tags">${keywords}</span>
          <span class="entry__go">${isEN ? 'Play →' : '플레이 →'}</span>
        </div>
      </a>
    </article>
  `;
}

function monthText(month) {
  const [y, m] = String(month).split('-');
  const names = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${names[Number(m) - 1] || m} ${y}`;
}

function excerpt(s, n) {
  if (!s) return '';
  return [...s].length > n ? [...s].slice(0, n).join('') + '…' : s;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
