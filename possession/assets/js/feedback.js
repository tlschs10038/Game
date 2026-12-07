/**
 * feedback.js — 백엔드 없는 피드백 폼.
 * 메일(tlschs10038@gmail.com) 또는 GitHub 이슈로 보낸다. 둘 다 사용자가 직접 누른다.
 */
import { SITE } from './config.js';
import { isEN, t } from './i18n.js';

const MAX = 600;

export function mountFeedback(root) {
  if (!root || root.dataset.mounted === '1') return;
  root.dataset.mounted = '1';

  const copy = isEN
    ? {
      summary: 'How was this one? <span>One line is enough</span>', label: 'Your note',
      placeholder: 'e.g. turn 6 was brutal / the 1966 postman story stayed with me',
      mail: 'Send by email', issue: 'Open a GitHub issue', copyBtn: 'Copy',
      hint: 'A send window will open. Press send there to deliver.', mailHint: 'Your mail app will open. You still need to press send.',
      issueHint: 'A GitHub issue form opens in a new tab.', copyOk: 'Copied.', copyFail: 'Copy is blocked. Please select the text yourself.',
      fallback: '(no note)', subject: 'game feedback', title: '[Feedback] ',
    }
    : {
      summary: '이 게임 어땠나요? <span>한 줄이면 충분합니다</span>', label: '남길 말',
      placeholder: '예: 6턴이 너무 어려웠어요 / 보부상 편 좋았습니다',
      mail: '메일로 보내기', issue: 'GitHub 이슈로 남기기', copyBtn: '복사',
      hint: '보내는 창이 열립니다. 전송은 직접 확인해 주세요.', mailHint: '메일 앱이 열립니다. 보내기를 눌러야 전송됩니다.',
      issueHint: 'GitHub 이슈 작성 창이 새 탭에 열립니다.', copyOk: '복사했습니다.', copyFail: '복사가 막혀 있습니다. 직접 선택해 주세요.',
      fallback: '(남길 말 없음)', subject: '게임 피드백', title: '[피드백] ',
    };

  root.innerHTML = `
    <details class="fb">
      <summary class="fb__summary">${copy.summary}</summary>
      <div class="fb__body">
        <label class="fb__label" for="fb-note">${copy.label}</label>
        <textarea id="fb-note" class="fb__note" maxlength="${MAX}" rows="3"
          placeholder="${copy.placeholder}"></textarea>
        <div class="fb__row">
          <button class="btn btn--sm btn--primary" data-fb="mail" type="button">${copy.mail}</button>
          <button class="btn btn--sm" data-fb="issue" type="button">${copy.issue}</button>
          <button class="btn btn--sm btn--ghost" data-fb="copy" type="button">${copy.copyBtn}</button>
        </div>
        <p class="fb__hint" data-fb="hint" aria-live="polite">${copy.hint}</p>
      </div>
    </details>
  `;

  const note = root.querySelector('.fb__note');
  const hint = root.querySelector('[data-fb="hint"]');
  const base = `${isEN ? 'An Unlived Today' : SITE.name} ${isEN ? 'feedback' : '피드백'} · ${location.href}`;

  const text = () => {
    const v = (note.value || '').trim();
    return v || copy.fallback;
  };

  root.querySelector('[data-fb="mail"]').addEventListener('click', () => {
    const subject = `[${isEN ? 'An Unlived Today' : SITE.name}] ${copy.subject}`;
    const body = `${text()}\n\n---\n${base}`;
    location.href = `mailto:${SITE.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    hint.textContent = copy.mailHint;
  });

  root.querySelector('[data-fb="issue"]').addEventListener('click', () => {
    const url = `${SITE.issuesUrl}?title=${encodeURIComponent(copy.title + text().slice(0, 60))}` +
      `&body=${encodeURIComponent(text() + '\n\n---\n' + base)}&labels=feedback`;
    window.open(url, '_blank', 'noopener');
    hint.textContent = copy.issueHint;
  });

  root.querySelector('[data-fb="copy"]').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(`${text()}\n\n---\n${base}`);
      hint.textContent = copy.copyOk;
    } catch {
      hint.textContent = copy.copyFail;
    }
  });
}
