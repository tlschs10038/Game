/* ==========================================================================
   패턴 기억력 챌린지 — 4x4 격자에 잠깐 켜지는 칸을 기억해 그대로 누릅니다.
   레벨이 오를수록 칸 수가 늘고, 한 번 틀리면 판이 끝납니다.
   ========================================================================== */
(function () {
  'use strict';

  var DA = window.DA;
  var gridEl = DA.qs('[data-grid]');
  if (!gridEl) return;

  var SIZE = 16;
  var MAX_CELLS = 12;
  var cells = [];
  for (var i = 0; i < SIZE; i++) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'memory-cell';
    b.setAttribute('aria-label', '칸 ' + (i + 1));
    b.setAttribute('disabled', 'disabled');
    b.setAttribute('data-index', String(i));
    gridEl.appendChild(b);
    cells.push(b);
  }

  var levelEl = DA.qs('[data-level]');
  var scoreEl = DA.qs('[data-score]');
  var bestEl = DA.qs('[data-best-level]');
  var streakEl = DA.qs('[data-streak]');
  var statusEl = DA.qs('[data-status]');
  var startBtn = DA.qs('[data-start]');
  var dailyEl = DA.qs('[data-daily-record]');
  var timerBar = DA.qs('[data-mtimer]');
  var timerFill = timerBar ? timerBar.querySelector('i') : null;
  var progTrack = DA.qs('[data-memory-progress]');
  var progFill = DA.qs('[data-memory-progress-fill]');
  var progLabel = DA.qs('[data-memory-progress-label]');

  function paintProgress() {
    if (!progFill || !progLabel) return;
    var total = pattern.length;
    var pct = total ? Math.round((picked.length / total) * 100) : 0;
    progFill.style.width = pct + '%';
    if (progTrack) progTrack.setAttribute('aria-valuenow', String(pct));
    if (!total) progLabel.textContent = '시작 전';
    else if (phase === 'show') progLabel.textContent = 'Lv.' + level + ' · ' + total + '칸 외우는 중';
    else if (picked.length >= total) progLabel.textContent = 'Lv.' + level + ' 완료!';
    else progLabel.textContent = 'Lv.' + level + ' · 남은 칸 ' + (total - picked.length) + ' / ' + total;
  }

  var mode = 'daily';
  var level = 1;
  var score = 0;
  var pattern = [];
  var picked = [];
  var phase = 'idle';        /* idle | show | input | cleared | over */
  var rng = Math.random;
  var timer = null;
  var countTimer = null;

  function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function updateStats() {
    if (levelEl) levelEl.textContent = 'Lv.' + level;
    if (scoreEl) scoreEl.textContent = DA.fmtInt(score);
    if (bestEl) {
      var bestLv = DA.store.get('best.memory.level', 0) || 0;
      bestEl.textContent = bestLv ? 'Lv.' + bestLv : '—';
    }
    if (streakEl) {
      var st = DA.store.get('streak.memory', null) || { last: '', days: 0 };
      streakEl.textContent = (st.last === DA.kstDateKey() ? (st.days || 0) : 0) + '일';
    }
    if (dailyEl) {
      var rec = DA.daily.get('memory');
      dailyEl.textContent = rec && rec.level ? 'Lv.' + rec.level + ' · ' + DA.fmtInt(rec.score) + '점' : '—';
    }
  }

  function clearBoard() {
    for (var i = 0; i < cells.length; i++) {
      cells[i].classList.remove('is-lit', 'is-picked', 'is-wrong', 'is-hint');
      cells[i].style.animationDelay = '';
      cells[i].setAttribute('disabled', 'disabled');
      cells[i].setAttribute('aria-pressed', 'false');
    }
    hideTimerBar();
  }

  /* 외우는 시간이 얼마나 남았는지 막대로 보여 준다 — 숫자만 읽는 것보다 급한 느낌이 산다. */
  function showTimerBar(total) {
    if (!timerBar) return;
    timerBar.hidden = false;
    timerBar.classList.remove('is-on');
    void timerBar.offsetWidth;
    timerBar.style.setProperty('--dur', total + 'ms');
    timerBar.classList.add('is-on');
  }

  function hideTimerBar() {
    if (!timerBar) return;
    timerBar.classList.remove('is-on');
    timerBar.hidden = true;
    if (timerFill) timerFill.style.transform = '';
  }

  function cellCount(lv) {
    return Math.min(2 + lv, MAX_CELLS);
  }

  function showMs(lv) {
    return Math.min(3000, 900 + cellCount(lv) * 180);
  }

  function nextPattern() {
    var count = cellCount(level);
    var order = DA.shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], rng);
    return order.slice(0, count);
  }

  function showLevel() {
    if (phase === 'over') return;
    clearBoard();
    picked = [];
    pattern = nextPattern();
    phase = 'show';

    /* 칸이 하나씩 차례로 켜지면 눈이 따라가기 쉬워진다(규칙은 그대로, 연출만 순차). */
    var step = pattern.length > 1 ? Math.min(110, Math.round((showMs(level) * 0.55) / pattern.length)) : 0;
    for (var i = 0; i < pattern.length; i++) {
      cells[pattern[i]].style.animationDelay = (i * step) + 'ms';
      cells[pattern[i]].classList.add('is-lit');
    }

    var total = showMs(level);
    var endsAt = Date.now() + total;
    showTimerBar(total);

    paintProgress();
    setStatus('패턴을 외우세요 · ' + pattern.length + '칸');

    clearInterval(countTimer);
    countTimer = setInterval(function () {
      var left = Math.max(0, endsAt - Date.now());
      if (left <= 0) {
        clearInterval(countTimer);
        return;
      }
      setStatus('패턴을 외우세요 · ' + pattern.length + '칸 · ' + (left / 1000).toFixed(1) + '초');
    }, 100);

    timer = setTimeout(function () {
      clearInterval(countTimer);
      clearBoard();
      phase = 'input';
      for (var j = 0; j < cells.length; j++) cells[j].removeAttribute('disabled');
      paintProgress();
      setStatus('기억한 ' + pattern.length + '칸을 차례로 눌러 주세요.');
      if (cells[0]) cells[0].focus({ preventScroll: true });
    }, total);
  }

  function levelClear() {
    phase = 'cleared';
    var bonus = level * 100 + pattern.length * 50;
    score += bonus;
    level += 1;
    if (DA.arcade) {
      DA.arcade.sfx.level(level);
      DA.arcade.combo.hit();
      DA.arcade.buzz([8, 22, 8]);
      DA.arcade.float('+' + DA.fmtInt(bonus), { kind: 'great' });
      if (level === 5 || level === 10 || level === 15) {
        DA.arcade.milestone('lv-' + level, 'Lv.' + level + ' 돌파!', {
          icon: '★',
          level: Math.min(10, level),
          confetti: level >= 10 ? 60 : 26
        });
      }
    }
    paintProgress();
    updateStats();
    setStatus('정답! +' + DA.fmtInt(bonus) + '점 · 다음 레벨 준비 중…');
    timer = setTimeout(showLevel, 750);
  }

  function endRun(reason) {
    phase = 'over';
    clearTimeout(timer);
    clearInterval(countTimer);
    hideTimerBar();
    for (var i = 0; i < cells.length; i++) cells[i].setAttribute('disabled', 'disabled');

    var cleared = level - 1;
    var prevBest = DA.store.get('best.memory.level', 0);
    var isRecord = cleared > prevBest;
    if (isRecord) DA.store.set('best.memory.level', cleared);

    if (mode === 'daily') {
      var prev = DA.daily.get('memory');
      if (!prev || cleared > (prev.level || 0)) {
        DA.daily.save('memory', { level: cleared, score: score });
      }
      DA.stamp.mark('memory');
    }
    document.dispatchEvent(new CustomEvent('da:played'));

    var lines = [
      '데일리 아케이드 · 패턴 기억력' + (mode === 'daily' ? ' ' + DA.kstDateKey() : ' (자유 모드)'),
      'Lv.' + cleared + ' · ' + DA.fmtInt(score) + '점',
      DA.pageUrl()
    ];

    if (DA.arcade) {
      DA.arcade.finish({
        game: 'memory',
        gameTitle: '패턴 기억력',
        kicker: mode === 'daily' ? '오늘의 기억력' : '자유 모드 결과',
        title: isRecord ? '새 최고 레벨!' : '기록',
        score: 'Lv.' + cleared,
        scoreLabel: 'LEVEL',
        metrics: { level: cleared },
        stats: [['점수', DA.fmtInt(score) + '점'], ['최고 레벨', 'Lv.' + cleared], ['최고 콤보', '×' + DA.arcade.combo.best], ['날짜', DA.kstShort()]],
        sub: (reason === 'wrong' ? '패턴이 조금 달랐어요. ' : '') + DA.fmtInt(score) + '점 · ' + DA.kstShort() + ' 기준',
        shareText: lines.join('\n'),
        onRetry: function () { startRun(); },
        retryLabel: '다시 도전'
      });
    } else {
      DA.showResult({
        kicker: mode === 'daily' ? '오늘의 기억력' : '자유 모드 결과',
        title: isRecord ? '새 최고 레벨!' : '기록',
        score: 'Lv.' + cleared,
        sub: (reason === 'wrong' ? '패턴이 조금 달랐어요. ' : '') + DA.fmtInt(score) + '점 · ' + DA.kstShort() + ' 기준',
        shareText: lines.join('\n'),
        onRetry: function () { startRun(); },
        retryLabel: '다시 도전'
      });
    }
  }

  function pick(index) {
    if (phase !== 'input') return;
    if (picked.indexOf(index) !== -1) return;
    if (pattern.indexOf(index) === -1) {
      cells[index].classList.add('is-wrong');
      if (DA.arcade) { DA.arcade.sfx.bad(); DA.arcade.combo.miss(); DA.arcade.shake(gridEl, 1); DA.arcade.buzz([40, 70, 40]); }
      phase = 'show';
      for (var i = 0; i < cells.length; i++) cells[i].setAttribute('disabled', 'disabled');
      /* 정답을 잠깐 보여 준다 */
      for (var j = 0; j < pattern.length; j++) cells[pattern[j]].classList.add('is-hint');
      setStatus('앗, 그 칸이 아니에요. 정답은 이 칸들이었어요.');
      timer = setTimeout(function () { endRun('wrong'); }, 1100);
      return;
    }
    picked.push(index);
    paintProgress();
    cells[index].classList.add('is-picked');
    cells[index].setAttribute('aria-pressed', 'true');
    setStatus('좋아요 · ' + picked.length + ' / ' + pattern.length);
    if (picked.length === pattern.length) levelClear();
  }

  function touchStreak() {
    var data = DA.store.get('streak.memory', null) || { last: '', days: 0 };
    var today = DA.kstDateKey();
    if (data.last === today) return;
    var y = new Date(Date.now() + 9 * 3600 * 1000 - 24 * 3600 * 1000);
    var yKey = y.getUTCFullYear() + '-' + ('0' + (y.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + y.getUTCDate()).slice(-2);
    var days = data.last === yKey ? (data.days || 0) + 1 : 1;
    DA.store.set('streak.memory', { last: today, days: days });
  }

  function startRun() {
    clearTimeout(timer);
    clearInterval(countTimer);
    level = 1;
    score = 0;
    picked = [];
    phase = 'idle';
    if (DA.arcade) { DA.arcade.combo.reset(); DA.arcade.sfx.select(); }
    rng = mode === 'daily' ? DA.dailyRng('memory') : Math.random;
    touchStreak();
    updateStats();
    showLevel();
    /* 좁은 화면에서는 격자가 화면 안에 들어오도록 부드럽게 스크롤 */
    if (window.innerWidth < 720 && gridEl.scrollIntoView) {
      gridEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }

  DA.on(gridEl, 'click', function (e) {
    var target = e.target;
    if (!target || !target.getAttribute || target.getAttribute('data-index') === null) return;
    pick(Number(target.getAttribute('data-index')));
  });

  DA.on(startBtn, 'click', function () {
    startRun();
  });

  DA.qsa('[data-mode-btn]').forEach(function (btn) {
    DA.on(btn, 'click', function () {
      var next = btn.getAttribute('data-mode-btn');
      if (next === mode) return;
      mode = next;
      DA.qsa('[data-mode-btn]').forEach(function (b) {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      clearTimeout(timer);
      clearInterval(countTimer);
      phase = 'idle';
      level = 1;
      score = 0;
      clearBoard();
      setStatus('시작 버튼을 누르면 바로 시작합니다.');
      updateStats();
    });
  });

  updateStats();
})();
