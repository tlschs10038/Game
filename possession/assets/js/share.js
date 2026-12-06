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
function pills(ctx, list, { x, y, maxX, rowH = 42, size = 20, gap = 8 }) {
  let cx = x;
  let cy = y;
  for (const item of list) {
    ctx.font = `600 ${size}px ${SANS}`;
    const w = ctx.measureText(item.label).width + 26;
    if (cx + w > maxX && cx > x) {
      cx = x;
      cy += rowH;
    }
    ctx.strokeStyle = item.color || 'rgba(22,20,15,.28)';
    ctx.lineWidth = 1.6;
    roundRect(ctx, cx, cy, w, 32, 16);
    ctx.stroke();
    ctx.fillStyle = item.color || 'rgba(22,20,15,.72)';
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

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);

  // 테두리
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.strokeRect(44, 44, W - 88, H - 88);
  ctx.strokeStyle = 'rgba(22,20,15,.22)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(62, 62, W - 124, H - 124);

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  // 상단
  ctx.fillStyle = INK;
  ctx.font = `600 30px ${SERIF}`;
  ctx.fillText('시대빙의', 96, 132);

  ctx.font = `400 22px ${MONO}`;
  ctx.fillStyle = MUTED;
  ctx.textAlign = 'right';
  ctx.fillText(String(data.date || '').replace(/-/g, '.'), W - 96, 132);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(22,20,15,.25)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(96, 168);
  ctx.lineTo(W - 96, 168);
  ctx.stroke();

  // 엔딩 종류 + 희귀도
  ctx.fillStyle = MUTED;
  ctx.font = `500 24px ${SANS}`;
  ctx.fillText(data.kindLabel || '엔딩', 96, 214);

  if (data.grade) {
    const text = `${data.grade.label} · 상위 ${data.grade.pct}%`;
    ctx.font = `600 22px ${SANS}`;
    const w = ctx.measureText(text).width + 34;
    ctx.strokeStyle = data.grade.color || INK;
    ctx.lineWidth = 2;
    roundRect(ctx, W - 200 - w, 188, w, 38, 19);
    ctx.stroke();
    ctx.fillStyle = data.grade.color || INK;
    ctx.textAlign = 'right';
    ctx.fillText(text, W - 200 - 17, 215);
    ctx.textAlign = 'left';
  }

  // 시대
  ctx.fillStyle = INK;
  ctx.font = `700 50px ${SERIF}`;
  const eraLines = wrap(ctx, data.eraTitle, W - 200).slice(0, 2);
  let y = 280;
  for (const line of eraLines) {
    ctx.fillText(line, 96, y);
    y += 62;
  }

  // 엔딩 제목
  y = 412;
  ctx.fillStyle = data.endingColor || INK;
  ctx.font = `700 80px ${SERIF}`;
  const endLines = wrap(ctx, data.endingTitle, W - 200).slice(0, 2);
  for (const line of endLines) {
    ctx.fillText(line, 96, y);
    y += 92;
  }

  // 설명
  ctx.fillStyle = 'rgba(22,20,15,.68)';
  ctx.font = `400 26px ${SANS}`;
  const descLines = wrap(ctx, data.endingDesc, W - 210).slice(0, 3);
  let dy = 566;
  for (const line of descLines) {
    ctx.fillText(line, 96, dy);
    dy += 38;
  }

  // 수치
  let sy = 700;
  const stats = data.stats || {};
  for (const key of ['health', 'wealth', 'luck', 'reputation']) {
    const v = Math.max(0, Math.min(100, Math.round(stats[key] ?? 0)));
    ctx.fillStyle = 'rgba(22,20,15,.6)';
    ctx.font = `500 23px ${SANS}`;
    ctx.fillText(STAT_LABEL[key], 96, sy + 8);

    const barX = 196;
    const barW = 600;
    const cellW = (barW - 9 * 6) / 10;
    for (let i = 0; i < 10; i++) {
      const on = i < Math.round(v / 10);
      ctx.fillStyle = on ? STAT_COLOR[key] : 'rgba(22,20,15,.12)';
      ctx.fillRect(barX + i * (cellW + 6), sy - 12, cellW, 22);
    }

    ctx.fillStyle = INK;
    ctx.font = `600 29px ${MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(String(v), W - 96, sy + 10);
    ctx.textAlign = 'left';
    sy += 58;
  }

  // 운명(특성) · 소지품 · 업적
  const traits = (data.traits || []).map((t) => ({
    label: t.name,
    color: RARITY_COLOR[t.rarity] || 'rgba(22,20,15,.55)',
  }));
  if (traits.length) {
    ctx.fillStyle = 'rgba(22,20,15,.45)';
    ctx.font = `600 18px ${SANS}`;
    ctx.fillText('운명', 96, 930);
    pills(ctx, traits, { x: 96, y: 942, maxX: W - 96, size: 19, rowH: 38 });
  }
  const items = (data.items || []).map((it) => ({ label: it.name, color: '#8a6a24' }));
  if (items.length) {
    pills(ctx, items, { x: 96, y: 988, maxX: W - 96, size: 19, rowH: 38 });
  }
  if (data.achievement) {
    ctx.fillStyle = '#a4402c';
    ctx.font = `600 19px ${SANS}`;
    ctx.fillText(`히든 업적 · ${data.achievement}`, 96, 1058);
  }

  // 선택 기록 (A/B 10개)
  if (Array.isArray(data.path) && data.path.length) {
    const top = 1088;
    ctx.fillStyle = 'rgba(22,20,15,.5)';
    ctx.font = `500 19px ${SANS}`;
    ctx.fillText('선택의 기록', 96, top - 6);
    data.path.slice(0, 10).forEach((id, i) => {
      const key = String(id).slice(-1);
      const x = 96 + i * 84;
      ctx.strokeStyle = 'rgba(22,20,15,.35)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, top, 62, 42);
      ctx.fillStyle = 'rgba(22,20,15,.75)';
      ctx.font = `600 22px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(key, x + 31, top + 29);
      ctx.textAlign = 'left';
    });
  }

  // 시대 한 줄
  if (data.hook) {
    ctx.fillStyle = 'rgba(22,20,15,.55)';
    ctx.font = `400 24px ${SERIF}`;
    const hookLines = wrap(ctx, data.hook, W - 220).slice(0, 1);
    ctx.fillText(hookLines[0] || '', 96, 1186);
  }

  if (data.codex) {
    ctx.fillStyle = 'rgba(22,20,15,.45)';
    ctx.font = `400 19px ${MONO}`;
    ctx.fillText(
      `도감 — 특성 ${data.codex.traits}/${data.codex.traitsTotal} · 소지품 ${data.codex.items}/${data.codex.itemsTotal} · 엔딩 ${data.codex.endings}`,
      96, 1220,
    );
  }

  // 하단
  ctx.strokeStyle = 'rgba(22,20,15,.25)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(96, 1252);
  ctx.lineTo(W - 96, 1252);
  ctx.stroke();

  ctx.fillStyle = 'rgba(22,20,15,.6)';
  ctx.font = `400 21px ${MONO}`;
  ctx.fillText(data.url || 'tlschs10038.github.io/Game', 96, 1298);

  ctx.textAlign = 'right';
  ctx.fillText(`${data.turnLabel || ''}`, W - 96, 1298);
  ctx.textAlign = 'left';

  // 도장
  ctx.save();
  ctx.translate(W - 148, 226);
  ctx.rotate(-0.12);
  ctx.strokeStyle = 'rgba(164,64,44,.75)';
  ctx.lineWidth = 5;
  ctx.strokeRect(-42, -42, 84, 84);
  ctx.fillStyle = 'rgba(164,64,44,.85)';
  ctx.font = `600 46px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('빙', 0, 2);
  ctx.restore();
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
