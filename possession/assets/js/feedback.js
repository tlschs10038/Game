/**
 * feedback.js — 백엔드 없는 피드백 폼.
 * 메일(tlschs10038@gmail.com) 또는 GitHub 이슈로 보낸다. 둘 다 사용자가 직접 누른다.
 */
import { SITE } from './config.js';

const MAX = 600;

export function mountFeedback(root) {
  if (!root || root.dataset.mounted === '1') return;
  root.dataset.mounted = '1';

  root.innerHTML = `
    <details class="fb">
      <summary class="fb__summary">이 게임 어땠나요? <span>한 줄이면 충분합니다</span></summary>
      <div class="fb__body">
        <label class="fb__label" for="fb-note">남길 말</label>
        <textarea id="fb-note" class="fb__note" maxlength="${MAX}" rows="3"
          placeholder="예: 6턴이 너무 어려웠어요 / 보부상 편 좋았습니다"></textarea>
        <div class="fb__row">
          <button class="btn btn--sm btn--primary" data-fb="mail" type="button">메일로 보내기</button>
          <button class="btn btn--sm" data-fb="issue" type="button">GitHub 이슈로 남기기</button>
          <button class="btn btn--sm btn--ghost" data-fb="copy" type="button">복사</button>
        </div>
        <p class="fb__hint" data-fb="hint" aria-live="polite">보내는 창이 열립니다. 전송은 직접 확인해 주세요.</p>
      </div>
    </details>
  `;

  const note = root.querySelector('.fb__note');
  const hint = root.querySelector('[data-fb="hint"]');
  const base = `${SITE.name} 피드백 · ${location.href}`;

  const text = () => {
    const v = (note.value || '').trim();
    return v || '(남길 말 없음)';
  };

  root.querySelector('[data-fb="mail"]').addEventListener('click', () => {
    const subject = `[${SITE.name}] 게임 피드백`;
    const body = `${text()}\n\n---\n${base}`;
    location.href = `mailto:${SITE.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    hint.textContent = '메일 앱이 열립니다. 보내기를 눌러야 전송됩니다.';
  });

  root.querySelector('[data-fb="issue"]').addEventListener('click', () => {
    const url = `${SITE.issuesUrl}?title=${encodeURIComponent('[피드백] ' + text().slice(0, 60))}` +
      `&body=${encodeURIComponent(text() + '\n\n---\n' + base)}&labels=feedback`;
    window.open(url, '_blank', 'noopener');
    hint.textContent = 'GitHub 이슈 작성 창이 새 탭에 열립니다.';
  });

  root.querySelector('[data-fb="copy"]').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(`${text()}\n\n---\n${base}`);
      hint.textContent = '복사했습니다.';
    } catch {
      hint.textContent = '복사가 막혀 있습니다. 직접 선택해 주세요.';
    }
  });
}
