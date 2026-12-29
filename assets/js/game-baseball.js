/* ==========================================================================
   데일리 숫자 야구 — 서로 다른 숫자 4개를 10번 안에 맞히는 게임
   매일 자정(KST) 새 정답이 열립니다. 자유 모드는 매판 새 정답.
   ========================================================================== */
(function () {
  'use strict';

  var DA = window.DA;
  var displayEl = DA.qs('[data-display]');
  if (!displayEl) return;

  var MAX_TRIES = 10;
  var mode = 'daily';
  var secret = [0, 0, 0, 0];
  var guess = [];
  var history = [];
  var finished = false;
  var slots = [];
  var candidates = null;
  var candCount = null;   /* 후보 수 캐시 — 숫자를 누를 때마다 5,040조합을 다시 세지 않는다 */

  var triesEl = DA.qs('[data-tries]');
  var leftEl = DA.qs('[data-left]');
  var candEl = DA.qs('[data-candidates]');
  var bestEl = DA.qs('[data-best]');
  var historyEl = DA.qs('[data-history]');
  var submitBtn = DA.qs('[data-submit]');
  var dailyEl = DA.qs('[data-daily-record]');
  var dotsEl = DA.qs('[data-bb-dots]');
  var hintBtn = DA.qs('[data-hint]');
  var hintText = DA.qs('[data-hint-text]');
  var hintCount = 0;

  for (var i = 0; i < 4; i++) {
    var s = document.createElement('div');
    s.className = 'bb-slot';
    s.setAttribute('data-slot', String(i));
    displayEl.appendChild(s);
    slots.push(s);
  }

  /* 남은 기회를 점으로 — 10칸이 줄어드는 걸 눈으로 본다. */
  var dots = [];
  if (dotsEl) {
    for (var d = 0; d < MAX_TRIES; d++) {
      var dot = document.createElement('span');
      dot.className = 'bb-dots__dot';
      dotsEl.appendChild(dot);
      dots.push(dot);
    }
  }

  function paintDots() {
    for (var i = 0; i < dots.length; i++) {
      var h = history[i];
      var shape = '';
      if (h) shape = h.s === 4 ? ' is-win' : h.s > 0 ? ' is-hit' : ' is-out';
      dots[i].className = 'bb-dots__dot' + (h ? ' is-done ' + shape : '') + (!h && i === history.length ? ' is-next' : '');
    }
  }

  function allCandidates() {
    if (candidates) return candidates;
    var out = [];
    for (var a = 0; a < 10; a++) {
      for (var b = 0; b < 10; b++) {
        if (b === a) continue;
        for (var c = 0; c < 10; c++) {
          if (c === a || c === b) continue;
          for (var d = 0; d < 10; d++) {
            if (d === a || d === b || d === c) continue;
            out.push([a, b, c, d]);
          }
        }
      }
    }
    candidates = out;
    return out;
  }

  function judge(answer, input) {
    var strikes = 0;
    var balls = 0;
    for (var i = 0; i < 4; i++) {
      if (input[i] === answer[i]) strikes += 1;
      else if (answer.indexOf(input[i]) !== -1) balls += 1;
    }
    return { s: strikes, b: balls };
  }

  function aliveCandidates() {
    var pool = allCandidates();
    var out = [];
    for (var i = 0; i < pool.length; i++) {
      var ok = true;
      for (var h = 0; h < history.length; h++) {
        var j = judge(pool[i], history[h].digits);
        if (j.s !== history[h].s || j.b !== history[h].b) { ok = false; break; }
      }
      if (ok) out.push(pool[i]);
    }
    return out;
  }

  function countCandidates() { return aliveCandidates().length; }

  /* 힌트 — 정답을 보지 않고, 남은 후보 집합의 숫자 빈도만 계산해 알려 준다. */
  function showHint() {
    if (!hintText) return;
    if (finished) { hintText.textContent = '판이 끝났어요. 새로 시작하면 힌트를 다시 쓸 수 있습니다.'; return; }
    var pool = aliveCandidates();
    if (!pool.length) { hintText.textContent = '남은 후보가 없어요. 기록을 다시 확인해 보세요.'; return; }
    var digitFreq = [0,0,0,0,0,0,0,0,0,0];
    var posFreq = [];
    for (var p = 0; p < 4; p++) posFreq.push([0,0,0,0,0,0,0,0,0,0]);
    pool.forEach(function (cand) {
      cand.forEach(function (d, pos) { digitFreq[d] += 1; posFreq[pos][d] += 1; });
    });
    var bestDigit = 0;
    for (var d = 1; d < 10; d++) if (digitFreq[d] > digitFreq[bestDigit]) bestDigit = d;
    var bestPos = 0, bestPosDigit = 0;
    for (var p2 = 0; p2 < 4; p2++) {
      for (var d2 = 0; d2 < 10; d2++) {
        if (posFreq[p2][d2] > posFreq[bestPos][bestPosDigit]) { bestPos = p2; bestPosDigit = d2; }
      }
    }
    hintCount += 1;
    hintText.innerHTML = '후보 <b>' + DA.fmtInt(pool.length) + '개</b> · 숫자 <b>' + bestDigit +
      '</b>가 후보의 <b>' + Math.round((digitFreq[bestDigit] / pool.length) * 100) +
      '%</b>에 들어 있어요. ' + (bestPos + 1) + '번째 자리에는 <b>' + bestPosDigit +
      '</b>가 가장 자주 옵니다(' + Math.round((posFreq[bestPos][bestPosDigit] / pool.length) * 100) +
      '%). <span>힌트 ' + hintCount + '회 사용</span>';
    if (DA.arcade) DA.arcade.sfx.select();
  }

  function renderSlots() {
    for (var i = 0; i < slots.length; i++) {
      var v = guess[i];
      slots[i].textContent = v === undefined ? '' : String(v);
      slots[i].classList.toggle('is-filled', v !== undefined);
      slots[i].classList.toggle('is-active', v === undefined && guess.length === i && !finished);
    }
  }

  function updateStats() {
    if (triesEl) triesEl.textContent = String(history.length);
    if (leftEl) leftEl.textContent = String(Math.max(0, MAX_TRIES - history.length));
    if (candEl) candEl.textContent = DA.fmtInt(candCount == null ? countCandidates() : candCount);
    if (bestEl) {
      var b = DA.store.get('best.baseball', null);
      bestEl.textContent = b ? b + '회' : '—';
    }
    if (dailyEl) {
      var rec = DA.daily.get('baseball');
      if (!rec) dailyEl.textContent = '—';
      else dailyEl.textContent = rec.solved ? rec.tries + '회 정답' : '미해결';
    }
    if (submitBtn) submitBtn.disabled = guess.length !== 4 || finished;
  }

  function renderHistory() {
    if (!historyEl) return;
    historyEl.innerHTML = '';
    for (var i = 0; i < history.length; i++) {
      var h = history[i];
      var li = document.createElement('li');
      if (h.s === 4) li.className = 'is-win';

      var no = document.createElement('span');
      no.className = 'no';
      no.textContent = String(i + 1);

      var digits = document.createElement('span');
      digits.className = 'digits';
      for (var d = 0; d < 4; d++) {
        var cell = document.createElement('span');
        cell.textContent = String(h.digits[d]);
        digits.appendChild(cell);
      }

      var result = document.createElement('span');
      result.className = 'result';
      if (h.s === 4) {
        var win = document.createElement('span');
        win.className = 's';
        win.textContent = '홈런';
        result.appendChild(win);
      } else if (h.s === 0 && h.b === 0) {
        var out = document.createElement('span');
        out.className = 'o';
        out.textContent = 'OUT';
        result.appendChild(out);
      } else {
        if (h.s) {
          var st = document.createElement('span');
          st.className = 's';
          st.textContent = h.s + 'S';
          result.appendChild(st);
        }
        if (h.b) {
          var bl = document.createElement('span');
          bl.className = 'b';
          bl.textContent = h.b + 'B';
          result.appendChild(bl);
        }
      }

      li.appendChild(no);
      li.appendChild(digits);
      li.appendChild(result);
      historyEl.appendChild(li);
    }
  }

  function newGame(nextMode) {
    mode = nextMode || mode;
    finished = false;
    hintCount = 0;
    if (hintText) hintText.textContent = '힌트는 남은 후보를 세어 자주 나오는 숫자를 알려 줍니다. 정답을 직접 알려 주지는 않아요.';
    history = [];
    guess = [];
    if (mode === 'daily') {
      var rng = DA.dailyRng('baseball');
      secret = DA.shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], rng).slice(0, 4);
    } else {
      secret = [];
      var pool = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
      for (var i = 0; i < 4; i++) {
        var at = Math.floor(Math.random() * pool.length);
        secret.push(pool.splice(at, 1)[0]);
      }
    }
    candCount = allCandidates().length;
    renderSlots();
    renderHistory();
    paintDots();
    updateStats();
    if (DA.arcade) { DA.arcade.combo.reset(); DA.arcade.sfx.select(); }
    DA.qsa('[data-mode-btn]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-mode-btn') === mode ? 'true' : 'false');
    });
  }

  function finish(won) {
    finished = true;
    updateStats();
    renderSlots();

    var tries = history.length;
    var prevBest = DA.store.get('best.baseball', null);
    var isRecord = won && (prevBest === null || tries < prevBest);
    if (isRecord) DA.store.set('best.baseball', tries);

    if (mode === 'daily') {
      var prev = DA.daily.get('baseball');
      var better = !prev || (won && (!prev.solved || tries < (prev.tries || 99)));
      if (better) DA.daily.save('baseball', { solved: won, tries: won ? tries : 0 });
      DA.stamp.mark('baseball');
    }
    document.dispatchEvent(new CustomEvent('da:played'));

    var emoji = history.map(function (h) {
      if (h.s === 4) return '🎉🎉🎉🎉';
      var row = '';
      var k;
      for (k = 0; k < h.s; k++) row += '🟩';
      for (k = 0; k < h.b; k++) row += '🟨';
      for (k = 0; k < 4 - h.s - h.b; k++) row += '⬜';
      return row;
    });

    var lines = ['데일리 아케이드 · 숫자야구' + (mode === 'daily' ? ' ' + DA.kstDateKey() : ' (자유 모드)')];
    lines.push(won ? tries + '회 만에 정답! (최대 ' + MAX_TRIES + '회)' : MAX_TRIES + '회 실패 · 정답 ' + secret.join(''));
    lines = lines.concat(emoji);
    lines.push(DA.pageUrl());

    if (won && DA.arcade) { DA.arcade.confetti(48); DA.arcade.sfx.coin(); }
    if (DA.arcade) {
      DA.arcade.finish({
        game: 'baseball',
        gameTitle: '데일리 숫자야구',
        kicker: mode === 'daily' ? '오늘의 숫자야구' : '자유 모드 결과',
        title: won ? (isRecord ? '최고 기록!' : '정답!') : '아쉬워요',
        score: won ? tries + '회' : 'X',
        scoreLabel: won ? 'TRIES' : '정답 ' + secret.join(''),
        metrics: { won: won, tries: tries },
        stats: [['시도', tries + ' / ' + MAX_TRIES], ['결과', won ? '정답' : '실패'], ['최고 콤보', '×' + DA.arcade.combo.best], ['정답', won ? secret.join('') : secret.join('')]],
        sub: won ? MAX_TRIES + '회 중 ' + tries + '회 만에 맞혔어요.' : '정답은 ' + secret.join(', ') + ' 이었어요. 내일 새 문제가 열립니다.',
        shareText: lines.join('\n'),
        onRetry: function () { newGame(mode); },
        retryLabel: mode === 'daily' ? '오늘 다시 도전' : '새 판 시작'
      });
    } else {
      DA.showResult({
        kicker: mode === 'daily' ? '오늘의 숫자야구' : '자유 모드 결과',
        title: won ? (isRecord ? '최고 기록!' : '정답!') : '아쉬워요',
        score: won ? tries + '회' : '정답 ' + secret.join(' '),
        sub: won ? MAX_TRIES + '회 중 ' + tries + '회 만에 맞혔어요.' : '정답은 ' + secret.join(', ') + ' 이었어요. 내일 새 문제가 열립니다.',
        shareText: lines.join('\n'),
        onRetry: function () { newGame(mode); },
        retryLabel: mode === 'daily' ? '오늘 다시 도전' : '새 판 시작'
      });
    }
  }

  function submit() {
    if (finished) return;
    if (history.length >= MAX_TRIES) return;
    if (guess.length !== 4) {
      DA.toast('숫자 4개를 모두 입력해 주세요.');
      return;
    }
    var seen = {};
    for (var i = 0; i < guess.length; i++) {
      if (seen[guess[i]]) {
        DA.toast('같은 숫자는 한 번만 쓸 수 있어요.');
        return;
      }
      seen[guess[i]] = true;
    }
    var res = judge(secret, guess);
    history.push({ digits: guess.slice(), s: res.s, b: res.b });
    guess = [];
    var before = candCount == null ? countCandidates() : candCount;
    candCount = countCandidates();
    renderSlots();
    renderHistory();
    paintDots();
    updateStats();
    if (DA.arcade) {
      if (res.s > 0) {
        DA.arcade.sfx.good(res.s);
        DA.arcade.combo.hit();
        DA.arcade.float(res.s + 'S ' + res.b + 'B', { kind: res.s >= 2 ? 'great' : 'plain' });
        DA.arcade.buzz(8);
        if (res.s >= 2) DA.arcade.flash('gold');
      } else {
        DA.arcade.sfx.bad();
        DA.arcade.combo.miss();
        DA.arcade.buzz(20);
      }
      /* 판정 배지 — 남은 후보가 얼마나 줄었는지가 이 게임의 가장 큰 힌트다. */
      if (res.s === 4) {
        /* 정답은 finish()가 축하한다 */
      } else if (res.s === 0 && res.b === 0) {
        DA.arcade.badge('OUT — 이 네 숫자는 없어요', { kind: 'cold', icon: '✕' });
      } else if (res.s >= 3) {
        DA.arcade.badge(res.s + 'S! 한 끗 차이', { kind: 'hot', icon: '🔥' });
      } else if (candCount <= 40 && candCount < before) {
        DA.arcade.badge('후보 ' + DA.fmtInt(candCount) + '개로 좁혔어요', { kind: 'good', icon: '◎' });
      } else if (candCount < before && before - candCount >= 500) {
        DA.arcade.badge('후보 ' + DA.fmtInt(candCount) + '개', { kind: '', icon: '◎' });
      }
    }

    if (res.s === 4) {
      setTimeout(function () { finish(true); }, 320);
      return;
    }
    if (history.length >= MAX_TRIES) {
      setTimeout(function () { finish(false); }, 320);
    }
  }

  function pushDigit(d) {
    if (finished) return;
    if (guess.length >= 4) {
      DA.toast('4자리까지 입력했어요. 확인을 누르거나 지우기를 눌러 주세요.');
      return;
    }
    if (guess.indexOf(d) !== -1) {
      DA.toast('이미 쓴 숫자예요.');
      return;
    }
    guess.push(d);
    renderSlots();
    updateStats();
  }

  function backspace() {
    if (finished) return;
    guess.pop();
    renderSlots();
    updateStats();
  }

  DA.qsa('[data-key]').forEach(function (btn) {
    DA.on(btn, 'click', function () {
      pushDigit(Number(btn.getAttribute('data-key')));
    });
  });

  DA.on(hintBtn, 'click', showHint);
  DA.on(DA.qs('[data-back]'), 'click', backspace);
  DA.on(submitBtn, 'click', submit);

  DA.on(document, 'keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var modal = document.getElementById('da-modal');
    if (modal && modal.classList.contains('is-open')) return;
    if (/^[0-9]$/.test(e.key)) {
      pushDigit(Number(e.key));
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      backspace();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      submit();
    }
  });

  DA.on(DA.qs('[data-restart]'), 'click', function () {
    newGame(mode);
  });

  DA.qsa('[data-mode-btn]').forEach(function (btn) {
    DA.on(btn, 'click', function () {
      var next = btn.getAttribute('data-mode-btn');
      if (next === mode) return;
      newGame(next);
      DA.toast(next === 'daily' ? '오늘의 문제를 불러왔습니다.' : '자유 모드를 시작합니다.');
    });
  });

  newGame('daily');
})();
