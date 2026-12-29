/* 프리미엄 레이어 — 데일리 아케이드 5종 + 허브 공용.
   자체 코드만 사용(외부 라이브러리·폰트·에셋 없음). 기록은 이 기기 localStorage에만 둔다.
   기존 arcade.js(DA.arcade)가 있으면 사운드 토글을 중복으로 만들지 않고 그쪽을 쓴다. */
(function () {
  'use strict';
  var reduced = false;
  try {
    var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reduced = !!mq.matches;
    if (mq.addEventListener) mq.addEventListener('change', function (e) { reduced = !!e.matches; });
  } catch (e) { /* 무시 */ }

  function lsGet(k, fb) { try { var v = localStorage.getItem(k); return v === null ? fb : JSON.parse(v); } catch (e) { return fb; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 저장소 차단 */ } }

  /* ---------- 사운드: WebAudio 합성, 첫 상호작용 뒤에만 컨텍스트 생성 ---------- */
  var soundOn = lsGet('premium.sound', true) !== false;
  var AC = null;
  function audio() {
    if (!AC) {
      var Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      try { AC = new Ctor(); } catch (e) { return null; }
    }
    if (AC.state === 'suspended') { try { AC.resume(); } catch (e) { /* 무시 */ } }
    return AC;
  }
  function tone(freq, dur, delay, type) {
    if (!soundOn) return;
    var ac = audio(); if (!ac) return;
    var t0 = ac.currentTime + (delay || 0);
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'triangle'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.06, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(ac.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  var sfx = {
    tap: function () { tone(660, 0.07, 0, 'square'); },
    good: function () { tone(523.25, 0.12, 0); tone(783.99, 0.14, 0.07); },
    bad: function () { tone(196, 0.2, 0, 'sawtooth'); },
    win: function () { [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { tone(f, 0.18, i * 0.09); }); }
  };
  function buzz(pattern) {
    if (reduced) return;
    try { if (navigator.vibrate) navigator.vibrate(pattern || 10); } catch (e) { /* 미지원 */ }
  }

  /* ---------- 토스트 ---------- */
  var toastEl = null, toastTimer = null;
  function toast(msg, ms) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'pm-toast'; toastEl.setAttribute('role', 'status');
      var span = document.createElement('span'); span.className = 'pm-toast__msg';
      var x = document.createElement('button');
      x.type = 'button'; x.className = 'pm-toast__x'; x.setAttribute('aria-label', '알림 닫기'); x.textContent = '×';
      x.addEventListener('click', hideToast);
      toastEl.appendChild(span); toastEl.appendChild(x);
      document.body.appendChild(toastEl);
    }
    toastEl.querySelector('.pm-toast__msg').textContent = msg;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, ms || 5200);
  }
  function hideToast() { if (toastEl) toastEl.classList.remove('is-on'); clearTimeout(toastTimer); }

  /* ---------- 축하 파티클 (가볍게, 모션 줄이기 시 생략) ---------- */
  function celebrate(n) {
    if (reduced) return;
    var box = document.createElement('div');
    box.className = 'pm-particles'; box.setAttribute('aria-hidden', 'true');
    var colors = ['#b3351b', '#e0684a', '#17150f', '#c9a227', '#f0e9d6'];
    var count = Math.min(n || 28, 40);
    for (var i = 0; i < count; i++) {
      var p = document.createElement('i');
      p.style.left = (Math.random() * 100) + 'vw';
      p.style.background = colors[i % colors.length];
      p.style.animationDuration = (1.6 + Math.random() * 1.4) + 's';
      p.style.animationDelay = (Math.random() * 0.35) + 's';
      box.appendChild(p);
    }
    document.body.appendChild(box);
    setTimeout(function () { box.remove(); }, 3600);
  }

  /* ---------- 공유/복사 ---------- */
  function shareCopy() {
    var text = document.title + '\n' + location.origin + location.pathname;
    function copied() { toast('링크를 복사했어요. 붙여넣어 공유하세요.'); sfx.good(); }
    if (navigator.share) {
      navigator.share({ title: document.title, text: document.title, url: location.origin + location.pathname })
        .catch(function () { /* 사용자가 취소 */ });
      return;
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(copied, function () { legacyCopy(text, copied); });
    } else legacyCopy(text, copied);
  }
  function legacyCopy(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { toast('복사가 막혔어요. 주소창의 링크를 직접 복사해 주세요.'); }
    ta.remove();
  }

  /* ---------- 최고기록/스트릭 칩 (기존 DA 기록을 읽기만 함) ---------- */
  function recordText() {
    var game = document.body.getAttribute('data-premium-game') || '';
    var DA = window.DA;
    try {
      if (DA && DA.streak) {
        var st = DA.streak.info();
        var parts = [];
        if (game === '2048' && DA.best.get('2048')) parts.push('최고 ' + DA.fmtInt(DA.best.get('2048')) + '점');
        if (game === 'reaction' && DA.store.get('best.reaction.avg', 0)) parts.push('최고 평균 ' + Math.round(DA.store.get('best.reaction.avg', 0)) + 'ms');
        if (game === 'memory' && DA.store.get('best.memory.level', 0)) parts.push('최고 Lv.' + DA.store.get('best.memory.level', 0));
        if (game === 'baseball' && DA.store.get('best.baseball', null)) parts.push('최고 ' + DA.store.get('best.baseball', null) + '회 정답');
        if (st && st.count) parts.push('연속 ' + st.count + '일');
        if (DA.stamp) parts.push('오늘 스탬프 ' + DA.stamp.count() + '/4');
        return parts.join(' · ');
      }
    } catch (e) { /* 기록 없음 */ }
    return '';
  }

  /* ---------- 툴바 ---------- */
  function mkBtn(label, pressed) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'pm-btn'; b.textContent = label;
    if (pressed !== undefined) b.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    return b;
  }
  function mountToolbar() {
    if (document.querySelector('.pm-toolbar')) return;
    var bar = document.createElement('div');
    bar.className = 'pm-toolbar';
    var DA = window.DA;
    var hasArcadeSound = !!(DA && DA.arcade && DA.arcade.sfx);
    if (!hasArcadeSound) {
      var snd = mkBtn(soundOn ? '효과음 켜짐' : '효과음 꺼짐', soundOn);
      snd.addEventListener('click', function () {
        soundOn = !soundOn; lsSet('premium.sound', soundOn);
        snd.textContent = soundOn ? '효과음 켜짐' : '효과음 꺼짐';
        snd.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
        if (soundOn) sfx.tap();
      });
      bar.appendChild(snd);
    }
    var share = mkBtn('공유·링크 복사');
    share.addEventListener('click', shareCopy);
    bar.appendChild(share);
    var tip = document.body.getAttribute('data-premium-tip');
    if (tip) {
      var help = mkBtn('하는 법');
      help.addEventListener('click', function () { toast(tip, 8000); });
      bar.appendChild(help);
    }
    var rec = recordText();
    if (rec) {
      var chip = document.createElement('span');
      chip.className = 'pm-chip'; chip.textContent = rec;
      bar.appendChild(chip);
    }
    var anchor = document.querySelector('.game-topbar') || document.querySelector('.hero__actions');
    var panel = document.getElementById('stage-panel');
    if (panel) panel.insertBefore(bar, panel.firstChild);
    else if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(bar, anchor.nextSibling);
    else return;
    /* 첫 방문 온보딩 1회 */
    var key = 'premium.seen.' + location.pathname;
    if (tip && !lsGet(key, false)) {
      lsSet(key, true);
      setTimeout(function () { toast(tip, 8000); }, 650);
    }
  }

  /* ---------- 스토리(possession): 진행률 + 지난 대사 다시 읽기 ---------- */
  function mountStory() {
    var panel = document.getElementById('stage-panel');
    var dlg = document.getElementById('dlg-text');
    if (!panel || !dlg) return;

    var prog = document.createElement('div');
    prog.className = 'pm-progress';
    prog.innerHTML = '<span class="pm-progress__track" role="progressbar" aria-label="이야기 진행률" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span class="pm-progress__fill"></span></span><span class="pm-progress__label">진행 0%</span>';
    panel.insertBefore(prog, panel.firstChild);
    var fill = prog.querySelector('.pm-progress__fill');
    var track = prog.querySelector('.pm-progress__track');
    var label = prog.querySelector('.pm-progress__label');
    function paintProgress() {
      var ticks = document.querySelectorAll('#ticks > *');
      var total = ticks.length;
      var done = 0;
      for (var i = 0; i < total; i++) {
        var cl = ticks[i].classList;
        if (cl && (cl.contains('is-done') || cl.contains('done') || cl.contains('is-on') ||
            cl.contains('is-active') || cl.contains('active') || cl.contains('is-current'))) done = i + 1;
      }
      var turnEl = document.getElementById('turn-label');
      var m = turnEl ? /(\d+)/.exec(turnEl.textContent || '') : null;
      if (m) done = Math.max(done, parseInt(m[1], 10));
      if (!total) total = Math.max(done, 15);
      var pct = Math.max(0, Math.min(100, Math.round((done / total) * 100)));
      fill.style.width = pct + '%';
      track.setAttribute('aria-valuenow', String(pct));
      label.textContent = '진행 ' + pct + '%' + (m ? ' · 제 ' + m[1] + '장' : '');
    }

    var log = document.createElement('div');
    log.className = 'pm-log'; log.hidden = true;
    log.innerHTML = '<h3>지난 대사</h3><ol></ol>';
    var list = log.querySelector('ol');
    var lines = [];
    var settleTimer = null;
    function remember() {
      /* 대사는 한 글자씩 타이핑되므로, 멈춘 뒤 900ms가 지난 완성 문장만 기록한다. */
      clearTimeout(settleTimer);
      settleTimer = setTimeout(recordLine, 900);
    }
    function recordLine() {
      var text = (dlg.textContent || '').trim();
      if (!text || lines[lines.length - 1] === text) return;
      if (lines.length && text.indexOf(lines[lines.length - 1]) === 0) lines.pop();
      lines.push(text);
      if (lines.length > 40) lines.shift();
      list.innerHTML = '';
      lines.forEach(function (t) {
        var li = document.createElement('li'); li.textContent = t; list.appendChild(li);
      });
      list.parentNode.scrollTop = list.parentNode.scrollHeight;
    }
    var bar = panel.querySelector('.pm-toolbar');
    var toggle = mkBtn('지난 대사', false);
    toggle.addEventListener('click', function () {
      log.hidden = !log.hidden;
      toggle.setAttribute('aria-pressed', log.hidden ? 'false' : 'true');
      if (!log.hidden && !lines.length) toast('아직 지난 대사가 없어요. 이야기를 진행하면 여기에 쌓입니다.');
    });
    if (bar) bar.insertBefore(toggle, bar.firstChild);
    panel.insertBefore(log, prog.nextSibling);

    var obs = new MutationObserver(function () { remember(); paintProgress(); });
    obs.observe(dlg, { childList: true, characterData: true, subtree: true });
    var turnEl2 = document.getElementById('turn-label');
    if (turnEl2) new MutationObserver(paintProgress).observe(turnEl2, { childList: true, characterData: true, subtree: true });
    paintProgress();
  }

  function init() {
    mountToolbar();
    mountStory();
    document.addEventListener('da:played', function () { celebrate(26); buzz([12, 40, 12]); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.Premium = { toast: toast, celebrate: celebrate, buzz: buzz, sfx: sfx, shareCopy: shareCopy,
    get reduced() { return reduced; } };
})();
