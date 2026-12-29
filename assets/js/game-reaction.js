/* ==========================================================================
   순간 반응속도 테스트 — 5회 평균, 등급/백분위 피드백
   초록색이 된 뒤 화면(또는 스페이스바)을 누르면 밀리초를 잽니다.
   ========================================================================== */
(function () {
  'use strict';

  var DA = window.DA;
  var stage = DA.qs('[data-stage]');
  if (!stage) return;

  var bigEl = DA.qs('[data-big]');
  var subEl = DA.qs('[data-sub]');
  var signalEl = DA.qs('[data-signal]');
  var roundEl = DA.qs('[data-round]');
  var avgEl = DA.qs('[data-avg]');
  var bestRoundEl = DA.qs('[data-best-round]');
  var bestAvgEl = DA.qs('[data-best-avg]');
  var listEl = DA.qs('[data-rounds]');
  var startBtn = DA.qs('[data-start]');
  var dotsEl = DA.qs('[data-dots]');
  var liveEl = DA.qs('[data-premium-live]');

  var TOTAL_ROUNDS = 5;
  var state = 'idle';        /* idle | wait | go | early | result | done */
  var mode = 'daily';
  var rounds = [];
  var earlyCount = 0;
  var fastStreak = 0;
  var timer = null;
  var goTime = 0;
  var rng = Math.random;

  /* 5회 진행을 점으로 보여 준다 — 지금 몇 번째인지 세지 않아도 되도록. */
  var dots = [];
  if (dotsEl) {
    for (var d = 0; d < TOTAL_ROUNDS; d++) {
      var dot = document.createElement('span');
      dot.className = 'rdots__dot';
      dotsEl.appendChild(dot);
      dots.push(dot);
    }
  }

  function paintDots() {
    for (var i = 0; i < dots.length; i++) {
      var done = i < rounds.length;
      var shape = '';
      if (done) shape = rounds[i] <= 220 ? 'is-fast' : rounds[i] <= 320 ? 'is-ok' : 'is-slow';
      dots[i].className = 'rdots__dot' + (done ? ' is-done ' + shape : '') + (!done && i === rounds.length ? ' is-next' : '');
    }
  }

  /* 한 회 결과에 붙는 판정 — 숫자만 보여 주면 감이 안 와서 한 단어를 붙인다. */
  function verdictOf(ms) {
    if (ms <= 200) return { label: '번개!', kind: 'hot' };
    if (ms <= 250) return { label: '빠름', kind: 'good' };
    if (ms <= 320) return { label: '좋음', kind: '' };
    if (ms <= 400) return { label: '느긋함', kind: '' };
    return { label: '천천히', kind: '' };
  }

  function now() {
    if (window.performance && typeof window.performance.now === 'function') return window.performance.now();
    return Date.now();
  }

  function setStage(next, big, sub, signal) {
    state = next;
    stage.setAttribute('data-state', next);
    if (bigEl) bigEl.textContent = big;
    if (subEl) subEl.textContent = sub;
    if (signalEl && signal !== undefined) signalEl.textContent = signal;
    if (roundEl) {
      var label = next === 'go' ? '지금 누르세요' : '';
      roundEl.textContent = label;
    }
  }

  function paintLive() {
    if (!liveEl) return;
    if (!rounds.length) {
      liveEl.innerHTML = '중앙값 <b>—</b> · 편차 <b>—</b> · 성급한 클릭 <b>' + earlyCount + '회</b>';
      return;
    }
    var sorted = rounds.slice().sort(function (a, b) { return a - b; });
    var mid = Math.floor(sorted.length / 2);
    var median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    var spread = sorted[sorted.length - 1] - sorted[0];
    liveEl.innerHTML = '중앙값 <b>' + Math.round(median) + 'ms</b> · 편차 <b>' +
      Math.round(spread) + 'ms</b> · 성급한 클릭 <b>' + earlyCount + '회</b>';
  }

  function updateStats() {
    paintLive();
    if (avgEl) {
      if (!rounds.length) avgEl.textContent = '—';
      else {
        var sum = 0;
        for (var i = 0; i < rounds.length; i++) sum += rounds[i];
        avgEl.textContent = String(Math.round(sum / rounds.length)) + 'ms';
      }
    }
    if (bestRoundEl) {
      bestRoundEl.textContent = rounds.length ? String(Math.round(Math.min.apply(null, rounds))) + 'ms' : '—';
    }
    var best = DA.store.get('best.reaction.avg', 0);
    if (bestAvgEl) bestAvgEl.textContent = best ? String(Math.round(best)) + 'ms' : '—';
  }

  function renderRounds() {
    if (!listEl) return;
    listEl.innerHTML = '';
    var scale = Math.max(450, Math.max.apply(null, rounds.concat([1])));
    for (var i = 0; i < rounds.length; i++) {
      var li = document.createElement('li');
      var no = document.createElement('span');

      var bar = document.createElement('span');
      bar.className = 'bar';
      var fill = document.createElement('i');
      fill.style.width = Math.max(6, Math.min(100, (rounds[i] / scale) * 100)) + '%';
      bar.appendChild(fill);

      var t = document.createElement('span');
      t.className = 't';
      t.textContent = Math.round(rounds[i]) + 'ms';

      li.appendChild(no);
      li.appendChild(bar);
      li.appendChild(t);
      listEl.appendChild(li);
    }
  }

  function beginRound() {
    if (rounds.length >= TOTAL_ROUNDS) {
      finish();
      return;
    }
    setStage('wait', '기다리세요…', '초록색으로 바뀌면 바로 누르세요. (' + (rounds.length + 1) + '/' + TOTAL_ROUNDS + '회)', '…');
    var delay = 1200 + rng() * 2300;
    timer = setTimeout(function () {
      goTime = now();
      setStage('go', '지금!', '눌러요!', '⚡');
    }, delay);
  }

  function tap() {
    if (state === 'idle') {
      start();
      return;
    }
    if (state === 'wait') {
      clearTimeout(timer);
      earlyCount += 1;
      paintLive();
      if (DA.arcade) { DA.arcade.sfx.bad(); DA.arcade.combo.miss(); DA.arcade.shake(stage, 0.6); DA.arcade.buzz([30, 60, 30]); }
      setStage('early', '너무 빨라요!', '초록색이 된 뒤에 눌러야 기록됩니다. 이번 판은 다시 합니다.', '!');
      timer = setTimeout(function () { beginRound(); }, 950);
      return;
    }
    if (state === 'go') {
      var ms = now() - goTime;
      rounds.push(ms);
      var verdict = verdictOf(ms);
      if (DA.arcade) {
        DA.arcade.sfx.good(rounds.length);
        DA.arcade.float(Math.round(ms) + 'ms', { kind: ms <= 250 ? 'great' : 'plain' });
        DA.arcade.buzz(ms <= 250 ? [10, 26, 10] : 8);
        if (ms <= 280) {
          fastStreak += 1;
          DA.arcade.combo.hit();
        } else {
          fastStreak = 0;
          DA.arcade.combo.miss();
        }
        if (ms <= 200) {
          /* 첫 '번개'는 크게 한 번, 그 뒤로는 한 줄 배지만 */
          var first = DA.arcade.milestone('sub200', '번개 반응 ' + Math.round(ms) + 'ms!', { icon: '⚡', confetti: 16 });
          if (!first) DA.arcade.badge('번개 ' + Math.round(ms) + 'ms', { kind: 'hot', icon: '⚡' });
        }
        if (fastStreak === 3) DA.arcade.badge('3연속 250ms 이내!', { kind: 'hot', icon: '🔥' });
        if (fastStreak >= 5) DA.arcade.milestone('streak5', fastStreak + '연속 250ms 이내!', { icon: '🔥', confetti: 30 });
      }
      setStage('result', Math.round(ms) + 'ms', verdict.label + ' · 다음 판을 준비합니다…', '✓');
      renderRounds();
      paintDots();
      updateStats();
      timer = setTimeout(function () {
        if (rounds.length >= TOTAL_ROUNDS) finish();
        else beginRound();
      }, 850);
      return;
    }
    /* early / result / done 에서의 탭은 무시 */
  }

  function finish() {
    var avg = 0;
    for (var i = 0; i < rounds.length; i++) avg += rounds[i];
    avg = Math.round(avg / rounds.length);
    var rank = DA.rank(avg);

    var prevBest = DA.store.get('best.reaction.avg', 0);
    var isRecord = !prevBest || avg < prevBest;
    if (isRecord) DA.store.set('best.reaction.avg', avg);

    if (mode === 'daily') {
      var prev = DA.daily.get('reaction');
      if (!prev || avg < (prev.avg || 999999)) {
        DA.daily.save('reaction', { avg: avg, best: Math.round(Math.min.apply(null, rounds)), rounds: rounds.map(Math.round) });
      }
      DA.stamp.mark('reaction');
    }
    document.dispatchEvent(new CustomEvent('da:played'));

    setStage('done', avg + 'ms', rank.label + ' · ' + rank.pct, '★');

    var lines = [
      '데일리 아케이드 · 반응속도' + (mode === 'daily' ? ' ' + DA.kstDateKey() : ' (자유 모드)'),
      '평균 ' + avg + 'ms · 최고 ' + Math.round(Math.min.apply(null, rounds)) + 'ms',
      rank.label + ' (' + rank.pct + ')',
      DA.pageUrl()
    ];

    if (DA.arcade) {
      var letter = rank.index <= 1 ? 'S' : rank.index === 2 ? 'A' : rank.index <= 4 ? 'B' : 'C';
      var colors = { S: '#ffd166', A: '#06d6a0', B: '#4cc9f0', C: '#adb5bd' };
      DA.arcade.finish({
        game: 'reaction',
        rank: { letter: letter, label: letter + ' 랭크', title: rank.label, pct: rank.pct, color: colors[letter], hint: rank.hint },
        gameTitle: '순간 반응속도',
        kicker: mode === 'daily' ? '오늘의 반응속도' : '자유 모드 결과',
        title: isRecord ? '개인 최고 기록!' : rank.label,
        score: avg + 'ms',
        scoreLabel: 'AVERAGE',
        metrics: { avg: avg },
        stats: [['평균', avg + 'ms'], ['최고', Math.round(Math.min.apply(null, rounds)) + 'ms'], ['최고 콤보', '×' + DA.arcade.combo.best], ['성급한 클릭', earlyCount + '회']],
        sub: rank.hint + (earlyCount ? ' (성급한 클릭 ' + earlyCount + '회)' : ''),
        shareText: lines.join('\n'),
        onRetry: function () { start(); },
        retryLabel: '5회 다시 재기'
      });
    } else {
      DA.showResult({
        kicker: mode === 'daily' ? '오늘의 반응속도' : '자유 모드 결과',
        title: isRecord ? '개인 최고 기록!' : rank.label,
        score: avg + 'ms',
        sub: rank.hint + (earlyCount ? ' (성급한 클릭 ' + earlyCount + '회)' : ''),
        shareText: lines.join('\n'),
        onRetry: function () { start(); },
        retryLabel: '5회 다시 재기'
      });
    }
    updateStats();
  }

  function start() {
    clearTimeout(timer);
    rounds = [];
    earlyCount = 0;
    fastStreak = 0;
    if (DA.arcade) { DA.arcade.combo.reset(); DA.arcade.sfx.select(); }
    rng = mode === 'daily' ? DA.dailyRng('reaction') : Math.random;
    if (listEl) listEl.innerHTML = '';
    paintDots();
    updateStats();
    beginRound();
  }

  /* 화면 탭 — 누르는 순간(pointerdown)에 재어 click 지연을 측정에서 뺀다.
     pointerdown 뒤 따라오는 click은 한 번만 세도록 무시한다. */
  var lastPointerTap = 0;
  DA.on(stage, 'pointerdown', function (e) {
    lastPointerTap = Date.now();
    if (e.preventDefault) e.preventDefault();
    tap();
  });
  DA.on(stage, 'click', function () {
    if (Date.now() - lastPointerTap < 600) return;
    tap();
  });
  DA.on(stage, 'keydown', function (e) {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      tap();
    }
  });

  /* 스페이스바 */
  DA.on(document, 'keydown', function (e) {
    if (e.code !== 'Space' && e.key !== ' ') return;
    var tag = document.activeElement ? document.activeElement.tagName : '';
    if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT') return;
    var modal = document.getElementById('da-modal');
    if (modal && modal.classList.contains('is-open')) return;
    e.preventDefault();
    tap();
  });

  DA.on(startBtn, 'click', function () { start(); });

  DA.qsa('[data-mode-btn]').forEach(function (btn) {
    DA.on(btn, 'click', function () {
      var next = btn.getAttribute('data-mode-btn');
      if (next === mode) return;
      mode = next;
      DA.qsa('[data-mode-btn]').forEach(function (b) {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      clearTimeout(timer);
      rounds = [];
      earlyCount = 0;
      fastStreak = 0;
      setStage('idle', '준비되면 시작하세요', '아래 시작 버튼을 누르면 5회 측정이 시작됩니다.', '⚡');
      if (listEl) listEl.innerHTML = '';
      paintDots();
      updateStats();
    });
  });

  updateStats();
  renderRounds();
  paintDots();
})();
