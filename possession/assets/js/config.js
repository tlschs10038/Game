/**
 * config.js — 배포할 때 손대는 유일한 파일.
 */
export const SITE = {
  name: '살아본 적 없는 오늘',
  tagline: '매일 바뀌는 10턴 인생 시뮬레이션',
  baseUrl: 'https://tlschs10038.github.io/Game/possession/',
  email: 'tlschs10038@gmail.com',
  issuesUrl: 'https://github.com/tlschs10038/Game/issues/new',
  repoUrl: 'https://github.com/tlschs10038/Game',
};

/**
 * 애드센스. 승인 전에는 enabled=false 로 두면 자리만 잡아 둔다.
 * 승인 뒤 client 와 slot ID 를 채우고 enabled: true, ads.txt 주석 해제.
 */
export const ADS = {
  enabled: false, // 슬롯 ID가 없으므로 수동 광고 유닛은 아직 켜지 않는다
  client: 'ca-pub-3579535751257390',
  slots: {
    top: '0000000000',
    mid: '0000000000',
    end: '0000000000',
  },
};

export const SFX_DEFAULT = true;
