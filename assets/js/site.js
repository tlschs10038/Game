/* ==========================================================================
   데일리 아케이드 — 사이트 공통 UI
   테마 전환, 모바일 메뉴, KST 자정 카운트다운, 오늘의 스탬프/기록 표시
   ========================================================================== */
(function () {
  'use strict';

  var DA = window.DA;
  if (!DA) return;

  var root = document.documentElement;

  /* ---------- 테마 ---------- */

  function currentTheme() {
    var saved = null;
    try { saved = localStorage.getItem('da.theme'); } catch (e) { saved = null; }
    if (saved === 'light' || saved === 'dark') return saved;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) return 'light';
    return 'dark';
  }

  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    var btn = document.querySelector('[data-theme-toggle]');
    if (btn) {
      var next = theme === 'dark' ? '라이트 모드로 보기' : '다크 모드로 보기';
      btn.setAttribute('aria-label', next);
      btn.setAttribute('title', next);
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta && !meta.getAttribute('media')) {
      meta.setAttribute('content', theme === 'dark' ? '#0b0e14' : '#f4f6fb');
    }
  }

  applyTheme(currentTheme());

  DA.on(document.querySelector('[data-theme-toggle]'), 'click', function () {
    var next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    try { localStorage.setItem('da.theme', next); } catch (e) { /* 무시 */ }
    applyTheme(next);
  });

  /* ---------- 모바일 메뉴 ---------- */

  var menuBtn = document.querySelector('[data-menu-toggle]');
  DA.on(menuBtn, 'click', function () {
    var open = document.body.classList.toggle('nav-open');
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  DA.on(document, 'keydown', function (e) {
    if (e.key === 'Escape' && document.body.classList.contains('nav-open')) {
      document.body.classList.remove('nav-open');
      if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
    }
  });

  var nav = document.getElementById('nav');
  if (nav) {
    DA.on(nav, 'click', function (e) {
      if (e.target && e.target.tagName === 'A') {
        document.body.classList.remove('nav-open');
        if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
      }
    });
  }

  /* ---------- 푸터 연도 ---------- */

  DA.qsa('[data-year]').forEach(function (el) {
    el.textContent = String(new Date().getFullYear());
  });

  /* ---------- KST 날짜 / 카운트다운 ---------- */

  DA.qsa('[data-kst-date]').forEach(function (el) {
    el.textContent = DA.kstLabel();
  });

  DA.qsa('[data-kst-short]').forEach(function (el) {
    el.textContent = DA.kstShort();
  });

  DA.qsa('[data-kst-key]').forEach(function (el) {
    el.textContent = DA.kstDateKey();
  });

  var clocks = DA.qsa('[data-countdown]');
  if (clocks.length) {
    var tick = function () {
      var text = DA.fmtCountdown(DA.msToMidnight());
      clocks.forEach(function (el) { el.textContent = text; });
    };
    tick();
    setInterval(tick, 1000);
  }

  /* ---------- 오늘의 스탬프 ---------- */

  var grid = document.querySelector('[data-stamp-grid]');
  if (grid) {
    var render = function () {
      var count = DA.stamp.count();
      DA.qsa('[data-stamp-game]', grid).forEach(function (slot) {
        var done = DA.stamp.has(slot.getAttribute('data-stamp-game'));
        slot.classList.toggle('is-done', done);
        var label = slot.getAttribute('data-label') || '';
        slot.setAttribute('aria-label', label + (done ? ' — 오늘 완료' : ' — 오늘 미완료'));
      });
      DA.qsa('[data-stamp-count]').forEach(function (el) {
        el.textContent = count + ' / ' + DA.GAMES.length;
      });
      var msg = document.querySelector('[data-stamp-message]');
      if (msg) {
        if (count === 0) msg.textContent = '게임을 하나 골라 오늘의 기록을 남겨 보세요.';
        else if (count < DA.GAMES.length) msg.textContent = '좋아요! ' + (DA.GAMES.length - count) + '개만 더 하면 오늘의 스탬프가 완성됩니다.';
        else msg.textContent = '오늘의 스탬프 완성! 내일 자정에 새 판이 열립니다.';
      }
      /* 네 판을 모두 채운 날, 홈에 들어오면 한 번만 축하한다(하루 한 번). */
      if (count === DA.GAMES.length) celebrateStamp();
    };
    render();
    DA.on(document, 'da:played', render);
  }

  function celebrateStamp() {
    var key = 'celebrated.stamp.' + DA.kstDateKey();
    if (DA.store.get(key, null)) return;
    DA.store.set(key, Date.now());
    setTimeout(function () {
      if (DA.arcade) DA.arcade.milestone('stamp-' + DA.kstDateKey(), '오늘의 스탬프 완성!', { icon: '✹', confetti: 54 });
      DA.toast('오늘의 스탬프 ' + DA.GAMES.length + '종을 모두 채웠어요. 내일 자정에 새 판이 열립니다.');
    }, 700);
  }

  /* ---------- 연속 플레이 마일스톤 ---------- */
  /* 3·7·14·30일처럼 눈에 띄는 고비에만 한 번씩 알린다(하루 한 번). */
  (function celebrateStreak() {
    if (!DA.streak) return;
    var info = DA.streak.info();
    if (!info || !info.todayMarked || !info.count) return;
    var TIERS = [3, 7, 14, 30, 60];
    if (TIERS.indexOf(info.count) === -1) return;
    var key = 'celebrated.' + info.count + '.' + DA.kstDateKey();
    if (DA.store.get(key, null)) return;
    DA.store.set(key, Date.now());
    setTimeout(function () {
      if (DA.arcade) DA.arcade.milestone('streak-' + info.count, info.count + '일 연속 기록!', { icon: '🔥', confetti: 40 });
      DA.toast(info.count + '일 연속 플레이' + (info.title ? ' · ' + info.title : '') + ' 기록 중이에요.');
    }, 900);
  })();

  /* ---------- 연속 플레이 (타인의 오늘과 같은 기록) ---------- */

  var streakSlot = document.querySelector('[data-streak]');
  if (streakSlot && DA.streak) {
    var si = DA.streak.info();
    if (si.count > 0) {
      streakSlot.innerHTML = '🔥 <b>' + si.count + '일 연속</b>' + (si.title ? ' · ' + si.title : '');
      streakSlot.setAttribute('title', si.todayMarked ? '오늘 한 판을 마쳤습니다' : '오늘 한 판이면 ' + (si.count + 1) + '일째');
      streakSlot.hidden = false;
    } else {
      streakSlot.hidden = true;
    }
  }

  /* ---------- 홈 게임 카드: 오늘 기록 ---------- */

  var LABELS = {
    '2048': function (rec) {
      if (!rec) return '아직 기록 없음';
      return '오늘 <b>' + DA.fmtInt(rec.score) + '점</b>';
    },
    reaction: function (rec) {
      if (!rec) return '아직 기록 없음';
      return '오늘 평균 <b>' + rec.avg + 'ms</b>';
    },
    memory: function (rec) {
      if (!rec) return '아직 기록 없음';
      return '오늘 <b>Lv.' + rec.level + '</b>';
    },
    baseball: function (rec) {
      if (!rec) return '아직 기록 없음';
      return rec.solved ? '<b>' + rec.tries + '회</b> 만에 정답' : '<b>미해결</b> · 내일 다시';
    }
  };

  DA.qsa('[data-card]').forEach(function (card) {
    var game = card.getAttribute('data-card');
    var rec = DA.daily.get(game);
    var slot = card.querySelector('[data-record]');
    if (slot && LABELS[game]) slot.innerHTML = LABELS[game](rec);
    if (rec) {
      card.classList.add('is-played');
      var badge = card.querySelector('[data-played-badge]');
      if (badge) {
        /* 오늘 받은 랭크가 있으면 카드에서 바로 보이게 한다(arcade.js가 저장). */
        var rank = DA.store.get('dailyrank.' + game + '.' + DA.kstDateKey(), null);
        badge.hidden = false;
        if (rank) {
          badge.textContent = '오늘 완료 · ' + rank;
          badge.setAttribute('data-rank', rank);
        }
      }
    }
  });
})();
