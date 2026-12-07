/**
 * share.js — 결과 카드 Canvas 렌더, PNG 저장, Web Share, 클립보드.
 * 카드에는 엔딩 희귀도, 운명(특성), 소지품·인연, 선택 기록이 함께 들어간다.
 */

const STAT_LABEL = { health: '체력', wealth: '재산', luck: '운', reputation: '평판' };
const STAT_COLOR = { health: '#a4402c', wealth: '#8a6a24', luck: '#3f6b60', reputation: '#44507f' };
const RARITY_COLOR = { common: '#6b6456', rare: '#3f6b60', epic: '#44507f', mythic: '#a4402c' };
const INK = '#16140f';
const SERIF = '"AppleMyungjo", "Nanum Myeongjo", "Noto Serif CJK KR", "Noto Serif KR", Batang, serif';
const SANS = '"Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", system-ui, sans-serif';
const MONO = 'ui-monospace, Menlo, monospace';
const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
const PAPER = '#f4f1ea';
const MUTED = 'rgba(22,20,15,.55)';

function wrap(ctx, text, maxWidth) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** 작은 라운드 라벨을 그리고 다음 x 를 돌려준다. 넘치면 줄을 바꾼다. */
function pills(ctx, list, { x, y, maxX, rowH = 42, size = 20, gap = 8, dark = false }) {
  let cx = x;
  let cy = y;
  for (const item of list) {
    ctx.font = `600 ${size}px ${SANS}`;
    const w = ctx.measureText(item.label).width + 26;
    if (cx + w > maxX && cx > x) {
      cx = x;
      cy += rowH;
    }
    ctx.strokeStyle = item.color || (dark ? 'rgba(244,236,216,.3)' : 'rgba(22,20,15,.28)');
    ctx.lineWidth = 1.6;
    roundRect(ctx, cx, cy, w, 32, 16);
    ctx.stroke();
    ctx.fillStyle = item.color || (dark ? 'rgba(244,236,216,.8)' : 'rgba(22,20,15,.72)');
    ctx.fillText(item.label, cx + 13, cy + 22);
    cx += w + gap;
  }
  return cy + 32;
}

export function drawResultCard(canvas, data) {
  const W = 1080;
  const H = 1350;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const gradeColor = data.grade?.color || '#d9b46c';
  const tone = data.endingColor || '#d9b46c';

  /* ---------- 배경 ---------- */
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0b0c10');
  bg.addColorStop(0.55, '#111015');
  bg.addColorStop(1, '#08080b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W * 0.78, H * 0.16, 20, W * 0.78, H * 0.16, W * 0.9);
  glow.addColorStop(0, hexA(gradeColor, 0.26));
  glow.addColorStop(0.45, hexA(gradeColor, 0.07));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  const halo = ctx.createRadialGradient(W * 0.2, H * 0.62, 10, W * 0.2, H * 0.62, W * 0.7);
  halo.addColorStop(0, hexA(tone, 0.12));
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, W, H);

  // 미세한 종이 입자
  ctx.save();
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * W;
    const y = Math.random() * H;
    ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.028})`;
    ctx.fillRect(x, y, 1.4, 1.4);
  }
  ctx.restore();

  // 이중 테두리
  ctx.strokeStyle = 'rgba(217,180,108,.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(40, 40, W - 80, H - 80);
  ctx.strokeStyle = 'rgba(255,255,255,.10)';
  ctx.lineWidth = 1;
  ctx.strokeRect(54, 54, W - 108, H - 108);

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  /* ---------- 헤더 ---------- */
  const L = data.lang === 'en'
    ? { kicker: "Today's era", upper: 'Top', cause: 'Cause', life: 'Life type', path: 'The path of this life', fate: 'Fate', choices: 'Choices', ach: 'Hidden achievement', codex: 'Codex', tagline: 'Live ten turns of your own', total: 'Total', challenge: 'CHALLENGE CLEAR', echoes: 'echoes recalled', fates: 'Fates', items: 'Items', endings: 'Endings', stats: { health: 'Health', wealth: 'Wealth', luck: 'Luck', reputation: 'Standing' } }
    : { kicker: '오늘의 시대', upper: '상위', cause: '사인', life: '인생 유형', path: '이번 생의 궤적', fate: '운명', choices: '선택', ach: '히든 업적', codex: '도감', tagline: '너도 열 번 살아봐', total: '합계', challenge: '챌린지 클리어', echoes: '개의 복선 회수', fates: '특성', items: '소지품', endings: '엔딩', stats: STAT_LABEL };
  ctx.fillStyle = '#f4ecd8';
  ctx.font = `700 34px ${SERIF}`;
  ctx.fillText(data.siteName || '살아본 적 없는 오늘', 88, 128);

  ctx.fillStyle = 'rgba(244,236,216,.5)';
  ctx.font = `400 20px ${MONO}`;
  ctx.textAlign = 'right';
  ctx.fillText(String(data.date || '').replace(/-/g, '.'), W - 88, 124);
  ctx.textAlign = 'left';

  ctx.fillStyle = 'rgba(217,180,108,.6)';
  ctx.fillRect(88, 150, 64, 2);
  ctx.fillStyle = 'rgba(255,255,255,.14)';
  ctx.fillRect(152, 150, W - 240, 1);

  // 키커
  ctx.fillStyle = 'rgba(244,236,216,.55)';
  ctx.font = `600 18px ${SANS}`;
  const kicker = `${L.kicker} · ${data.turnLabel || ''}`;
  ctx.fillText(kicker, 88, 190);
  if (data.wild) {
    const w = ctx.measureText(kicker).width;
    ctx.fillStyle = 'rgba(224,90,65,.18)';
    roundRect(ctx, 100 + w, 170, 74, 30, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(224,90,65,.7)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#ffb4a3';
    ctx.font = `700 15px ${MONO}`;
    ctx.fillText('야생', 116 + w, 190);
  }

  /* ---------- 시대 ---------- */
  ctx.fillStyle = '#f7f1e3';
  ctx.font = `700 54px ${SERIF}`;
  let y = 246;
  for (const line of wrap(ctx, data.eraTitle || '', W - 200).slice(0, 2)) {
    ctx.fillText(line, 88, y);
    y += 62;
  }

  /* ---------- 등급 ---------- */
  if (data.grade) {
    const label = `${data.grade.label} · ${L.upper} ${data.grade.pct}%`;
    ctx.font = `700 23px ${SANS}`;
    const w = ctx.measureText(label).width + 46;
    ctx.fillStyle = hexA(gradeColor, 0.16);
    roundRect(ctx, 88, y - 24, w, 46, 23);
    ctx.fill();
    ctx.strokeStyle = hexA(gradeColor, 0.85);
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = gradeColor;
    ctx.fillText(label, 111, y + 7);
    y += 62;
  } else {
    ctx.fillStyle = 'rgba(255,255,255,.45)';
    ctx.font = `600 21px ${SANS}`;
    ctx.fillText(data.lang === 'en' ? 'A life that did not reach the end' : '끝까지 가지 못한 생', 88, y + 6);
    y += 52;
  }

  /* ---------- 배지 — 찾은 단서 · 판정 ---------- */
  {
    const badges = [];
    const en = data.lang === 'en';
    if (data.clues && data.clues.total) badges.push(`${en ? 'CLUES' : '단서'} ${data.clues.found}/${data.clues.total}`);
    if (data.tiers) {
      const T = en
        ? { great: 'PERFECT', success: 'SUCCESS', fail: 'FAIL' }
        : { great: '대성공', success: '성공', fail: '실패' };
      for (const k of ['great', 'success', 'fail']) if (data.tiers[k]) badges.push(`${T[k]} ${data.tiers[k]}`);
    }
    if (badges.length) {
      ctx.font = `600 20px ${SANS}`;
      let bx = 88;
      for (const b of badges) {
        const w = ctx.measureText(b).width + 34;
        ctx.fillStyle = 'rgba(255,255,255,.07)';
        roundRect(ctx, bx, y - 22, w, 40, 20);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.16)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.8)';
        ctx.fillText(b, bx + 17, y + 5);
        bx += w + 10;
      }
      y += 56;
    }
  }

  /* ---------- 엔딩 제목 ---------- */
  ctx.save();
  ctx.shadowColor = hexA(tone, 0.5);
  ctx.shadowBlur = 28;
  ctx.fillStyle = lighten(tone, 0.3);
  ctx.font = `700 72px ${SERIF}`;
  for (const line of wrap(ctx, data.endingTitle || '', W - 190).slice(0, 2)) {
    ctx.fillText(line, 88, y + 50);
    y += 82;
  }
  ctx.restore();

  /* ---------- 한 줄 평 ---------- */
  const flavor = data.cause ? `${L.cause} — ${data.cause}` : (data.epitaph ? `“${data.epitaph}”` : '');
  if (flavor) {
    y += 26;
    ctx.fillStyle = data.cause ? '#e05a41' : '#d9b46c';
    ctx.fillRect(88, y - 30, 3, 62);
    ctx.fillStyle = data.cause ? 'rgba(255,180,163,.92)' : 'rgba(244,236,216,.88)';
    ctx.font = `400 26px ${SERIF}`;
    for (const line of wrap(ctx, flavor, W - 210).slice(0, 2)) {
      ctx.fillText(line, 108, y);
      y += 34;
    }
    y += 6;
  }

  /* ---------- 인생 유형 ---------- */
  if (data.lifeType) {
    ctx.font = `600 20px ${SANS}`;
    const text = `${L.life} · ${data.lifeType.name}`;
    const w = ctx.measureText(text).width + 38;
    ctx.strokeStyle = 'rgba(217,180,108,.45)';
    ctx.fillStyle = 'rgba(217,180,108,.09)';
    roundRect(ctx, 88, y - 22, w, 40, 20);
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#f0dfb8';
    ctx.fillText(text, 107, y + 5);
    if (data.lifeType.note) {
      ctx.fillStyle = 'rgba(244,236,216,.45)';
      ctx.font = `400 17px ${SANS}`;
      const nx = 88 + w + 16;
      ctx.fillText(fit(ctx, data.lifeType.note, W - 110 - nx), nx, y + 4);
    }
    y += 52;
  }

  /* ---------- 구분선 ---------- */
  const stripTop = Math.max(y + 26, 792);
  // 빈 공간에는 그 시대의 한 줄 훅을 큰 인용으로 놓는다.
  if (stripTop - y > 150 && data.hook) {
    const mid = y + (stripTop - y) / 2;
    ctx.fillStyle = 'rgba(217,180,108,.55)';
    ctx.font = `400 26px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.fillText('✦', W / 2, mid - 54);
    ctx.fillStyle = 'rgba(244,236,216,.62)';
    ctx.font = `400 34px ${SERIF}`;
    const lines = wrap(ctx, data.hook, W - 280).slice(0, 3);
    let hy = mid - 10;
    for (const line of lines) { ctx.fillText(line, W / 2, hy); hy += 44; }
    ctx.textAlign = 'left';
  }
  ctx.fillStyle = 'rgba(217,180,108,.35)';
  ctx.fillRect(88, stripTop - 40, 44, 2);
  ctx.fillStyle = 'rgba(255,255,255,.12)';
  ctx.fillRect(140, stripTop - 40, W - 228, 1);

  /* ---------- 궤적 ---------- */
  ctx.fillStyle = 'rgba(244,236,216,.42)';
  ctx.font = `600 16px ${SANS}`;
  ctx.fillText(L.path, 88, stripTop);

  const JOURNEY = {
    '🟩': '#4f9c6b', '🟨': '#c7a13f', '🟥': '#b8452e', '🟦': '#4f5f96',
    '🟧': '#c07a3a', '🟪': '#7a5a96', '⭐': '#e0bf78', '💀': '#8a8578', '⬛': '#2a2a30',
  };
  const emojis = Array.from(String(data.emoji || ''));
  const cellW = (W - 206 - 9 * 8) / 10;
  emojis.slice(0, 10).forEach((em, i) => {
    const x = 88 + i * (cellW + 8);
    const c = JOURNEY[em] || '#6b6456';
    ctx.fillStyle = hexA(c, .42);
    roundRect(ctx, x, stripTop + 14, cellW, 62, 10);
    ctx.fill();
    ctx.strokeStyle = hexA(c, .7);
    ctx.lineWidth = 1;
    ctx.stroke();
    // 이모지 글리프 대신 직접 그린다 — 리눅스 헤드리스에서도 빈 네모가 나오지 않는다.
    drawJourneyGlyph(ctx, em, x + cellW / 2, stripTop + 45, Math.min(26, cellW * 0.42));
  });

  /* ---------- 수치 ---------- */
  const statsTop = stripTop + 104;
  const stats = data.stats || {};
  const cols = ['health', 'wealth', 'luck', 'reputation'];
  const total = cols.reduce((n, k) => n + Math.round(stats[k] ?? 0), 0);
  cols.forEach((key, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 88 + col * ((W - 176) / 2 + 10);
    const yy = statsTop + row * 46;
    const v = Math.max(0, Math.min(100, Math.round(stats[key] ?? 0)));
    ctx.fillStyle = 'rgba(244,236,216,.55)';
    ctx.font = `500 17px ${SANS}`;
    ctx.fillText((L.stats && L.stats[key]) || STAT_LABEL[key], x, yy + 12);
    ctx.fillStyle = '#f4ecd8';
    ctx.font = `700 22px ${MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(String(v), x + (W - 176) / 2 - 14, yy + 12);
    ctx.textAlign = 'left';
    const barW = (W - 176) / 2 - 70;
    ctx.fillStyle = 'rgba(255,255,255,.10)';
    roundRect(ctx, x + 52, yy + 2, barW, 8, 4);
    ctx.fill();
    ctx.fillStyle = STAT_COLOR[key];
    roundRect(ctx, x + 52, yy + 2, Math.max(4, barW * (v / 100)), 8, 4);
    ctx.fill();
  });
  ctx.fillStyle = 'rgba(244,236,216,.35)';
  ctx.font = `500 14px ${MONO}`;
  ctx.fillText(`${L.total} ${total}`, W - 96 - 70, statsTop - 14);

  /* ---------- 운명 · 소지품 ---------- */
  let py = statsTop + 104;
  const traits = (data.traits || []).map((t) => ({ label: t.display || t.name, color: RARITY_COLOR[t.rarity] || 'rgba(244,236,216,.6)' }));
  if (traits.length) {
    ctx.fillStyle = 'rgba(244,236,216,.4)';
    ctx.font = `600 15px ${SANS}`;
    ctx.fillText(L.fate, 88, py);
    pills(ctx, traits, { x: 136, y: py - 20, maxX: W - 88, size: 16, rowH: 34, dark: true });
    py += 40;
  }
  const items = (data.items || []).map((it) => ({ label: it.display || it.name, color: '#d9b46c' }));
  if (items.length) {
    pills(ctx, items, { x: 88, y: py - 18, maxX: W - 88, size: 16, rowH: 34, dark: true });
    py += 40;
  }

  /* ---------- 선택 기록 ---------- */
  if (Array.isArray(data.path) && data.path.length) {
    ctx.fillStyle = 'rgba(244,236,216,.4)';
    ctx.font = `600 15px ${SANS}`;
    ctx.fillText(L.choices, 88, py + 4);
    data.path.slice(0, 10).forEach((id, i) => {
      const key = String(id).slice(-1);
      const x = 140 + i * 82;
      ctx.strokeStyle = 'rgba(255,255,255,.18)';
      ctx.lineWidth = 1.2;
      roundRect(ctx, x, py - 16, 58, 30, 6);
      ctx.stroke();
      ctx.fillStyle = 'rgba(244,236,216,.68)';
      ctx.font = `600 17px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(key, x + 29, py + 5);
      ctx.textAlign = 'left';
    });
    py += 40;
  }

  if (data.achievement) {
    const aw = data.challenge ? W - 176 - 282 : W - 176;
    ctx.fillStyle = 'rgba(217,180,108,.14)';
    roundRect(ctx, 88, py - 6, aw, 38, 8);
    ctx.fill();
    ctx.fillStyle = '#f7e3b4';
    ctx.font = `600 17px ${SANS}`;
    ctx.fillText(`${L.ach} · ${fit(ctx, data.achievement, aw - 110)}`, 104, py + 19);
    py += 48;
  }

  /* ---------- 오늘의 챌린지 도장 ---------- */
  if (data.challenge) {
    const cw = 262;
    const cx = W - 88 - cw;
    const cy = 1122;
    ctx.save();
    ctx.strokeStyle = 'rgba(201,162,74,.9)';
    ctx.fillStyle = 'rgba(201,162,74,.12)';
    roundRect(ctx, cx, cy, cw, 44, 7);
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(201,162,74,.45)';
    roundRect(ctx, cx + 4, cy + 4, cw - 8, 36, 5);
    ctx.stroke();
    ctx.fillStyle = '#f0d491';
    ctx.font = `700 13px ${SANS}`;
    ctx.fillText(`✦ ${L.challenge}`, cx + 14, cy + 19);
    ctx.fillStyle = 'rgba(244,236,216,.72)';
    ctx.font = `400 10.5px ${SANS}`;
    ctx.fillText(fit(ctx, data.challenge.text || '', cw - 28), cx + 14, cy + 33);
    ctx.restore();
  }

  /* ---------- 도감 ---------- */
  const codexY = 1184;
  if (data.codex) {
    const c = data.codex;
    ctx.fillStyle = 'rgba(244,236,216,.5)';
    ctx.font = `500 16px ${MONO}`;
    ctx.fillText(`${L.codex} ${c.pct}%${c.title ? ` · ${c.title}` : ''}`, 88, codexY);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(244,236,216,.34)';
    ctx.font = `400 14px ${MONO}`;
    ctx.fillText(`${L.fates} ${c.traits}/${c.traitsTotal} · ${L.items} ${c.items}/${c.itemsTotal} · ${L.endings} ${c.endingKinds}/${c.endingKindsTotal}`, W - 88, codexY);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,.10)';
    roundRect(ctx, 88, codexY + 14, W - 176, 8, 4);
    ctx.fill();
    ctx.fillStyle = c.pct >= 70 ? '#d9b46c' : '#6fd0b8';
    roundRect(ctx, 88, codexY + 14, Math.max(4, (W - 176) * Math.min(100, c.pct) / 100), 8, 4);
    ctx.fill();
  }

  /* ---------- 바닥 ---------- */
  ctx.fillStyle = 'rgba(255,255,255,.12)';
  ctx.fillRect(88, 1220, W - 176, 1);

  ctx.fillStyle = '#f4ecd8';
  ctx.font = `600 26px ${SERIF}`;
  ctx.fillText(L.tagline, 88, 1264);
  ctx.fillStyle = 'rgba(244,236,216,.55)';
  ctx.font = `400 18px ${MONO}`;
  ctx.fillText(data.url || 'tlschs10038.github.io/Game/possession', 88, 1296);

  // 오른쪽: 10턴 도장
  const seal = 74;
  ctx.save();
  ctx.translate(W - 88 - seal, 1224);
  ctx.strokeStyle = hexA(tone, 0.9);
  ctx.lineWidth = 2;
  ctx.fillStyle = hexA(tone, 0.12);
  roundRect(ctx, 0, 0, seal, seal, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = lighten(tone, 0.35);
  ctx.font = `700 17px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.fillText('10', seal / 2, 32);
  ctx.font = `600 12px ${SANS}`;
  ctx.fillText('턴', seal / 2, 50);
  ctx.fillStyle = 'rgba(244,236,216,.45)';
  ctx.font = `400 10px ${MONO}`;
  ctx.fillText(String(data.date || '').replace(/-/g, '.'), seal / 2, 66);
  ctx.textAlign = 'left';
  ctx.restore();
}

/** 궤적 글리프를 Canvas 로 직접 그린다(이모지 폰트 의존 없음). */
function drawJourneyGlyph(ctx, em, cx, cy, r) {
  const set = {
    '🟩': ['#4f9c6b', 'plus'], '🟨': ['#c7a13f', 'wave'], '🟥': ['#b8452e', 'minus'],
    '🟦': ['#4f5f96', 'gem'], '🟧': ['#c07a3a', 'wave'], '🟪': ['#7a5a96', 'wave'],
    '⭐': ['#e0bf78', 'star'], '💀': ['#8a8578', 'skull'], '⬛': ['#2a2a30', 'empty'],
    '⬜': ['#4a4a52', 'outline'],
  };
  const [color, kind] = set[em] || ['#6b6456', 'wave'];
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  if (kind === 'star') {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const rr = i % 2 === 0 ? r : r * 0.45;
      const px = cx + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'skull') {
    ctx.beginPath();
    ctx.arc(cx, cy - 2, r * 0.72, Math.PI * 0.1, Math.PI * 0.9 * -1, true);
    ctx.arc(cx, cy - 2, r * 0.72, Math.PI * 1.9, Math.PI * 0.1, true);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#121218';
    ctx.beginPath(); ctx.arc(cx - r * 0.28, cy - 3, r * 0.15, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + r * 0.28, cy - 3, r * 0.15, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - r * 0.3, cy + r * 0.55); ctx.lineTo(cx + r * 0.3, cy + r * 0.55); ctx.stroke();
  } else if (kind === 'plus') {
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.55, cy); ctx.lineTo(cx + r * 0.55, cy);
    ctx.moveTo(cx, cy - r * 0.55); ctx.lineTo(cx, cy + r * 0.55);
    ctx.stroke();
  } else if (kind === 'minus') {
    ctx.beginPath(); ctx.moveTo(cx - r * 0.55, cy); ctx.lineTo(cx + r * 0.55, cy); ctx.stroke();
  } else if (kind === 'wave') {
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.5, cy + r * 0.32);
    ctx.lineTo(cx + r * 0.5, cy - r * 0.32);
    ctx.stroke();
  } else if (kind === 'gem') {
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.65); ctx.lineTo(cx + r * 0.55, cy); ctx.lineTo(cx, cy + r * 0.65); ctx.lineTo(cx - r * 0.55, cy);
    ctx.closePath(); ctx.stroke();
  } else if (kind === 'empty') {
    ctx.globalAlpha = 0.5;
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.18, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.45, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

/** #rrggbb → rgba() */
function hexA(hex, a) {
  const h = String(hex || '#d9b46c').replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** 색을 밝게 */
function lighten(hex, amt = 0.2) {
  const h = String(hex || '#d9b46c').replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  const mix = (v) => Math.round(v + (255 - v) * amt);
  return `rgb(${mix((n >> 16) & 255)},${mix((n >> 8) & 255)},${mix(n & 255)})`;
}

/** 한 줄에 들어가도록 자른다. */
function fit(ctx, text, maxW) {
  let s = String(text || '');
  if (ctx.measureText(s).width <= maxW) return s;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxW) s = s.slice(0, -1);
  return `${s}…`;
}

export function canvasToBlob(canvas) {
  return new Promise((resolve) => {
    if (canvas.toBlob) canvas.toBlob((b) => resolve(b), 'image/png');
    else resolve(null);
  });
}

export async function downloadCard(canvas, filename) {
  const blob = await canvasToBlob(canvas);
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
}

export async function shareResult({ text, url, canvas, filename }) {
  try {
    if (canvas && navigator.canShare) {
      const blob = await canvasToBlob(canvas);
      if (blob) {
        const file = new File([blob], filename, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ text, files: [file] });
          return 'shared';
        }
      }
    }
    if (navigator.share) {
      await navigator.share({ text, url });
      return 'shared';
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return 'cancelled';
  }
  return copyText(`${text}\n${url}`) ? 'copied' : 'failed';
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}
