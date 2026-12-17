/**
 * config.js — 배포할 때 손대는 유일한 파일.
 */
export const SITE = {
  name: '살아본 적 없는 오늘',
  tagline: '매일 바뀌는 인터랙티브 스토리',
  baseUrl: 'https://tlschs10038.github.io/Game/possession/',
  email: 'tlschs10038@gmail.com',
  issuesUrl: 'https://github.com/tlschs10038/Game/issues/new',
  repoUrl: 'https://github.com/tlschs10038/Game',
};

/**
 * 애드센스. 승인 전에는 enabled=false, 슬롯 ID는 빈 문자열로 두면 광고 자리가 화면에 나오지 않는다.
 * 승인 뒤 client 와 광고 단위 ID(slots)를 채우고 enabled: true 로 바꾸면 그때부터 표시된다.
 */
export const ADS = {
  enabled: false, // 광고 단위 ID가 아직 없다(2026-12-17 정리)
  client: 'ca-pub-3579535751257390',
  slots: {
    top: '',
    mid: '',
    end: '',
  },
};

export const SFX_DEFAULT = true;
