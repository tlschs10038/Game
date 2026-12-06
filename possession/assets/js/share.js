/**
 * share.js — 결과 카드 Canvas 렌더, PNG 저장, Web Share, 클립보드.
 */

const STAT_LABEL = { health: '체력', wealth: '재산', luck: '운', reputation: '평판' };
const STAT_COLOR = { health: '#a4402c', wealth: '#8a6a24', luck: '#3f6b60', reputation: '#44507f' };
const INK = '#16140f';
const SERIF = '"AppleMyungjo", "Nanum Myeongjo", "Noto Serif CJK KR", "Noto Serif KR", Batang, serif';
const SANS = '"Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", system-ui, sans-serif';
const MONO = 'ui-monospace, Menlo, monospace';
const PAPER = '#f4f1ea';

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

  // 상단
  ctx.fillStyle = INK;
  ctx.font = `600 30px ${SERIF}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('시대빙의', 96, 132);

  ctx.font = `400 22px ${MONO}`;
  ctx.fillStyle = 'rgba(22,20,15,.55)';
  ctx.textAlign = 'right';
  ctx.fillText(String(data.date || '').replace(/-/g, '.'), W - 96, 132);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(22,20,15,.25)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(96, 168);
  ctx.lineTo(W - 96, 168);
  ctx.stroke();

  // 시대
  ctx.fillStyle = 'rgba(22,20,15,.55)';
  ctx.font = `500 24px ${SANS}`;
  ctx.fillText(data.kindLabel || '엔딩', 96, 232);

  ctx.fillStyle = INK;
  ctx.font = `700 54px ${SERIF}`;
  const eraLines = wrap(ctx, data.eraTitle, W - 200).slice(0, 2);
  let y = 306;
  for (const line of eraLines) {
    ctx.fillText(line, 96, y);
    y += 70;
  }

  // 엔딩
  y += 24;
  ctx.fillStyle = data.endingColor || INK;
  ctx.font = `700 86px ${SERIF}`;
  const endLines = wrap(ctx, data.endingTitle, W - 200).slice(0, 2);
  for (const line of endLines) {
    ctx.fillText(line, 96, y);
    y += 100;
  }

  // 설명
  y += 6;
  ctx.fillStyle = 'rgba(22,20,15,.68)';
  ctx.font = `400 27px ${SANS}`;
  const descLines = wrap(ctx, data.endingDesc, W - 210).slice(0, 2);
  for (const line of descLines) {
    ctx.fillText(line, 96, y);
    y += 42;
  }

  // 수치
  y += 34;
  const stats = data.stats || {};
  for (const key of ['health', 'wealth', 'luck', 'reputation']) {
    const v = Math.max(0, Math.min(100, Math.round(stats[key] ?? 0)));
    ctx.fillStyle = 'rgba(22,20,15,.6)';
    ctx.font = `500 24px ${SANS}`;
    ctx.fillText(STAT_LABEL[key], 96, y + 8);

    const barX = 196;
    const barW = 600;
    const cellW = (barW - 9 * 6) / 10;
    for (let i = 0; i < 10; i++) {
      const on = i < Math.round(v / 10);
      ctx.fillStyle = on ? STAT_COLOR[key] : 'rgba(22,20,15,.12)';
      ctx.fillRect(barX + i * (cellW + 6), y - 12, cellW, 22);
    }

    ctx.fillStyle = INK;
    ctx.font = `600 30px ${MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(String(v), W - 96, y + 10);
    ctx.textAlign = 'left';
    y += 62;
  }

  // 선택 기록 (A/B 10개)
  if (Array.isArray(data.path) && data.path.length) {
    y += 10;
    ctx.fillStyle = 'rgba(22,20,15,.5)';
    ctx.font = `500 21px ${SANS}`;
    ctx.fillText('선택의 기록', 96, y + 6);
    const startX = 96;
    const top = y + 26;
    data.path.slice(0, 10).forEach((id, i) => {
      const key = String(id).slice(-1);
      const x = startX + i * 84;
      ctx.strokeStyle = 'rgba(22,20,15,.35)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, top, 62, 48);
      ctx.fillStyle = 'rgba(22,20,15,.75)';
      ctx.font = `600 24px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(key, x + 31, top + 32);
      ctx.textAlign = 'left';
    });
    y = top + 76;
  }

  // 업적
  if (data.achievement) {
    y += 18;
    ctx.fillStyle = 'rgba(164,64,44,.1)';
    ctx.fillRect(96, y, W - 192, 92);
    ctx.strokeStyle = 'rgba(164,64,44,.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(96, y, W - 192, 92);
    ctx.fillStyle = '#a4402c';
    ctx.font = `600 22px ${SANS}`;
    ctx.fillText('히든 업적 해금', 120, y + 34);
    ctx.fillStyle = INK;
    ctx.font = `600 32px ${SERIF}`;
    ctx.fillText(data.achievement, 120, y + 72);
    y += 112;
  }

  // 시대 한 줄
  if (data.hook) {
    ctx.fillStyle = 'rgba(22,20,15,.55)';
    ctx.font = `400 26px ${SERIF}`;
    const hookLines = wrap(ctx, data.hook, W - 220).slice(0, 2);
    let hy = H - 260;
    for (const line of hookLines) {
      ctx.fillText(line, 96, hy);
      hy += 36;
    }
  }

  // 하단
  ctx.strokeStyle = 'rgba(22,20,15,.25)';
  ctx.beginPath();
  ctx.moveTo(96, H - 168);
  ctx.lineTo(W - 96, H - 168);
  ctx.stroke();

  ctx.fillStyle = 'rgba(22,20,15,.6)';
  ctx.font = `400 22px ${MONO}`;
  ctx.fillText(data.url || 'tlschs10038.github.io/Game', 96, H - 118);

  ctx.textAlign = 'right';
  ctx.fillText(`${data.turnLabel || ''}`, W - 96, H - 118);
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
