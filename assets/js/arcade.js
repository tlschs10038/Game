/* ==========================================================================
   데일리 아케이드 — 오락실 연출 레이어 (arcade.js)
   · Web Audio 로 합성한 효과음(파일 0개) — 콤보·병합·정답·레벨업·랭크 팡파르
   · 콤보 카운터, 점수 플로팅, 화면 섬광/셰이크, 색종이
   · 최종 랭크 S/A/B/C 판정과 공유 카드(Canvas) — 결과 모달에 얹는다
   외부 라이브러리 없음. ES2017 문법까지만 사용.
   ========================================================================== */
(function (global) {
  'use strict';

  var DA = global.DA;
  if (!DA) return;

  /* --------------------------- 접근성 설정 --------------------------- */
  var reduced = false;
  try {
    var motionQuery = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)');
    reduced = !!(motionQuery && motionQuery.matches);
    if (motionQuery && motionQuery.addEventListener) {
      motionQuery.addEventListener('change', function (e) { reduced = !!e.matches; });
    }
  } catch (e) { /* noop */ }

  /* ------------------------------ 효과음 ------------------------------ */
  var AC = null;
  var MASTER = null;
  var enabled = true;
  try {
    if (global.localStorage.getItem('da.sound') === 'off') enabled = false;
  } catch (e) { /* 저장소 차단 */ }

  function ctx() {
    if (!AC) {
      var Ctor = global.AudioContext || global.webkitAudioContext;
      if (!Ctor) return null;
      try {
        AC = new Ctor();
        MASTER = AC.createGain();
        MASTER.gain.value = 0.5;
        MASTER.connect(AC.destination);
      } catch (e) { AC = null; return null; }
    }
    if (AC.state === 'suspended') { try { AC.resume(); } catch (e) { /* noop */ } }
    return AC;
  }

  function tone(freq, dur, opts) {
    opts = opts || {};
    if (!enabled) return;
    var ac = ctx();
    if (!ac || !MASTER) return;
    var t0 = ac.currentTime + (opts.delay || 0);
    var g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, opts.gain || 0.05), t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    var osc = ac.createOscillator();
    osc.type = opts.type || 'square';
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(Math.max(30, opts.to), t0 + dur);
    osc.connect(g).connect(MASTER);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  function noise(dur, freq, gain) {
    if (!enabled) return;
    var ac = ctx();
    if (!ac || !MASTER) return;
    var len = Math.max(1, Math.floor(ac.sampleRate * dur));
    var buf = ac.createBuffer(1, len, ac.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    var src = ac.createBufferSource();
    src.buffer = buf;
    var f = ac.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq || 1200;
    f.Q.value = 0.8;
    var g = ac.createGain();
    g.gain.setValueAtTime(gain || 0.05, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    src.connect(f).connect(g).connect(MASTER);
    src.start();
  }

  var sfx = {
    get enabled() { return enabled; },
    set: function (on) {
      enabled = !!on;
      try { global.localStorage.setItem('da.sound', enabled ? 'on' : 'off'); } catch (e) { /* noop */ }
      updateSoundButton();
      if (enabled) sfx.tap();
    },
    toggle: function () { sfx.set(!enabled); },
    unlock: function () { ctx(); },
    tap: function () { tone(880, 0.045, { type: 'square', gain: 0.03 }); },
    select: function () { tone(520, 0.06, { type: 'triangle', gain: 0.04 }); tone(780, 0.05, { type: 'square', gain: 0.018, delay: 0.04 }); },
    merge: function (level) {
      var base = 330 * Math.pow(1.09, Math.min(14, level || 0));
      tone(base, 0.09, { type: 'triangle', gain: 0.05, to: base * 1.5 });
      tone(base * 2, 0.06, { type: 'square', gain: 0.02, delay: 0.03 });
    },
    good: function (n) {
      var scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
      var f = scale[Math.min(scale.length - 1, (n || 1) - 1)];
      tone(f, 0.12, { type: 'triangle', gain: 0.05 });
    },
    bad: function () {
      tone(160, 0.28, { type: 'sawtooth', gain: 0.06, to: 90 });
      noise(0.18, 320, 0.03);
    },
    tick: function () { tone(1200, 0.02, { type: 'square', gain: 0.015 }); },
    coin: function () {
      tone(988, 0.07, { type: 'square', gain: 0.04 });
      tone(1319, 0.16, { type: 'square', gain: 0.035, delay: 0.06 });
    },
    level: function (n) {
      var base = 440 * Math.pow(1.122, Math.min(12, n || 0));
      [1, 1.26, 1.5].forEach(function (r, i) { tone(base * r, 0.14, { type: 'triangle', gain: 0.045, delay: i * 0.05 }); });
    },
    combo: function (n) {
      var f = 600 + Math.min(12, n) * 90;
      tone(f, 0.07, { type: 'square', gain: 0.03 });
      tone(f * 1.5, 0.05, { type: 'triangle', gain: 0.02, delay: 0.03 });
    },
    fanfare: function (rank) {
      var sets = {
        S: [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568],
        A: [523.25, 659.25, 783.99, 1046.5],
        B: [440, 554.37, 659.25],
        C: [392, 329.63]
      };
      (sets[rank] || sets.B).forEach(function (f, i) {
        tone(f, 0.32, { type: i === 0 ? 'triangle' : 'square', gain: 0.04, delay: i * 0.09 });
      });
      if (rank === 'S') noise(0.5, 3200, 0.025);
    }
  };

  /* ------------------------------ 콤보 ------------------------------ */
  var combo = {
    count: 0,
    best: 0,
    hit: function (opts) {
      opts = opts || {};
      combo.count += 1;
      if (combo.count > combo.best) combo.best = combo.count;
      if (combo.count >= 2) {
        showCombo(combo.count);
        sfx.combo(combo.count);
      }
      return combo.count;
    },
    miss: function () {
      if (combo.count >= 3) showCombo(0);
      combo.count = 0;
    },
    reset: function () {
      combo.count = 0;
      combo.best = 0;
      var el = document.getElementById('da-combo');
      if (el) el.classList.remove('is-on');
    }
  };

  /* --------------------------- 판정 배지 --------------------------- */
  /* 콤보와 달리 "무엇을 해냈는지"를 짧게 알려 주는 한 줄 배지.
     예) 512 타일 달성, 3연속 번개, 후보 12개, 오늘의 스탬프 완성 */
  var milestonesSeen = {};

  function badge(text, opts) {
    opts = opts || {};
    var el = ensureEl('da-badge');
    if (!el) return;
    el.className = 'da-badge' + (opts.kind ? ' is-' + opts.kind : '');
    el.innerHTML = (opts.icon ? '<i aria-hidden="true">' + opts.icon + '</i>' : '') + '<span>' + text + '</span>';
    el.setAttribute('role', 'status');
    clearTimeout(el._t);
    el.classList.add('is-on');
    el._t = setTimeout(function () { el.classList.remove('is-on'); }, opts.ms || 1700);
  }

  /* 한 판(페이지)에 한 번만 축하한다 — 같은 업적이 반복되어 시끄러워지지 않도록. */
  function milestone(key, text, opts) {
    opts = opts || {};
    if (milestonesSeen[key]) return false;
    milestonesSeen[key] = true;
    badge(text, { kind: opts.kind || 'gold', icon: opts.icon, ms: opts.ms });
    flash('gold');
    sfx.level(opts.level || 4);
    buzz([14, 38, 14]);
    if (!reduced) confetti(opts.confetti || 30);
    return true;
  }

  /* 짧은 진동 — 손가락으로 하는 게임에서 타격감을 준다(지원 기기에서만). */
  function buzz(pattern) {
    if (!enabled) return;
    try {
      if (global.navigator && typeof navigator.vibrate === 'function') navigator.vibrate(pattern || 8);
    } catch (e) { /* noop */ }
  }

  function showCombo(n) {
    var el = ensureEl('da-combo');
    if (!el) return;
    if (!n) {
      el.classList.remove('is-on');
      return;
    }
    el.innerHTML = '<b>COMBO</b><span>×' + n + '</span>';
    el.classList.remove('is-on', 'is-hot');
    void el.offsetWidth;
    el.classList.add('is-on');
    if (n >= 5) el.classList.add('is-hot');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('is-on'); }, 900);
  }

  /* --------------------------- 플로팅·연출 --------------------------- */
  function ensureEl(id) {
    var el = document.getElementById(id);
    if (el) return el;
    el = document.createElement('div');
    el.id = id;
    document.body.appendChild(el);
    return el;
  }

  function floatText(text, opts) {
    opts = opts || {};
    var layer = ensureEl('da-floats');
    var span = document.createElement('span');
    span.className = 'da-float' + (opts.kind ? ' is-' + opts.kind : '');
    span.textContent = text;
    if (opts.at && opts.at.getBoundingClientRect) {
      // 점수가 난 칸 위에서 뜨도록 — 레이어가 fixed 이므로 화면 좌표를 그대로 쓴다.
      var r = opts.at.getBoundingClientRect();
      span.style.left = (r.left + r.width / 2) + 'px';
      span.style.top = (r.top + r.height / 2) + 'px';
    } else {
      span.style.left = (opts.x != null ? opts.x : 50 + (Math.random() * 20 - 10)) + '%';
      span.style.top = (opts.y != null ? opts.y : 42 + Math.random() * 12) + '%';
    }
    layer.appendChild(span);
    setTimeout(function () { span.remove(); }, 1100);
  }

  function shake(el, power) {
    el = el || document.body;
    el.classList.remove('da-shake');
    void el.offsetWidth;
    el.style.setProperty('--da-shake', String(power || 1));
    el.classList.add('da-shake');
    setTimeout(function () { el.classList.remove('da-shake'); }, 420);
  }

  function flash(color) {
    var el = ensureEl('da-flash');
    el.className = 'da-flash is-on is-' + (color || 'gold');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.className = 'da-flash'; }, 260);
  }

  function confetti(n, palette) {
    if (reduced) return; /* 움직임 최소화 설정에서는 색종이를 만들지 않는다 */
    var box = ensureEl('da-confetti');
    var colors = palette || ['#ffd166', '#06d6a0', '#ef476f', '#118ab2', '#f8f9fa'];
    var count = n || 36;
    for (var i = 0; i < count; i++) {
      var p = document.createElement('i');
      p.style.left = Math.random() * 100 + '%';
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = (Math.random() * 0.5).toFixed(2) + 's';
      p.style.animationDuration = (1.6 + Math.random() * 1.6).toFixed(2) + 's';
      p.style.transform = 'rotate(' + Math.round(Math.random() * 360) + 'deg)';
      box.appendChild(p);
    }
    setTimeout(function () { box.innerHTML = ''; }, 3600);
  }

  /* ------------------------------ 랭크 ------------------------------ */
  var RANKS = {
    '2048': function (m) {
      var score = m.score || 0;
      var tile = m.tile || 0;
      if (score >= 6000 || tile >= 2048) return 'S';
      if (score >= 3000 || tile >= 1024) return 'A';
      if (score >= 1200 || tile >= 512) return 'B';
      return 'C';
    },
    reaction: function (m) {
      var avg = m.avg || 9999;
      if (avg <= 200) return 'S';
      if (avg <= 250) return 'A';
      if (avg <= 320) return 'B';
      return 'C';
    },
    memory: function (m) {
      var lv = m.level || 0;
      if (lv >= 10) return 'S';
      if (lv >= 7) return 'A';
      if (lv >= 4) return 'B';
      return 'C';
    },
    baseball: function (m) {
      if (!m.won) return 'C';
      var tries = m.tries || 10;
      if (tries <= 5) return 'S';
      if (tries <= 7) return 'A';
      if (tries <= 9) return 'B';
      return 'C';
    }
  };

  var RANK_META = {
    S: { letter: 'S', label: 'S 랭크', title: '오락실 전설', pct: '상위 3%', color: '#ffd166', hint: '오늘의 최고 기록입니다. 공유 카드를 자랑해 보세요.' },
    A: { letter: 'A', label: 'A 랭크', title: '한 수 위', pct: '상위 15%', color: '#06d6a0', hint: '거의 다 왔습니다. 한 판 더면 S입니다.' },
    B: { letter: 'B', label: 'B 랭크', title: '안정권', pct: '상위 45%', color: '#4cc9f0', hint: '손이 풀리면 다음 판이 더 좋아집니다.' },
    C: { letter: 'C', label: 'C 랭크', title: '첫 동전', pct: '하위 40%', color: '#adb5bd', hint: '한 판 더. 오늘 기록은 다시 쓸 수 있습니다.' }
  };

  function rank(game, metrics) {
    var fn = RANKS[game] || function () { return 'C'; };
    var letter = fn(metrics || {});
    var meta = RANK_META[letter] || RANK_META.C;
    return { letter: letter, label: meta.label, title: meta.title, pct: meta.pct, color: meta.color, hint: meta.hint };
  }

  /* --------------------------- 공유 카드 --------------------------- */
  var SANS = '"Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif';
  var MONO = 'ui-monospace, Menlo, Consolas, monospace';

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function drawCard(canvas, data) {
    if (!canvas) return;
    var W = 1080;
    var H = 1350;
    canvas.width = W;
    canvas.height = H;
    var c = canvas.getContext('2d');
    if (!c) return;
    var rankColor = data.rank ? data.rank.color : '#ffd166';

    var bg = c.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0a0d14');
    bg.addColorStop(0.55, '#101725');
    bg.addColorStop(1, '#07090e');
    c.fillStyle = bg;
    c.fillRect(0, 0, W, H);

    // 네온 글로우
    var glow = c.createRadialGradient(W * 0.5, H * 0.28, 20, W * 0.5, H * 0.28, W * 0.75);
    glow.addColorStop(0, hexA(rankColor, 0.28));
    glow.addColorStop(0.5, hexA(rankColor, 0.06));
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = glow;
    c.fillRect(0, 0, W, H);

    // 스캔라인
    c.save();
    c.globalAlpha = 0.05;
    c.fillStyle = '#ffffff';
    for (var y = 0; y < H; y += 4) c.fillRect(0, y, W, 1);
    c.restore();

    // 테두리
    c.strokeStyle = hexA(rankColor, 0.65);
    c.lineWidth = 2;
    roundRect(c, 36, 36, W - 72, H - 72, 22);
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.08)';
    c.lineWidth = 1;
    roundRect(c, 52, 52, W - 104, H - 104, 18);
    c.stroke();

    c.textBaseline = 'alphabetic';
    c.textAlign = 'left';
    c.fillStyle = '#e9edf5';
    c.font = '700 34px ' + SANS;
    c.fillText('데일리 아케이드', 84, 124);
    c.fillStyle = 'rgba(233,237,245,.45)';
    c.font = '400 19px ' + MONO;
    c.textAlign = 'right';
    c.fillText(DA.kstDateKey(), W - 84, 120);
    c.textAlign = 'left';

    c.fillStyle = 'rgba(255,255,255,.12)';
    c.fillRect(84, 146, W - 168, 1);

    // 게임 이름
    c.fillStyle = 'rgba(233,237,245,.62)';
    c.font = '600 22px ' + SANS;
    c.fillText(data.gameTitle || '', 84, 196);

    // 랭크 스탬프
    var R = 96;
    var cx = W - 84 - R;
    var cy = 300;
    c.save();
    c.translate(cx, cy);
    c.strokeStyle = rankColor;
    c.fillStyle = hexA(rankColor, 0.12);
    c.lineWidth = 5;
    c.beginPath();
    c.arc(0, 0, R, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.strokeStyle = hexA(rankColor, 0.45);
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, 0, R - 10, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = rankColor;
    c.font = '800 108px ' + SANS;
    c.textAlign = 'center';
    c.fillText(data.rank ? data.rank.letter : 'C', 0, 40);
    c.font = '700 17px ' + MONO;
    c.fillText('RANK', 0, 82);
    c.restore();
    c.textAlign = 'left';

    // 점수
    var scoreText = String(data.score == null ? '' : data.score);
    c.fillStyle = '#ffffff';
    c.font = '800 ' + (scoreText.length > 7 ? 74 : 96) + 'px ' + SANS;
    c.fillText(scoreText, 84, 330);
    if (data.scoreLabel) {
      c.fillStyle = 'rgba(233,237,245,.5)';
      c.font = '500 20px ' + SANS;
      c.fillText(data.scoreLabel, 86, 366);
    }

    // 서브 문구
    if (data.sub) {
      c.fillStyle = 'rgba(233,237,245,.78)';
      c.font = '400 26px ' + SANS;
      wrapText(c, data.sub, W - 220, 84, 420, 36, 2);
    }

    // 스탯 박스
    var stats = data.stats || [];
    var boxTop = 500;
    var boxH = 96;
    for (var i = 0; i < stats.length && i < 4; i++) {
      var row = Math.floor(i / 2);
      var col = i % 2;
      var bx = 84 + col * ((W - 168) / 2 + 12);
      var by = boxTop + row * (boxH + 14);
      c.fillStyle = 'rgba(255,255,255,.045)';
      roundRect(c, bx, by, (W - 168) / 2 - 12, boxH, 12);
      c.fill();
      c.strokeStyle = 'rgba(255,255,255,.08)';
      c.lineWidth = 1;
      c.stroke();
      c.fillStyle = 'rgba(233,237,245,.5)';
      c.font = '600 18px ' + SANS;
      c.fillText(stats[i][0], bx + 22, by + 36);
      c.fillStyle = '#f4f7fb';
      c.font = '700 34px ' + MONO;
      c.fillText(String(stats[i][1]), bx + 22, by + 74);
    }

    // 콤보·연속
    c.fillStyle = hexA(rankColor, 0.16);
    roundRect(c, 84, 726, W - 168, 74, 12);
    c.fill();
    c.strokeStyle = hexA(rankColor, 0.5);
    c.stroke();
    c.fillStyle = rankColor;
    c.font = '700 24px ' + SANS;
    c.fillText('최고 콤보 ×' + (data.combo || 0), 106, 772);
    if (data.streak) {
      c.fillStyle = 'rgba(233,237,245,.7)';
      c.font = '500 22px ' + SANS;
      c.textAlign = 'right';
      c.fillText('🔥 ' + data.streak + '일 연속', W - 106, 772);
      c.textAlign = 'left';
    }

    // 랭크 설명
    c.fillStyle = 'rgba(233,237,245,.85)';
    c.font = '600 30px ' + SANS;
    c.fillText(data.rank ? data.rank.title + ' · ' + data.rank.pct : '', 84, 862);
    c.fillStyle = 'rgba(233,237,245,.5)';
    c.font = '400 21px ' + SANS;
    wrapText(c, data.rank ? data.rank.hint : '', W - 168, 84, 900, 30, 2);

    // 오락실 도트 장식
    c.save();
    for (var d = 0; d < 26; d++) {
      var dx = 84 + (d % 13) * 70;
      var dy = 956 + Math.floor(d / 13) * 22;
      c.fillStyle = d % 3 === 0 ? hexA(rankColor, 0.8) : 'rgba(255,255,255,.12)';
      c.fillRect(dx, dy, 10, 10);
    }
    c.restore();

    // 다음 판 CTA
    c.fillStyle = '#e9edf5';
    c.font = '700 30px ' + SANS;
    c.fillText('너는 몇 랭크인가', 84, 1102);
    c.fillStyle = 'rgba(233,237,245,.55)';
    c.font = '500 18px ' + MONO;
    c.fillText('tlschs10038.github.io/Game', 84, 1136);
    c.fillStyle = hexA(rankColor, 0.8);
    c.font = '600 18px ' + SANS;
    c.fillText('살아본 적 없는 오늘 — 아케이드 1판이면 시작 운 +5', 84, 1176);

    // 하단 띠
    c.fillStyle = hexA(rankColor, 0.22);
    c.fillRect(36, 1220, W - 72, 94);
    c.fillStyle = '#0a0d14';
    c.font = '700 20px ' + MONO;
    c.textAlign = 'center';
    c.fillText('DAILY ARCADE', W / 2, 1276);
    c.textAlign = 'left';
  }

  function wrapText(c, text, maxW, x, y, lineH, maxLines) {
    var words = String(text || '').split(/\s+/);
    var line = '';
    var lines = 0;
    for (var i = 0; i < words.length; i++) {
      var probe = line ? line + ' ' + words[i] : words[i];
      if (c.measureText(probe).width > maxW && line) {
        c.fillText(line, x, y);
        y += lineH;
        lines += 1;
        line = words[i];
        if (lines >= (maxLines || 2)) return;
      } else {
        line = probe;
      }
    }
    if (line) c.fillText(line, x, y);
  }

  function hexA(hex, a) {
    var h = String(hex || '#ffd166').replace('#', '');
    var n = parseInt(h.length === 3 ? h.split('').map(function (ch) { return ch + ch; }).join('') : h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  /* --------------------------- 결과 마무리 --------------------------- */
  function finish(opts) {
    var metrics = opts.metrics || {};
    var r = opts.rank || rank(opts.game, metrics);
    var streak = DA.streak ? DA.streak.info() : null;
    var data = {
      game: opts.game,
      gameTitle: opts.gameTitle,
      rank: r,
      score: opts.score,
      scoreLabel: opts.scoreLabel,
      sub: opts.sub,
      stats: opts.stats || [],
      combo: combo.best,
      streak: streak && streak.count ? streak.count : 0
    };
    // 오늘 받은 랭크를 저장 — 홈 카드에 표시된다(site.js).
    try { DA.store.set('dailyrank.' + opts.game + '.' + DA.kstDateKey(), r.letter); } catch (e) { /* noop */ }

    sfx.fanfare(r.letter);
    if (r.letter === 'S' || r.letter === 'A') confetti(r.letter === 'S' ? 60 : 34);
    else flash('blue');

    var shareText = (opts.shareText || '') + '\n' + r.label + ' · ' + r.title + ' · ' + r.pct;

    var res = DA.showResult({
      kicker: opts.kicker,
      title: opts.title,
      score: opts.score,
      sub: opts.sub,
      shareText: shareText,
      shareTitle: opts.shareTitle,
      onRetry: opts.onRetry,
      retryLabel: opts.retryLabel,
      rank: r,
      stats: opts.stats,
      cardData: data
    });
    return r;
  }

  /* --------------------------- 사운드 버튼 --------------------------- */
  function updateSoundButton() {
    var b = document.getElementById('da-sound');
    if (!b) return;
    b.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    b.setAttribute('aria-label', enabled ? '효과음 끄기' : '효과음 켜기');
    b.classList.toggle('is-off', !enabled);
  }

  function mountSoundButton() {
    var tools = document.querySelector('.header-tools');
    if (!tools || document.getElementById('da-sound')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.id = 'da-sound';
    b.className = 'icon-btn da-sound';
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.2L12 5.6v12.8L7.2 14.5H4z"/><path d="M15.5 9.2a4 4 0 0 1 0 5.6"/><path d="M18 6.8a7.4 7.4 0 0 1 0 10.4"/></svg>';
    b.addEventListener('click', function () { sfx.toggle(); });
    tools.insertBefore(b, tools.firstChild);
    updateSoundButton();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountSoundButton);
  else mountSoundButton();
  document.addEventListener('pointerdown', function once() {
    sfx.unlock();
    document.removeEventListener('pointerdown', once);
  }, { passive: true });

  DA.arcade = {
    sfx: sfx,
    combo: combo,
    rank: rank,
    finish: finish,
    drawCard: drawCard,
    confetti: confetti,
    float: floatText,
    flash: flash,
    shake: shake,
    badge: badge,
    milestone: milestone,
    buzz: buzz,
    get reduced() { return reduced; }
  };
})(typeof window !== 'undefined' ? window : this);
