/* ==========================================================================
   데일리 아케이드 — 공용 스크립트
   · 한국 시간(KST) 기준 날짜 키와 자정 카운트다운
   · 날짜에서 뽑아내는 결정적 난수(매일 자정 자동 갱신의 핵심)
   · localStorage 저장, 공유 문구, 결과 모달, 토스트
   외부 라이브러리 없음. ES2017 문법까지만 사용.
   ========================================================================== */
(function (global) {
  'use strict';

  var DA = {};
  var PREFIX = 'da.';
  var SITE_URL = 'https://tlschs10038.github.io/Game/';

  /* ---------- 숫자/날짜 ---------- */

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function kstParts(input) {
    var t = (input === undefined ? Date.now() : input) + 9 * 3600 * 1000;
    var d = new Date(t);
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), w: d.getUTCDay() };
  }

  function kstDateKey(input) {
    var p = kstParts(input);
    return p.y + '-' + pad2(p.m) + '-' + pad2(p.d);
  }

  var WEEK = ['일', '월', '화', '수', '목', '금', '토'];

  function kstLabel(input) {
    var p = kstParts(input);
    return p.y + '년 ' + p.m + '월 ' + p.d + '일 (' + WEEK[p.w] + ')';
  }

  function kstShort(input) {
    var p = kstParts(input);
    return p.m + '월 ' + p.d + '일';
  }

  /* 다음 KST 자정까지 남은 밀리초 */
  function msToMidnight(now) {
    now = now === undefined ? Date.now() : now;
    var p = kstParts(now);
    var nextMidnightUtc = Date.UTC(p.y, p.m - 1, p.d) + 24 * 3600 * 1000 - 9 * 3600 * 1000;
    return nextMidnightUtc - now;
  }

  function fmtCountdown(ms) {
    if (ms < 0) ms = 0;
    var total = Math.floor(ms / 1000);
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    return pad2(h) + ':' + pad2(m) + ':' + pad2(s);
  }

  function fmtInt(n) {
    var s = String(Math.round(Number(n) || 0));
    return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  /* ---------- 결정적 난수 ---------- */

  function hashSeed(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* game 이름 + 오늘 날짜(KST)로 고정된 난수기 */
  function dailyRng(game, dateKey) {
    var key = dateKey || kstDateKey();
    return mulberry32(hashSeed(game + '@' + key));
  }

  function randInt(rng, max) { return Math.floor(rng() * max); }

  function shuffle(list, rng) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = a[i];
      a[i] = a[j];
      a[j] = tmp;
    }
    return a;
  }

  /* ---------- 저장소 ---------- */

  var store = {
    get: function (key, fallback) {
      try {
        var raw = global.localStorage.getItem(PREFIX + key);
        if (raw === null || raw === undefined) return fallback;
        return JSON.parse(raw);
      } catch (e) {
        return fallback;
      }
    },
    set: function (key, value) {
      try {
        global.localStorage.setItem(PREFIX + key, JSON.stringify(value));
        return true;
      } catch (e) {
        return false;
      }
    },
    remove: function (key) {
      try {
        global.localStorage.removeItem(PREFIX + key);
      } catch (e) { /* 저장소를 쓸 수 없는 환경 */ }
    }
  };

  var best = {
    get: function (game) {
      var v = store.get('best.' + game, 0);
      return typeof v === 'number' ? v : 0;
    },
    set: function (game, value) {
      if (value > best.get(game)) {
        store.set('best.' + game, value);
        return true;
      }
      return false;
    }
  };

  /* 오늘의 기록: 하루가 지나면 자동으로 비어 있는 것처럼 동작 */
  var daily = {
    key: function (game) { return 'daily.' + game + '.' + kstDateKey(); },
    get: function (game) {
      var v = store.get(daily.key(game), null);
      return v && typeof v === 'object' ? v : null;
    },
    save: function (game, record) {
      var clean = { at: Date.now() };
      for (var k in record) {
        if (Object.prototype.hasOwnProperty.call(record, k)) clean[k] = record[k];
      }
      store.set(daily.key(game), clean);
      // 같은 origin 의 시대빙의(/possession/)에 "오늘 한 판 끝냈다"를 알린다.
      store.set('daily.cleared', { date: kstDateKey(), game: game, at: Date.now() });
      return clean;
    }
  };

  /* 오늘의 스탬프 판 — 게임 4종을 오늘 하나라도 하면 채워진다 */
  var GAMES = ['2048', 'reaction', 'memory', 'baseball'];

  var stamp = {
    load: function () {
      var v = store.get('stamp', null);
      if (!v || v.date !== kstDateKey() || !v.done) {
        return { date: kstDateKey(), done: {} };
      }
      return v;
    },
    mark: function (game) {
      var v = stamp.load();
      if (!v.done[game]) {
        v.done[game] = Date.now();
        store.set('stamp', v);
      }
      // 한 판을 끝냈으니 오늘을 연속 기록에 남긴다( 시대빙의와 공유 ).
      streak.markToday();
      return stamp.count();
    },
    count: function () {
      var v = stamp.load();
      var n = 0;
      for (var i = 0; i < GAMES.length; i++) {
        if (v.done[GAMES[i]]) n++;
      }
      return n;
    },
    has: function (game) { return !!stamp.load().done[game]; }
  };

  /* 연속 플레이 — 시대빙의(/Game/possession/)와 같은 키를 쓴다 */
  var STREAK_KEY = 'streak.v1';
  var STREAK_TIERS = [
    { days: 30, title: '한 달의 손' },
    { days: 14, title: '보름의 손' },
    { days: 7, title: '일주일의 손' },
    { days: 3, title: '사흘의 손' }
  ];

  function addDays(dateKey, delta) {
    var parts = String(dateKey).split('-');
    var t = Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])) + delta * 86400000;
    var d = new Date(t);
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }

  function streakInfo(state, today) {
    var set = {};
    for (var i = 0; i < state.days.length; i++) set[state.days[i]] = true;
    var cursor = set[today] ? today : addDays(today, -1);
    var count = 0;
    while (set[cursor]) {
      count++;
      cursor = addDays(cursor, -1);
    }
    var title = '';
    for (var k = 0; k < STREAK_TIERS.length; k++) {
      if (count >= STREAK_TIERS[k].days) { title = STREAK_TIERS[k].title; break; }
    }
    return { count: count, best: Math.max(state.best || 0, count), todayMarked: !!set[today], title: title };
  }

  var streak = {
    load: function () {
      var v = store.get(STREAK_KEY, null);
      if (!v || !Array.isArray(v.days)) return { v: 1, days: [], best: 0 };
      return { v: 1, days: v.days.slice(), best: Number(v.best) || 0 };
    },
    mark: function (dateKey) {
      var today = dateKey || kstDateKey();
      var v = streak.load();
      if (v.days.indexOf(today) < 0) {
        v.days.push(today);
        v.days.sort();
        if (v.days.length > 120) v.days = v.days.slice(-120);
        var info = streakInfo(v, today);
        v.best = Math.max(v.best || 0, info.count);
        store.set(STREAK_KEY, v);
      }
      return streak.info();
    },
    markToday: function () { return streak.mark(kstDateKey()); },
    info: function () { return streakInfo(streak.load(), kstDateKey()); }
  };

  /* ---------- 결과 공유 ---------- */

  function copyText(text) {
    if (global.navigator && navigator.clipboard && global.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }

  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', 'readonly');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return !!ok;
    } catch (e) {
      return false;
    }
  }

  function toast(msg) {
    var el = document.getElementById('da-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'da-toast';
      el.className = 'toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.remove('is-on'); }, 2200);
  }

  function share(text, title) {
    if (global.navigator && navigator.share) {
      navigator.share({ title: title || '데일리 아케이드', text: text }).catch(function () { /* 사용자가 취소 */ });
      return;
    }
    copyText(text).then(function (ok) {
      toast(ok ? '결과를 복사했어요. 붙여넣기 해 보세요!' : '공유 문구를 길게 눌러 복사해 주세요.');
    });
  }

  /* ---------- 결과 모달 ---------- */

  var modalEl = null;

  function ensureModal() {
    if (modalEl) return modalEl;
    var wrap = document.createElement('div');
    wrap.className = 'modal';
    wrap.id = 'da-modal';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-labelledby', 'da-modal-title');
    wrap.innerHTML =
      '<div class="modal__card" role="document">' +
        '<p class="eyebrow" id="da-modal-kicker">오늘의 결과</p>' +
        '<h2 id="da-modal-title" tabindex="-1" style="outline:none">결과</h2>' +
        '<div class="modal__rank" id="da-modal-rank" hidden>' +
          '<span class="modal__rank-letter" id="da-modal-rank-letter">S</span>' +
          '<span class="modal__rank-meta"><b id="da-modal-rank-label">S 랭크</b><i id="da-modal-rank-title"></i></span>' +
        '</div>' +
        '<p class="modal__score" id="da-modal-score">0</p>' +
        '<p class="modal__sub" id="da-modal-sub"></p>' +
        '<ul class="modal__stats" id="da-modal-stats" hidden></ul>' +
        '<p class="modal__streak" id="da-modal-streak" hidden></p>' +
        '<canvas class="modal__poster" id="da-modal-card" width="1080" height="1350" hidden></canvas>' +
        '<details class="modal__share-wrap"><summary>공유 문구 보기</summary><div class="modal__share" id="da-modal-share"></div></details>' +
        '<div class="modal__actions">' +
          '<button type="button" class="btn btn--primary" id="da-modal-share-btn">결과 공유하기</button>' +
          '<button type="button" class="btn btn--ghost" id="da-modal-save-btn" hidden>결과 카드 저장</button>' +
          '<button type="button" class="btn btn--ghost" id="da-modal-close-btn">닫기</button>' +
        '</div>' +
        '<a class="modal__cta" href="possession/">오늘의 시대 살아보기 — 아케이드 1판이면 시작 운 +5 →</a>' +
        '<button type="button" class="btn btn--ghost btn--block btn--sm" id="da-modal-retry-btn" style="margin-top:8px">다시 하기</button>' +
      '</div>';
    document.body.appendChild(wrap);
    modalEl = wrap;

    function close() { wrap.classList.remove('is-open'); }
    wrap.addEventListener('click', function (e) {
      if (e.target === wrap) close();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && wrap.classList.contains('is-open')) close();
    });
    document.getElementById('da-modal-close-btn').addEventListener('click', close);
    return wrap;
  }

  function showResult(opts) {
    var wrap = ensureModal();
    var kicker = document.getElementById('da-modal-kicker');
    var title = document.getElementById('da-modal-title');
    var score = document.getElementById('da-modal-score');
    var sub = document.getElementById('da-modal-sub');
    var box = document.getElementById('da-modal-share');
    var shareBtn = document.getElementById('da-modal-share-btn');
    var retryBtn = document.getElementById('da-modal-retry-btn');

    kicker.textContent = opts.kicker || '오늘의 결과';
    title.textContent = opts.title || '기록';
    score.textContent = opts.score === undefined || opts.score === null ? '' : String(opts.score);
    score.style.display = score.textContent ? '' : 'none';
    sub.textContent = opts.sub || '';
    var streakEl = document.getElementById('da-modal-streak');
    if (streakEl) {
      var si = DA.streak ? DA.streak.info() : null;
      streakEl.hidden = !(si && si.count);
      if (si && si.count) {
        streakEl.textContent = '🔥 ' + si.count + '일 연속' + (si.title ? ' · ' + si.title : '');
      }
    }
    box.textContent = opts.shareText || '';
    box.style.display = opts.shareText ? '' : 'none';

    // 랭크 스탬프 (S/A/B/C) — arcade.js 가 넘긴다.
    var rankEl = document.getElementById('da-modal-rank');
    if (rankEl) {
      var r = opts.rank;
      rankEl.hidden = !r;
      if (r) {
        rankEl.setAttribute('data-rank', r.letter);
        rankEl.style.setProperty('--rank-color', r.color || '#ffd166');
        document.getElementById('da-modal-rank-letter').textContent = r.letter;
        document.getElementById('da-modal-rank-label').textContent = r.label + ' · ' + r.pct;
        document.getElementById('da-modal-rank-title').textContent = r.title;
        rankEl.classList.remove('is-stamp');
        void rankEl.offsetWidth;
        rankEl.classList.add('is-stamp');
      }
    }

    // 세부 지표
    var statsEl = document.getElementById('da-modal-stats');
    if (statsEl) {
      var stats = opts.stats || [];
      statsEl.hidden = !stats.length;
      statsEl.innerHTML = stats.map(function (row) {
        return '<li><span>' + row[0] + '</span><b>' + row[1] + '</b></li>';
      }).join('');
    }

    // 공유 카드 미리보기
    var card = document.getElementById('da-modal-card');
    var saveBtn = document.getElementById('da-modal-save-btn');
    if (card && opts.cardData && DA.arcade) {
      DA.arcade.drawCard(card, opts.cardData);
      card.hidden = false;
      if (saveBtn) {
        saveBtn.hidden = false;
        saveBtn.onclick = function () {
          try {
            card.toBlob(function (blob) {
              if (!blob) { toast('카드를 저장하지 못했어요.'); return; }
              var url = URL.createObjectURL(blob);
              var a = document.createElement('a');
              a.href = url;
              a.download = '데일리-아케이드-' + DA.kstDateKey() + '-' + (opts.cardData.rank ? opts.cardData.rank.letter : 'C') + '.png';
              document.body.appendChild(a);
              a.click();
              a.remove();
              setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
              toast('결과 카드를 저장했어요.');
            }, 'image/png');
          } catch (e) { toast('카드를 저장하지 못했어요.'); }
        };
      }
    } else if (card) {
      card.hidden = true;
      if (saveBtn) saveBtn.hidden = true;
    }

    shareBtn.onclick = function () {
      share(opts.shareText || '', opts.shareTitle || '데일리 아케이드');
    };

    if (opts.onRetry) {
      retryBtn.style.display = '';
      retryBtn.textContent = opts.retryLabel || '다시 하기';
      retryBtn.onclick = function () {
        wrap.classList.remove('is-open');
        opts.onRetry();
      };
    } else {
      retryBtn.style.display = 'none';
      retryBtn.onclick = null;
    }

    wrap.classList.add('is-open');
    // 모달은 위에서부터 읽는다 — 닫기 버튼으로 포커스를 옮기면 아래로 스크롤된다.
    try { wrap.querySelector('.modal__card').scrollTop = 0; } catch (e) { /* noop */ }
    var titleEl = document.getElementById('da-modal-title');
    if (titleEl) titleEl.focus({ preventScroll: true });
  }

  /* ---------- 반응속도 등급 ---------- */

  var RANKS = [
    { max: 180, label: '번개 반사신경', pct: '상위 0.5%', hint: '프로게이머도 부러워할 속도예요.' },
    { max: 220, label: '재빠른 손', pct: '상위 3%', hint: '거의 본능적인 반응이에요.' },
    { max: 260, label: '날카로운 감각', pct: '상위 10%', hint: '평균보다 확실히 빠릅니다.' },
    { max: 300, label: '안정권', pct: '상위 30%', hint: '일상에서 충분히 빠른 반응이에요.' },
    { max: 350, label: '보통 속도', pct: '상위 55%', hint: '집중하면 더 빨라질 수 있어요.' },
    { max: 420, label: '느긋한 편', pct: '상위 80%', hint: '화면을 가까이 두고 다시 도전해 보세요.' },
    { max: 99999, label: '여유 만점', pct: '하위 20%', hint: '정확히 누르는 것도 실력이에요.' }
  ];

  function rank(ms) {
    for (var i = 0; i < RANKS.length; i++) {
      if (ms <= RANKS[i].max) {
        return { label: RANKS[i].label, pct: RANKS[i].pct, hint: RANKS[i].hint, index: i };
      }
    }
    return RANKS[RANKS.length - 1];
  }

  /* ---------- 기타 ---------- */

  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function on(el, ev, fn, opts) {
    if (el) el.addEventListener(ev, fn, opts || false);
  }

  function pageUrl() {
    try {
      return global.location.origin + global.location.pathname;
    } catch (e) {
      return SITE_URL;
    }
  }

  DA.kstDateKey = kstDateKey;
  DA.kstLabel = kstLabel;
  DA.kstShort = kstShort;
  DA.kstParts = kstParts;
  DA.msToMidnight = msToMidnight;
  DA.fmtCountdown = fmtCountdown;
  DA.fmtInt = fmtInt;
  DA.hashSeed = hashSeed;
  DA.mulberry32 = mulberry32;
  DA.dailyRng = dailyRng;
  DA.randInt = randInt;
  DA.shuffle = shuffle;
  DA.store = store;
  DA.best = best;
  DA.daily = daily;
  DA.stamp = stamp;
  DA.streak = streak;
  DA.GAMES = GAMES;
  DA.copyText = copyText;
  DA.toast = toast;
  DA.share = share;
  DA.showResult = showResult;
  DA.rank = rank;
  DA.qs = qs;
  DA.qsa = qsa;
  DA.on = on;
  DA.pageUrl = pageUrl;
  DA.SITE_URL = SITE_URL;

  global.DA = DA;
})(typeof window !== 'undefined' ? window : this);
