/* ==========================================================================
   오늘의 숫자 퍼즐 (2048 스타일) — 직접 구현한 오리지널 병합 퍼즐
   조작: 방향키/WASD, 화면 스와이프, 화면 방향 버튼
   ========================================================================== */
(function () {
  'use strict';

  var DA = window.DA;
  var boardEl = DA.qs('[data-board]');
  if (!boardEl) return;

  var SIZE = 4;
  var cells = [];
  for (var i = 0; i < SIZE * SIZE; i++) {
    var cell = document.createElement('div');
    cell.className = 'cell';
    cell.setAttribute('data-v', '0');
    cell.setAttribute('role', 'gridcell');
    boardEl.appendChild(cell);
    cells.push(cell);
  }

  var state = {
    mode: 'daily',
    board: [],
    score: 0,
    moves: 0,
    over: false,
    reached2048: false,
    rng: Math.random
  };

  var scoreEl = DA.qs('[data-score]');
  var bestEl = DA.qs('[data-best]');
  var maxEl = DA.qs('[data-max]');
  var movesEl = DA.qs('[data-moves]');
  var dailyEl = DA.qs('[data-daily-record]');
  var goalEl = DA.qs('[data-goal]');
  var goalFillEl = DA.qs('[data-goal-fill]');
  var goalLabelEl = DA.qs('[data-goal-label]');
  var undoBtn = DA.qs('[data-undo]');
  var undoStack = [];
  var gameSeq = 0;

  /* 목표 타일 — 다음에 노릴 숫자를 항상 화면에 띄워 둔다. */
  var GOALS = [128, 256, 512, 1024, 2048, 4096];

  function nextGoal(tile) {
    for (var g = 0; g < GOALS.length; g++) {
      if (tile < GOALS[g]) return GOALS[g];
    }
    return null;
  }

  function renderGoal(tile) {
    if (!goalEl) return;
    var goal = nextGoal(tile || 0);
    if (!goal) {
      goalEl.classList.add('is-max');
      if (goalLabelEl) goalLabelEl.textContent = '최고 단계';
      if (goalFillEl) goalFillEl.style.width = '100%';
      return;
    }
    goalEl.classList.remove('is-max');
    var prev = 0;
    for (var g = 0; g < GOALS.length; g++) {
      if (GOALS[g] < goal) prev = GOALS[g];
    }
    var span = goal - prev;
    var pct = span > 0 ? Math.max(0, Math.min(1, (tile - prev) / span)) : 0;
    if (goalFillEl) goalFillEl.style.width = Math.round(pct * 100) + '%';
    if (goalLabelEl) goalLabelEl.textContent = String(goal);
  }

  function lineIndices(dir, line) {
    var out = [];
    for (var j = 0; j < SIZE; j++) {
      var r;
      var c;
      if (dir === 'left') { r = line; c = j; }
      else if (dir === 'right') { r = line; c = SIZE - 1 - j; }
      else if (dir === 'up') { r = j; c = line; }
      else { r = SIZE - 1 - j; c = line; }
      out.push(r * SIZE + c);
    }
    return out;
  }

  function slideLine(vals) {
    var src = [];
    var i;
    for (i = 0; i < SIZE; i++) {
      if (vals[i] !== 0) src.push(vals[i]);
    }
    var out = [];
    var flags = [];
    var gained = 0;
    var k = 0;
    while (k < src.length) {
      if (k + 1 < src.length && src[k] === src[k + 1]) {
        out.push(src[k] * 2);
        flags.push(true);
        gained += src[k] * 2;
        k += 2;
      } else {
        out.push(src[k]);
        flags.push(false);
        k += 1;
      }
    }
    while (out.length < SIZE) {
      out.push(0);
      flags.push(false);
    }
    return { line: out, flags: flags, gained: gained };
  }

  function maxTile() {
    var m = 0;
    for (var i = 0; i < state.board.length; i++) {
      if (state.board[i] > m) m = state.board[i];
    }
    return m;
  }

  function spawn() {
    var empties = [];
    for (var i = 0; i < state.board.length; i++) {
      if (state.board[i] === 0) empties.push(i);
    }
    if (!empties.length) return -1;
    var rng = state.rng || Math.random;
    var at = empties[Math.floor(rng() * empties.length)];
    state.board[at] = rng() < 0.9 ? 2 : 4;
    return at;
  }

  function render(newIndex, merged) {
    var flags = merged || [];
    for (var i = 0; i < cells.length; i++) {
      var v = state.board[i];
      var cell = cells[i];
      var next = String(v);
      var text = v ? next : '';
      var label = v ? next : '빈 칸';
      if (cell.getAttribute('data-v') !== next) cell.setAttribute('data-v', next);
      if (cell.textContent !== text) cell.textContent = text;
      if (cell.getAttribute('aria-label') !== label) cell.setAttribute('aria-label', label);
    }
    updateStats();

    /* 애니메이션 클래스는 한 번만 리플로우를 강제해 붙인다.
       (칸마다 offsetWidth 를 읽으면 한 수에 32번 재배치가 일어나 모바일에서 끊긴다) */
    for (var j = 0; j < cells.length; j++) cells[j].classList.remove('is-new', 'is-merged');
    void boardEl.offsetWidth;
    if (newIndex >= 0 && cells[newIndex]) cells[newIndex].classList.add('is-new');
    for (var k = 0; k < flags.length; k++) {
      if (cells[flags[k]]) cells[flags[k]].classList.add('is-merged');
    }
  }

  function updateStats() {
    var tile = maxTile();
    if (scoreEl) scoreEl.textContent = DA.fmtInt(state.score);
    if (maxEl) maxEl.textContent = String(tile || 0);
    if (movesEl) movesEl.textContent = String(state.moves);
    if (bestEl) {
      var b = Math.max(DA.best.get('2048'), state.score);
      bestEl.textContent = DA.fmtInt(b);
    }
    if (dailyEl) {
      var rec = DA.daily.get('2048');
      dailyEl.textContent = rec && rec.score ? DA.fmtInt(rec.score) + '점' : '—';
    }
    renderGoal(tile);
  }

  function isGameOver() {
    for (var i = 0; i < state.board.length; i++) {
      if (state.board[i] === 0) return false;
    }
    for (var r = 0; r < SIZE; r++) {
      for (var c = 0; c < SIZE; c++) {
        var v = state.board[r * SIZE + c];
        if (c < SIZE - 1 && state.board[r * SIZE + c + 1] === v) return false;
        if (r < SIZE - 1 && state.board[(r + 1) * SIZE + c] === v) return false;
      }
    }
    return true;
  }

  function saveDaily() {
    if (state.mode !== 'daily' || state.score <= 0) return;
    var prev = DA.daily.get('2048') || { score: 0, max: 0, moves: 0 };
    if (state.score >= (prev.score || 0)) {
      DA.daily.save('2048', {
        score: state.score,
        max: Math.max(prev.max || 0, maxTile()),
        moves: state.moves
      });
    }
    DA.stamp.mark('2048');
  }

  function endGame() {
    state.over = true;
    var tile = maxTile();
    var prevBest = DA.best.get('2048');
    var isRecord = state.score > prevBest;
    DA.best.set('2048', state.score);
    saveDaily();
    updateStats();
    document.dispatchEvent(new CustomEvent('da:played'));

    var lines = [
      '데일리 아케이드 · 숫자 퍼즐' + (state.mode === 'daily' ? ' ' + DA.kstDateKey() : ' (자유 모드)'),
      '점수 ' + DA.fmtInt(state.score) + ' · 최고 타일 ' + tile + ' · ' + state.moves + '수',
      DA.pageUrl()
    ];

    if (DA.arcade) {
      DA.arcade.finish({
        game: '2048',
        gameTitle: '숫자 퍼즐 · 2048',
        kicker: state.mode === 'daily' ? '오늘의 숫자 퍼즐' : '자유 모드 결과',
        title: isRecord ? '새 최고 기록!' : '게임 종료',
        score: DA.fmtInt(state.score),
        scoreLabel: 'SCORE',
        metrics: { score: state.score, tile: tile },
        stats: [['최고 타일', tile], ['이동', state.moves + '수'], ['최고 콤보', '×' + DA.arcade.combo.best], ['날짜', DA.kstShort()]],
        sub: '최고 타일 ' + tile + ' · ' + state.moves + '수 · ' + DA.kstShort() + ' 기준',
        shareText: lines.join('\n'),
        onRetry: function () { newGame(state.mode); },
        retryLabel: '한 판 더 하기'
      });
    } else {
      DA.showResult({
        kicker: state.mode === 'daily' ? '오늘의 숫자 퍼즐' : '자유 모드 결과',
        title: isRecord ? '새 최고 기록!' : '게임 종료',
        score: DA.fmtInt(state.score) + '점',
        sub: '최고 타일 ' + tile + ' · ' + state.moves + '수 · ' + DA.kstShort() + ' 기준',
        shareText: lines.join('\n'),
        onRetry: function () { newGame(state.mode); },
        retryLabel: '한 판 더 하기'
      });
    }
  }

  function move(dir) {
    if (state.over) return;
    var merged = [];
    var moved = false;
    var gained = 0;
    var next = state.board.slice();

    for (var line = 0; line < SIZE; line++) {
      var idx = lineIndices(dir, line);
      var vals = [];
      for (var j = 0; j < SIZE; j++) vals.push(next[idx[j]]);
      var res = slideLine(vals);
      for (var k = 0; k < SIZE; k++) {
        if (next[idx[k]] !== res.line[k]) moved = true;
        next[idx[k]] = res.line[k];
        if (res.flags[k] && res.line[k] !== 0) merged.push(idx[k]);
      }
      gained += res.gained;
    }

    if (!moved) {
      if (DA.arcade) { DA.arcade.shake(boardEl, 0.5); DA.arcade.sfx.bad(); DA.arcade.buzz(6); }
      return;
    }

    /* 되돌리기용 스냅샷 — 성공한 수 직전 상태만 최대 20개 보관한다.
       데일리 기록(최고 점수)은 무른다고 지우지 않는다. */
    undoStack.push({ board: state.board.slice(), score: state.score, moves: state.moves,
      reached2048: state.reached2048, lastTile: state.lastTile });
    if (undoStack.length > 20) undoStack.shift();
    paintUndo();

    state.board = next;
    state.score += gained;
    state.moves += 1;
    var newIndex = spawn();

    var tileNow = maxTile();
    render(newIndex, merged);
    if (DA.arcade) {
      if (gained > 0) {
        DA.arcade.sfx.merge(tileNow);
        DA.arcade.float('+' + DA.fmtInt(gained), {
          at: merged.length ? cells[merged[0]] : null,
          kind: gained >= 128 ? 'great' : ''
        });
        DA.arcade.combo.hit();
        if (merged.length >= 2) DA.arcade.confetti(8, ['#ffd166', '#4cc9f0']);
        if (merged.length >= 3) DA.arcade.badge('연쇄 병합 ×' + merged.length, { kind: 'hot' });
        DA.arcade.buzz(8);
      } else {
        DA.arcade.combo.miss();
      }
      /* 새 타일 값이 오를 때마다 한 번씩 축하한다. */
      if (tileNow !== state.lastTile) {
        state.lastTile = tileNow;
        if (tileNow >= 128) {
          DA.arcade.milestone('tile-' + tileNow, tileNow + ' 타일 달성!', {
            icon: '◆',
            level: Math.min(10, Math.round(Math.log(tileNow) / Math.log(2)) - 4),
            confetti: tileNow >= 512 ? 44 : 26
          });
        }
      }
      if (!state.reached2048 && tileNow >= 2048) {
        state.reached2048 = true;
        DA.toast('2048 달성! 계속해서 4096에 도전해 보세요.');
      }
    }
    saveDaily();

    if (isGameOver()) {
      var seq = gameSeq;
      setTimeout(function () { if (seq === gameSeq && isGameOver()) endGame(); }, 240);
    }
  }

  function paintUndo() { if (undoBtn) undoBtn.disabled = !undoStack.length; }

  function undo() {
    if (!undoStack.length) return;
    var prev = undoStack.pop();
    gameSeq += 1; /* 예약된 게임오버 판정을 취소한다 */
    state.board = prev.board.slice();
    state.score = prev.score;
    state.moves = prev.moves;
    state.reached2048 = prev.reached2048;
    state.lastTile = prev.lastTile;
    state.over = false;
    render(-1, null);
    paintUndo();
    if (DA.arcade) { DA.arcade.sfx.select(); DA.arcade.buzz(6); }
  }

  function newGame(mode) {
    gameSeq += 1;
    undoStack = [];
    paintUndo();
    state.mode = mode || state.mode;
    state.board = [];
    for (var i = 0; i < SIZE * SIZE; i++) state.board.push(0);
    state.score = 0;
    state.moves = 0;
    state.over = false;
    state.reached2048 = false;
    state.lastTile = 0;
    state.rng = state.mode === 'daily' ? DA.dailyRng('2048') : Math.random;

    spawn();
    var second = spawn();
    render(second, null);
    if (DA.arcade) { DA.arcade.combo.reset(); DA.arcade.sfx.select(); }

    DA.qsa('[data-mode-btn]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-mode-btn') === state.mode ? 'true' : 'false');
    });
  }

  /* 조작: 키보드 */
  var KEYS = {
    ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
    a: 'left', d: 'right', w: 'up', s: 'down',
    A: 'left', D: 'right', W: 'up', S: 'down'
  };

  DA.on(document, 'keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) {
      var m0 = document.getElementById('da-modal');
      if (m0 && m0.classList.contains('is-open')) return;
      e.preventDefault(); undo(); return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'u' || e.key === 'U') {
      var m1 = document.getElementById('da-modal');
      if (m1 && m1.classList.contains('is-open')) return;
      undo(); return;
    }
    var dir = KEYS[e.key];
    if (!dir) return;
    var modal = document.getElementById('da-modal');
    if (modal && modal.classList.contains('is-open')) return;
    e.preventDefault();
    move(dir);
  });

  /* 조작: 스와이프 */
  var startX = 0;
  var startY = 0;
  var tracking = false;

  DA.on(boardEl, 'touchstart', function (e) {
    if (!e.touches || !e.touches.length) return;
    tracking = true;
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
  }, { passive: true });

  DA.on(boardEl, 'touchmove', function (e) {
    if (tracking) e.preventDefault();
  }, { passive: false });

  DA.on(boardEl, 'touchend', function (e) {
    if (!tracking) return;
    tracking = false;
    var t = e.changedTouches && e.changedTouches[0];
    if (!t) return;
    var dx = t.clientX - startX;
    var dy = t.clientY - startY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
    if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'right' : 'left');
    else move(dy > 0 ? 'down' : 'up');
  }, { passive: true });

  /* 조작: 화면 버튼 */
  DA.qsa('[data-dir]').forEach(function (btn) {
    DA.on(btn, 'click', function () { move(btn.getAttribute('data-dir')); });
  });

  /* 모드 / 새 게임 */
  DA.qsa('[data-mode-btn]').forEach(function (btn) {
    DA.on(btn, 'click', function () {
      var mode = btn.getAttribute('data-mode-btn');
      if (mode === state.mode) return;
      newGame(mode);
      DA.toast(mode === 'daily' ? '오늘의 챌린지를 시작합니다.' : '자유 모드를 시작합니다.');
    });
  });

  DA.on(DA.qs('[data-restart]'), 'click', function () {
    newGame(state.mode);
  });

  DA.on(undoBtn, 'click', undo);

  newGame('daily');
})();
