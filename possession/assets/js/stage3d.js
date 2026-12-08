/**
 * stage3d.js — v12 Three.js 디오라마 무대.
 *
 *  · 원경 → 중경 → 전경을 Z축으로 나눠 놓은 2.5D 디오라마(옥토패스 트래블러식 입체감).
 *    - 원경: 그 장면의 키 아트(안개에 잠김)
 *    - 중경: 같은 그림의 확대판 + 아래로 갈수록 짙어지는 알파(깊이 착시)
 *    - 전경: 시대별 실루엣(능선·지붕·굴뚝·빌딩·탑·폐허) + 바닥면
 *  · PerspectiveCamera + FogExp2 + AmbientLight + 장면별 PointLight(호롱불·모닥불·달빛·네온·백열등).
 *  · 3D 공간 파티클(Points): 눈·비·불티·먼지·반딧불·네온이 실제 Z 깊이를 가지고 흩날린다.
 *  · 드래그로 360° 둘러보기(좌우 무한 회전 · 피치 ±75°), 휠·핀치 줌, WASD·방향키로 전후좌우 이동,
 *    두 번 탭 = 정면 복귀. 배경은 360° 닫힌 원통 큐로라마 + 닫힌 하늘 돔이라
 *    한 바퀴를 끝까지 돌려도 이음매·빈 구멍이 없고, 위아래로 크게 기울여도 찢어지지 않는다.
 *  · 어떤 이유로든 3D 를 못 만들면(WebGL 없음·파일 없음·컨텍스트 상실·너무 느림) null 을 돌려주고
 *    부르는 쪽(stage.js)이 기존 2D Canvas 무대로 그대로 돌아간다. 콘솔에 오류를 남기지 않는다.
 *
 * three.js 는 assets/vendor/three 에 로컬 포함(외부 CDN·CSP·오프라인 무관). 동적 import 라
 * 파일이 없어도 앱 모듈 그래프가 깨지지 않는다.
 */

let THREE = null;
let threePromise = null;

/** WebGL 컨텍스트를 만들 수 있는 환경인지 (없으면 3D 를 시도조차 하지 않는다). */
export function webglSupported() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return false;
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return true;
  } catch {
    return false;
  }
}

async function loadThree() {
  if (THREE) return THREE;
  if (!threePromise) {
    threePromise = import('../vendor/three/three.module.min.js')
      .then((m) => { THREE = m; return m; })
      .catch(() => { THREE = null; return null; });
  }
  return threePromise;
}

/* ------------------------------- 팔레트 -------------------------------- */

/** 시대 키 아트별 색 — 하늘·안개·광원·실루엣 모양. */
const ART_PALETTE = {
  ancient: { sky: ['#06060b', '#221a14'], fog: '#100d0a', key: '#ffb066', rim: '#e9b678', sil: 'ridge', tint: '#08080a' },
  goryeo: { sky: ['#08070d', '#1d1a24'], fog: '#100e15', key: '#ffc07a', rim: '#cfa878', sil: 'pines', tint: '#08090c' },
  joseon: { sky: ['#07080c', '#221a12'], fog: '#110f0b', key: '#ffb877', rim: '#f0b466', sil: 'pines', tint: '#08090a' },
  'modern-post': { sky: ['#06090e', '#1a222c'], fog: '#0c1218', key: '#ffcf8f', rim: '#e6c68c', sil: 'town', tint: '#080b0f' },
  'modern-print': { sky: ['#080a0d', '#1d242a'], fog: '#0e1317', key: '#ffd8a0', rim: '#d9c096', sil: 'town', tint: '#0a0c0e' },
  'modern-factory': { sky: ['#08090d', '#1b2026'], fog: '#0d1116', key: '#ffbe7a', rim: '#d5b083', sil: 'factory', tint: '#090b0d' },
  'contemp-pc': { sky: ['#05070c', '#121b28'], fog: '#0a101a', key: '#9fd8ff', rim: '#8fc6e8', sil: 'city', tint: '#070a10' },
  'contemp-studio': { sky: ['#07080d', '#161a22'], fog: '#0b0f15', key: '#ffc98f', rim: '#a8c0d8', sil: 'city', tint: '#080a0e' },
  sci: { sky: ['#04070e', '#0f1e2e'], fog: '#07111b', key: '#63e6ff', rim: '#a6f0ff', sil: 'towers', tint: '#060b12' },
  fantasy: { sky: ['#07060f', '#1a1424'], fog: '#0e0b17', key: '#bd93ff', rim: '#c9a6ff', sil: 'ruins', tint: '#08070f' },
};

/** 하루의 다섯 구간 — 안개 농도·주변광·광원 세기. */
const PHASE = {
  dawn: { fog: '#14121d', amb: '#7c88ab', ambI: 0.62, keyMul: 0.85, particle: 1.0, lift: 0.35 },
  morning: { fog: '#151b22', amb: '#a2b4c6', ambI: 0.8, keyMul: 1.0, particle: 0.85, lift: 0.2 },
  noon: { fog: '#1a222b', amb: '#c0ccd8', ambI: 0.95, keyMul: 1.1, particle: 0.7, lift: 0.1 },
  dusk: { fog: '#1e1614', amb: '#b58a74', ambI: 0.68, keyMul: 1.05, particle: 0.95, lift: 0.3 },
  night: { fog: '#0a0b12', amb: '#6d7a96', ambI: 0.5, keyMul: 1.0, particle: 1.15, lift: 0.45 },
};

/** 장소 낱말 → 빛·안개·카메라 앵글. */
const PLACES = [
  { re: /눈보라|폭설|눈이|함박눈/, key: 'storm', light: 'lamp', fog: 1.5, pitch: 0.02, zoom: 2, pan: 0, sil: 0.9 },
  { re: /숯가마|화덕|아궁이|모닥불|횃불|불티/, key: 'kiln', light: 'fire', fog: 1.3, pitch: -0.02, zoom: 3, pan: -1, sil: 1.0 },
  { re: /창고|곳간|헛간|광|창/, key: 'store', light: 'lamp', fog: 1.15, pitch: -0.03, zoom: 4, pan: 1, sil: 1.1 },
  { re: /능선|산길|고개|숲|마루/, key: 'ridge', light: 'moon', fog: 0.85, pitch: 0.05, zoom: -4, pan: -2, sil: 0.8 },
  { re: /개울|물가|다리|강|냇가/, key: 'water', light: 'moon', fog: 1.0, pitch: 0.0, zoom: -1, pan: 2, sil: 0.75 },
  { re: /장터|시장|거리|골목|마당/, key: 'market', light: 'mixed', fog: 1.05, pitch: 0.01, zoom: 0, pan: 0, sil: 0.9 },
  { re: /인쇄|사무|상회|회사|공장|관공서/, key: 'office', light: 'fluorescent', fog: 0.95, pitch: -0.01, zoom: 2, pan: 1, sil: 1.0 },
  { re: /집|방|회관|국밥|여관|처마/, key: 'home', light: 'lamp', fog: 1.0, pitch: -0.01, zoom: 3, pan: 0, sil: 0.95 },
];
const PLACE_DEFAULT = { key: 'default', light: 'lamp', fog: 1, pitch: 0, zoom: 0, pan: 0, sil: 1 };

/** 광원 프리셋 — 색·세기·위치·거리. */
const LIGHTS = {
  lamp: { color: '#ffae66', intensity: 26, pos: [-11, -7, 9], distance: 60, flicker: 0.06 },
  fire: { color: '#ff8742', intensity: 34, pos: [-6, -10, 12], distance: 55, flicker: 0.28 },
  moon: { color: '#a8c6e8', intensity: 16, pos: [16, 24, -12], distance: 120, flicker: 0 },
  neon: { color: '#6ce4ff', intensity: 24, pos: [12, 8, 6], distance: 70, flicker: 0.04 },
  fluorescent: { color: '#dfe9f2', intensity: 22, pos: [0, 14, 8], distance: 90, flicker: 0.02 },
  mixed: { color: '#ffc98a', intensity: 20, pos: [-9, 4, 10], distance: 80, flicker: 0.05 },
};

/** 날씨 → 파티클 종류. */
const WEATHER_PARTICLE = {
  snow: 'snow', rain: 'rain', ember: 'ember', dust: 'dust',
  firefly: 'firefly', neon: 'neon', mist: 'mist', spark: 'spark', petal: 'petal',
};

const PARTICLE_STYLE = {
  snow: { color: '#e6f0ff', size: 5.2, count: 240, soft: 1.6, speed: 1.0, vel: [0.35, -3.4, 0], sway: 1.5, blink: 0, streak: 0, opacity: 0.9 },
  rain: { color: '#b9cde0', size: 7.5, count: 260, soft: 1.1, speed: 1.0, vel: [1.2, -46, 0], sway: 0.1, blink: 0, streak: 1, opacity: 0.55 },
  ember: { color: '#ff9a52', size: 3.6, count: 90, soft: 1.8, speed: 1.0, vel: [0.6, 3.4, 0], sway: 1.2, blink: 0.7, streak: 0, opacity: 0.95 },
  dust: { color: '#e8d8b4', size: 3.2, count: 150, soft: 1.9, speed: 1.0, vel: [0.25, -0.35, 0], sway: 1.8, blink: 0.25, streak: 0, opacity: 0.5 },
  firefly: { color: '#d6ff96', size: 4.6, count: 70, soft: 1.7, speed: 1.0, vel: [0.2, 0.5, 0], sway: 2.4, blink: 1, streak: 0, opacity: 0.9 },
  neon: { color: '#6ce4ff', size: 4.0, count: 110, soft: 1.7, speed: 1.0, vel: [0.2, 7.5, 0], sway: 0.6, blink: 0.5, streak: 0, opacity: 0.85 },
  mist: { color: '#cfd8e2', size: 22, count: 60, soft: 1.2, speed: 1.0, vel: [0.5, 0.15, 0], sway: 1.2, blink: 0, streak: 0, opacity: 0.13 },
  spark: { color: '#c8f4ff', size: 2.8, count: 90, soft: 1.5, speed: 1.0, vel: [1.4, 6.0, 0], sway: 0.9, blink: 0.6, streak: 0, opacity: 0.9 },
  petal: { color: '#ffbacc', size: 5.0, count: 90, soft: 1.5, speed: 1.0, vel: [1.0, -2.2, 0], sway: 2.6, blink: 0, streak: 0, opacity: 0.75 },
};

/** 단계별 별 밝기 — 한낮에는 거의 지우고 밤에만 또렷하다. */
const STAR_MUL = { night: 1, dusk: 0.72, dawn: 0.5, morning: 0.2, noon: 0.08 };

/** 적응 품질 — 느린 기기에서는 해상도와 갱신률을 함께 낮춘다. */
const Q_STEPS = [1, 0.85, 0.7, 0.58, 0.48, 0.4];
const Q_FPS = [30, 26, 24, 20, 16, 10];

/**
 * 기기 성격 — 손가락으로 끄는 화면(폰·태블릿)인가.
 *  · 폰은 화면이 작아 devicePixelRatio 가 3~4 라, 배율을 그대로 쓰면 캔버스 픽셀이 화면의 9~16배가 된다.
 *    같은 장면을 그려도 픽셀 수가 그만큼 늘어 프레임이 무너지므로 배율에 상한을 둔다.
 *  · 저전력(메모리 적은) 폰은 한 단계 더 낮춘다.
 */
const TOUCH = (() => {
  try {
    // 주 입력이 손가락인 기기(폰·태블릿). 터치스크린이 딸린 노트북은 마우스가 주 입력이라 여기 안 들어간다.
    const mq = window.matchMedia?.('(pointer: coarse)');
    if (mq) return mq.matches;
    return (navigator.maxTouchPoints || 0) > 0;
  } catch { return (navigator.maxTouchPoints || 0) > 0; }
})();
const LOW_POWER = TOUCH && (navigator.deviceMemory || 8) <= 3;
/** 캔버스 배율 상한 — 손가락 기기 1.5(저전력 1.25), 마우스 기기 2. */
const PIXEL_CAP = LOW_POWER ? 1.25 : TOUCH ? 1.5 : 2;
/** 둘러보는 동안 노리는 갱신률 — 화면이 손을 따라오는 속도가 곧 '렉'으로 느껴진다. */
const LOOK_FPS = 60;

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
/** 좌우는 끝이 없다 — 값을 접지 않고 계속 쌓아 360° 너머로도 돈다(sin·cos 이라 그대로 통한다). */
const MAX_PITCH = 75 * DEG;
/** tan() 계산에 쓰는 시선 한계 — 75°(1.309rad)보다 살짝 넉넉하게. */
const PITCH_TAN_MAX = 1.33;
/** 드래그 감도(rad/px) — 화면 폭 300px 한 번에 110°쯤 돈다(기존 0.0034의 1.88배). */
const DRAG_K = 0.0064;
const DRAG_K_PITCH = 0.72;
/** 관성 최고 속도(rad/s)와 감쇠 — 손을 떼면 시원하게 더 돌다가 0.5초 안에 잦아든다. */
const INERTIA_MAX = 7.4;
const INERTIA_MAX_P = 3.4;
const INERTIA_DAMP = 0.05;
/** 한 이벤트에서 이만큼(px) 넘게 튀면 멀티터치 잡음으로 보고 기준점을 다시 잡는다. */
const JUMP_PX = 220;
const CAM_Z = 96;
/** 둘러볼 때 카메라가 도는 중심 — 디오라마 상자 안쪽. */
const PIVOT_Z = -60;
const ORBIT_R = CAM_Z - PIVOT_Z;
const FOV = 46;

/* --- v14: 걸어 들어가기 · 줌 --- */
const WALK_X = 40;
const WALK_FWD = 66;
const WALK_BACK = 44;
const ZOOM_MIN = 0.6;
const ZOOM_MAX = 1.1;
const WALK_STEP = 26;
const WALK_SPEED = 74; // 월드 단위/초 (키를 누르고 있을 때)

/**
 * 배경 큐로라마 — 카메라가 도는 중심 둘레에 세우는 원통 조각.
 * 반지름이 카메라 궤도보다 커서, ±75° 어느 쪽을 봐도 판이 끊기지 않는다.
 */
/** 하늘 돔(닫힌 구) 반지름 — 카메라가 어디로 돌고 들어가도 그 안쪽에 있고, far 평면(900)보다 가깝다. */
const SKY_R = 520;
/**
 * 배경 층 — 모두 카메라 궤도 바깥을 360° 로 감싼다.
 * 가장 안쪽 실루엣(245)보다 카메라가 바깥으로 나가면 판이 뒤집혀 보이므로
 * updateCamera 가 SAFE_R 안으로 반경을 조여 준다(걸어 들어간 자리에서 뒤를 볼 때만 걸린다).
 */
const LAYERS = {
  far: { r: 350, h: 780, y: -30 },
  silFar: { r: 300, h: 300, y: -60 },
  mid: { r: 270, h: 620, y: -30 },
  silNear: { r: 245, h: 220, y: -55 },
  floor: { r: 1400, y: -70 },
};
/** 카메라가 벽면을 뚫지 않는 최대 반경(가장 안쪽 판 245에서 여유 5). */
const SAFE_R = 240;
/** 3D 입자가 흩날리는 상자 — 360° 어느 방위를 봐도 찼다. */
const PART_BOX = 380;
const PART_Z0 = -250;
const PART_DZ = 380;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
/** 각도를 -π..π 로 접는다 — 시험·표시용(계산은 감기지 않은 값을 쓴다). */
const wrapAngle = (a) => {
  const t = (a + Math.PI) % TAU;
  return (t < 0 ? t + TAU : t) - Math.PI;
};

/** 시드 난수 — 실루엣 모양이 매번 달라지지 않게. */
function seeded(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return (s >>> 0) / 4294967296;
  };
}

/* ------------------------- 실루엣(전경) 그리기 -------------------------- */

const SIL_W = 2048;
const SIL_H = 512;

/**
 * 손가락 기기의 무대 예산 — 한 픽셀을 여러 번 덧그리는 겹(overdraw)과 입자 수를 줄인다.
 *  · 겹친 반투명 판은 픽셀마다 블렌딩 비용이 들어, 폰 GPU 에서는 개수가 곧 프레임이다.
 *  · 눈에 띄는 차이 없이 줄일 수 있는 것만 줄인다(별·빛알·입자·원통 분할·텍스처 크기).
 */
const FX = {
  silW: TOUCH ? 1024 : SIL_W,
  floorSize: TOUCH ? 512 : 1024,
  lat: TOUCH ? 48 : 72,
  silSeg: TOUCH ? 36 : 56,
  mistSeg: TOUCH ? 40 : 64,
  sky: TOUCH ? [28, 18] : [40, 24],
  stars: TOUCH ? 300 : 560,
  particleMax: TOUCH ? 300 : 460,
  motes: TOUCH ? 9 : 16,
};

/**
 * 실루엣 판 — 원통 한 바퀴(360°)를 통째로 담은 한 장.
 *  · 능선은 정수 주기 사인의 합이라 왼쪽 끝과 오른쪽 끝이 같은 높이로 만난다.
 *  · 폭이 있는 도형은 반대편에까지 그려(좌·제자리·우) 경계에서 잘리지 않는다.
 *  · 뒤쪽(90°~180°)에도 볼 것이 남도록 큰 표적(큰 소나무·탑·문)을 방위를 고루 나눠 세운다.
 */
function silCanvas(kind, color, tintSeed = 7, hero = 5, width = SIL_W) {
  const W = width;
  const c = document.createElement('canvas');
  c.width = W; c.height = SIL_H;
  const g = c.getContext('2d');
  const rnd = seeded(31 + tintSeed * 17 + kind.length * 5);
  const base = SIL_H;
  g.fillStyle = color;
  g.strokeStyle = color;

  /** x 기준으로 그리는 도형 — 원통이 만나는 자리에서도 이어지게 반대편에 한 번 더. */
  const around = (x, fn) => { for (const dx of [-W, 0, W]) fn(x + dx); };

  /** 정수 주기 물결 — 캔버스 양 끝이 저절로 이어진다. */
  const wave = (yBase, amp, k1, k2, phase) => (x) => yBase
    + Math.sin((TAU * k1 * x) / W + phase) * amp * 0.55
    + Math.sin((TAU * k2 * x) / W + phase * 1.7) * amp * 0.3
    + Math.sin((TAU * (k2 * 2 + 1) * x) / W + phase * 2.3) * amp * 0.15;

  const ridge = (yBase, amp, step = 18, alpha = 1) => {
    const f = wave(yBase, amp, 2 + Math.floor(rnd() * 3), 6 + Math.floor(rnd() * 4), rnd() * TAU);
    g.save();
    g.globalAlpha = alpha;
    g.beginPath();
    g.moveTo(0, base);
    for (let x = 0; x <= W; x += step) g.lineTo(x, f(x));
    g.lineTo(W, base);
    g.closePath();
    g.fill();
    g.restore();
  };

  const pine = (x, h, w, alpha = 1) => around(x, (px) => {
    g.save();
    g.globalAlpha = alpha;
    g.fillRect(px - Math.max(1.5, w * 0.07), base - h * 0.34, Math.max(3, w * 0.14), h * 0.34);
    for (let i = 0; i < 3; i++) {
      const yy = base - h * (0.3 + i * 0.21);
      const ww = w * (1 - i * 0.24);
      g.beginPath();
      g.moveTo(px, yy - h * 0.44);
      g.lineTo(px + ww, yy);
      g.lineTo(px - ww, yy);
      g.closePath();
      g.fill();
    }
    g.restore();
  });

  const house = (x, w, h, alpha = 1, roof = 22) => around(x, (px) => {
    g.save();
    g.globalAlpha = alpha;
    g.fillRect(px, base - h, w, h);
    g.beginPath();
    g.moveTo(px - 8, base - h);
    g.lineTo(px + w / 2, base - h - roof);
    g.lineTo(px + w + 8, base - h);
    g.closePath();
    g.fill();
    g.restore();
  });

  const tower = (x, w, h, alpha = 1, tiers = 2) => around(x, (px) => {
    g.save();
    g.globalAlpha = alpha;
    g.fillRect(px, base - h, w, h);
    for (let i = 0; i < tiers; i++) {
      const yy = base - h * (0.52 + i * 0.24);
      g.fillRect(px - w * 0.5, yy, w * 2, Math.max(4, h * 0.035));
    }
    g.beginPath();
    g.moveTo(px - 10, base - h);
    g.lineTo(px + w / 2, base - h - 26);
    g.lineTo(px + w + 10, base - h);
    g.closePath();
    g.fill();
    g.restore();
  });

  const gate = (x, w, h, alpha = 1) => around(x, (px) => {
    g.save();
    g.globalAlpha = alpha;
    g.fillRect(px, base - h, Math.max(6, w * 0.16), h);
    g.fillRect(px + w - Math.max(6, w * 0.16), base - h, Math.max(6, w * 0.16), h);
    g.fillRect(px - w * 0.12, base - h * 0.95, w * 1.24, Math.max(6, h * 0.09));
    g.fillRect(px - w * 0.2, base - h * 1.02, w * 1.4, Math.max(5, h * 0.05));
    g.restore();
  });

  const ruin = (x, w, h, alpha = 1) => around(x, (px) => {
    g.save();
    g.globalAlpha = alpha;
    g.beginPath();
    g.moveTo(px, base);
    g.lineTo(px, base - h);
    g.lineTo(px + w * 0.4, base - h * (0.52 + rnd() * 0.3));
    g.lineTo(px + w, base - h * (0.32 + rnd() * 0.4));
    g.lineTo(px + w, base);
    g.closePath();
    g.fill();
    g.restore();
  });

  // 멀리 옅은 능선 한 겹 — 어느 방위를 봐도 지평선이 살아 있다.
  if (kind !== 'town' && kind !== 'factory' && kind !== 'city') ridge(base - 150, 54, 20, 0.55);
  ridge(base - 96, kind === 'ridge' ? 70 : 40, 16, 0.95);

  if (kind === 'pines' || kind === 'ridge') {
    for (let i = 0; i < 42; i++) pine(rnd() * W, 50 + rnd() * 120, 12 + rnd() * 16, 0.7 + rnd() * 0.3);
  } else if (kind === 'town' || kind === 'factory') {
    let x = 0;
    while (x < W) {
      house(x, 54 + rnd() * 90, 62 + rnd() * 110, 0.76 + rnd() * 0.2, 20 + rnd() * 18);
      if (kind === 'factory' && rnd() > 0.6) {
        const cx = x + 20 + rnd() * 40;
        const ch = 70 + rnd() * 70;
        around(cx, (px) => g.fillRect(px, base - 150 - ch, 12 + rnd() * 8, ch + 40));
      }
      x += 66 + rnd() * 92;
    }
    // 전깃줄 — 캔버스를 한 바퀴 도는 정수 주기 곡선이라 끝에서 끊기지 않는다.
    g.lineWidth = 2;
    g.save();
    g.globalAlpha = 0.7;
    for (const [yBase, amp, k] of [[base - 210, 26, 3], [base - 244, 18, 5]]) {
      const f = wave(yBase, amp, k, k * 2, rnd() * TAU);
      g.beginPath();
      for (let px = 0; px <= W; px += 12) (px ? g.lineTo : g.moveTo).call(g, px, f(px));
      g.stroke();
    }
    g.restore();
    g.lineWidth = 3;
    for (let i = 0; i < 9; i++) {
      const px = (i / 9) * W + rnd() * 40;
      around(px, (qx) => g.fillRect(qx - 2, base - 240 - rnd() * 20, 4, 150));
    }
  } else if (kind === 'city') {
    let x = 0;
    while (x < W) {
      const w = 42 + rnd() * 76;
      const h = 110 + rnd() * 210;
      around(x + w / 2, (px) => {
        g.fillRect(px - w / 2, base - h, w, h);
        g.save();
        g.globalAlpha = 0.45;
        for (let wy = base - h + 16; wy < base - 14; wy += 20) {
          for (let wx = px - w / 2 + 9; wx < px + w / 2 - 12; wx += 16) {
            if (rnd() > 0.55) g.fillRect(wx, wy, 5, 8);
          }
        }
        g.restore();
      });
      x += w + 8 + rnd() * 16;
    }
  } else if (kind === 'towers') {
    for (let i = 0; i < 14; i++) {
      const w = 22 + rnd() * 34;
      const h = 160 + rnd() * 240;
      tower((i / 14) * W + rnd() * 50, w, h, 0.82 + rnd() * 0.18, 1 + Math.floor(rnd() * 2));
    }
    g.lineWidth = 3;
    g.save();
    g.globalAlpha = 0.55;
    g.beginPath();
    g.ellipse(W / 2, base - 330, W / 2, 80, 0, Math.PI, Math.PI * 2);
    g.stroke();
    g.restore();
  } else if (kind === 'ruins') {
    for (let i = 0; i < 18; i++) ruin(rnd() * W, 34 + rnd() * 60, 80 + rnd() * 210, 0.8 + rnd() * 0.2);
  }

  // 큰 표적 — 방위를 고르게 나눠 세운다(뒤쪽도 단조롭지 않게).
  for (let i = 0; i < hero; i++) {
    const x = (i / hero + 0.07 + rnd() * 0.05) * W;
    const pick = kind === 'city' || kind === 'towers' ? 'tower'
      : kind === 'town' || kind === 'factory' ? 'gate'
        : kind === 'ruins' ? 'ruin' : 'pine';
    if (pick === 'tower') tower(x, 34 + rnd() * 22, 240 + rnd() * 120, 1, 3);
    else if (pick === 'gate') gate(x, 90 + rnd() * 40, 120 + rnd() * 40, 0.95);
    else if (pick === 'ruin') ruin(x, 70 + rnd() * 40, 220 + rnd() * 90, 1);
    else pine(x, 190 + rnd() * 80, 34 + rnd() * 18, 1);
  }

  return c;
}

function gradientCanvas(top, bottom, w = 8, h = 256, mid = null) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, top);
  if (mid) grd.addColorStop(mid.at, mid.color);
  grd.addColorStop(1, bottom);
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  return c;
}

/**
 * 바닥 안개 띠 — 벽면 아래쪽과 바닥이 만나는 자리를 덮는 세로 알파.
 * 위 가장자리를 물결지는 얼룩으로 지워 곧은 선으로 보이지 않게 한다(360° 이음새도 부드럽다).
 */
function mistCanvas() {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, 'rgba(255,255,255,0)');
  grd.addColorStop(0.42, 'rgba(255,255,255,0.26)');
  grd.addColorStop(0.74, 'rgba(255,255,255,0.66)');
  grd.addColorStop(1, 'rgba(255,255,255,0.94)');
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  const rnd = seeded(6060);
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 150; i++) {
    const x = rnd() * w;
    const y = h * (0.04 + rnd() * 0.46);
    const r = 18 + rnd() * 64;
    const a = 0.1 + rnd() * 0.22;
    for (const dx of [-w, 0, w]) {
      const rg = g.createRadialGradient(x + dx, y, 0, x + dx, y, r);
      rg.addColorStop(0, `rgba(0,0,0,${a})`);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg;
      g.fillRect(x + dx - r, y - r, r * 2, r * 2);
    }
  }
  g.globalCompositeOperation = 'source-over';
  return c;
}

/** 위는 투명, 아래로 갈수록 짙어지는 세로 알파 — 중경 레이어가 바닥에 붙어 보이게. */
function alphaRampCanvas() {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, 'rgba(255,255,255,0)');
  grd.addColorStop(0.32, 'rgba(255,255,255,0)');
  grd.addColorStop(0.62, 'rgba(255,255,255,0.42)');
  grd.addColorStop(1, 'rgba(255,255,255,0.92)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 4, 256);
  return c;
}

/**
 * 360° 닫힌 원통 메시 — 한 바퀴 어디로 돌아도 벽면이 끝나지 않는다.
 * 텍스처는 거울 반복(짝수 반복)이라 원통이 스스로 만나는 자리도 같은 화소로 이어진다.
 */
function wrapGeometry(radius, height, segments = 84) {
  return new THREE.CylinderGeometry(radius, radius, height, segments, 1, true, 0, TAU);
}

/** 위·아래 가장자리를 하늘·안개에 녹이는 세로 알파(그레이스케일 — three.js alphaMap 은 초록 채널을 읽는다). */
function edgeFadeCanvas(topFade = 0.16, bottomFade = 0.08) {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, '#000');
  grd.addColorStop(topFade, '#fff');
  grd.addColorStop(1 - bottomFade, '#fff');
  grd.addColorStop(1, '#000');
  g.fillStyle = grd;
  g.fillRect(0, 0, 4, 256);
  return c;
}

/**
 * 바닥 원반 색 — 발밑은 어둡고 먼 쪽은 안개빛으로 번진다.
 * 단색 판으로 보이거나 원판 끝이 선으로 드러나지 않게 하는 라디얼 그라데이션 + 큰 얼룩.
 */
function floorCanvas(size = 1024) {
  const s = size;
  const c = document.createElement('canvas');
  c.width = s; c.height = s;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grd.addColorStop(0, '#080a0e');
  grd.addColorStop(0.42, '#0a0c11');
  grd.addColorStop(0.78, '#141821');
  grd.addColorStop(1, '#1b202b');
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  const rnd = seeded(20261208);
  // 큰 얼룩 — 내려다볼 때 바닥이 넓은 판으로만 읽히지 않게(안개가 앉은 자리·달린 빛).
  for (let i = 0; i < 34; i++) {
    const x = rnd() * s;
    const y = rnd() * s;
    const r = 40 + rnd() * 190;
    const light = rnd() > 0.42;
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, light ? 'rgba(150,176,214,0.10)' : 'rgba(0,0,0,0.16)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // 고운 티끌 — 넓은 면의 계단 현상(banding)을 풀고 바닥을 '면'으로 읽히게.
  for (let i = 0; i < 14000; i++) {
    const light = rnd() > 0.52;
    g.fillStyle = light ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.05)';
    g.fillRect(rnd() * s, rnd() * s, 1 + rnd() * 1.6, 1 + rnd() * 1.6);
  }
  return c;
}

/** 별 하나 — 작은 코어와 옅은 헤일로. 별 Points 의 스프라이트로 쓴다. */
function starCanvas() {
  const s = 64;
  const c = document.createElement('canvas');
  c.width = s; c.height = s;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.16, 'rgba(255,255,255,0.92)');
  grd.addColorStop(0.44, 'rgba(255,255,255,0.16)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  return c;
}

/** 광원 글로우 — 가운데가 밝고 가장자리가 사라지는 원. */
function glowCanvas(color) {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s; c.height = s;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grd.addColorStop(0, `rgba(${color},0.95)`);
  grd.addColorStop(0.35, `rgba(${color},0.45)`);
  grd.addColorStop(1, `rgba(${color},0)`);
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  return c;
}

/* ------------------------------ 시점 조작 ------------------------------ */

const INTERACTIVE = 'button, a, input, select, textarea, label, [role="button"], [contenteditable], [data-secret-logo], .choice, .dialog, #activity, .sheet, .codex, .roll, #settings, .stage__panel';

/**
 * 드래그로 둘러보기 + 탭 세기(숨은 연출).
 *  · 무대(배경) 위에서만 동작하고, 버튼·대화창·선택지에서는 손대지 않는다.
 *  · 놓으면 관성으로 조금 더 돌다가 멈춘다. 두 번 톡 = 정면 복귀.
 *  · 같은 자리를 2.6초 안에 다섯 번 톡 → onSecret().
 */
class LookControls {
  constructor(surface, { onSecret, onTap, onReset, onZoom, onHold } = {}) {
    this.surface = surface;
    this.onSecret = onSecret || null;
    this.onTap = onTap || null;
    this.onReset = onReset || null;
    this.onZoom = onZoom || null;
    this.onHold = onHold || null;
    this.yaw = 0;
    this.pitch = 0;
    this.ty = 0;
    this.tp = 0;
    this.vy = 0;
    this.vp = 0;
    this.dragging = false;
    this.moved = false;
    this.start = null;
    this.startYaw = 0;
    this.startPitch = 0;
    this.lastMove = 0;
    this.draggedAt = -1e9;
    this.taps = [];
    this._lastTap = 0;
    this.keyEnabled = true;
    this.hold = { fwd: false, back: false, left: false, right: false };
    this._pointers = new Map();
    this._pinch = 0;
    this._down = this._down.bind(this);
    this._move = this._move.bind(this);
    this._up = this._up.bind(this);
    this._cancel = this._cancel.bind(this);
    this._wheel = this._wheel.bind(this);
    this._keydown = this._keydown.bind(this);
    this._keyup = this._keyup.bind(this);
    this._blur = () => this.releaseKeys();
    surface.addEventListener('pointerdown', this._down, { passive: true });
    // 이동·해제는 한 번만 걸어 두고 상태로 가른다 — 손가락이 오갈 때 리스너가 겹치거나
    // 남아서 기준점이 어긋나는 일이 없다(핀치 ↔ 드래그 전환 튐 방지).
    window.addEventListener('pointermove', this._move, { passive: true });
    window.addEventListener('pointerup', this._up, { passive: true });
    window.addEventListener('pointercancel', this._cancel, { passive: true });
    // 휠·핀치 = 줌, W A S D · 방향키 = 이동. 무대 위에서만 듣는다.
    surface.addEventListener('wheel', this._wheel, { passive: false });
    window.addEventListener('keydown', this._keydown);
    window.addEventListener('keyup', this._keyup);
    window.addEventListener('blur', this._blur);
  }

  _isInteractive(target) {
    return !!(target && target.closest && target.closest(INTERACTIVE));
  }

  /* ------------------------------ 이동 · 줌 ------------------------------ */

  /** 휠 — 한 칸에 12%씩. 너무 빠르게 튀지 않게 지수로 눌러 준다. */
  _wheel(e) {
    if (!this.onZoom) return;
    if (this._isInteractive(e.target)) return;
    e.preventDefault();
    const f = Math.exp(clamp(e.deltaY, -90, 90) * 0.0016);
    this.onZoom(clamp(f, 0.86, 1.16));
  }

  _pinchDist() {
    const pts = [...this._pointers.values()];
    if (pts.length < 2) return 0;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }

  _keydown(e) {
    if (!this.keyEnabled) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
    const dir = KEY_MOVE[e.key];
    if (dir) {
      if (e.key.startsWith('Arrow')) e.preventDefault();
      if (!this.hold[dir]) {
        this.hold[dir] = true;
        this.onHold?.(dir, true);
      }
      return;
    }
    if (e.key === '+' || e.key === '=') { e.preventDefault(); this.onZoom?.(0.9); return; }
    if (e.key === '-' || e.key === '_') { e.preventDefault(); this.onZoom?.(1.1); return; }
    if (e.key === 'Home' || e.key === '0') { e.preventDefault(); this.recenter(); }
  }

  _keyup(e) {
    const dir = KEY_MOVE[e.key];
    if (!dir) return;
    if (this.hold[dir]) {
      this.hold[dir] = false;
      this.onHold?.(dir, false);
    }
  }

  releaseKeys() {
    for (const dir of Object.keys(this.hold)) {
      if (this.hold[dir]) { this.hold[dir] = false; this.onHold?.(dir, false); }
    }
  }

  /** 정면 복귀 — 시선만 되돌린다(이동·줌은 부르는 쪽이 함께 되돌린다). */
  recenter() {
    this.ty = 0; this.tp = 0; this.vy = 0; this.vp = 0;
    this.taps.length = 0;
    this._lastTap = 0;
    clearTimeout(this._resetTimer);
    this.onReset?.();
  }

  /* ------------------------------ 시점 끌기 ------------------------------ */

  _down(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this._isInteractive(e.target) && this._pointers.size === 0) return;
    this._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this._pointers.size >= 2) {
      // 두 손가락 = 핀치 줌. 끌던 시점과 관성은 접는다(손가락이 바뀔 때 시점이 홱 도는 걸 막는다).
      this._pinch = this._pinchDist();
      this._endDrag();
      return;
    }
    if (this._isInteractive(e.target)) return;
    if (this.start) return; // 이미 다른 손가락이 그리고 있다
    this.start = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
    this.startYaw = this.ty;
    this.startPitch = this.tp;
    this.moved = false;
    this.dragging = false;
    this.vy = 0; this.vp = 0;
  }

  /** 끌기를 접는다 — 관성·표시 클래스도 함께 지운다. */
  _endDrag() {
    this.start = null;
    this.moved = false;
    this.dragging = false;
    this.vy = 0;
    this.vp = 0;
    this.surface.classList.remove('is-looking');
  }

  /** 핀치가 끝나 손가락 하나가 남았을 때 — 그 자리에서 바로 다시 끌 수 있게 기준만 새로 잡는다. */
  _rearmDrag() {
    if (this.start || this._pointers.size !== 1) return;
    const [id, p] = [...this._pointers.entries()][0];
    this.start = { x: p.x, y: p.y, t: performance.now(), id };
    this.startYaw = this.ty;
    this.startPitch = this.tp;
    this.moved = false;
    this.dragging = false;
    this.vy = 0;
    this.vp = 0;
  }

  _move(e) {
    const p = this._pointers.get(e.pointerId);
    if (!p) return;
    // 한 이벤트에서 좌표가 크게 튀면(멀티터치 합성·브라우저 보정) 시점이 홱 돌지 않게 기준을 다시 잡는다.
    if (this.start && e.pointerId === this.start.id
      && Math.hypot(e.clientX - p.x, e.clientY - p.y) > JUMP_PX) {
      this.start.x = e.clientX;
      this.start.y = e.clientY;
      this.startYaw = this.ty;
      this.startPitch = this.tp;
      this.vy = 0; this.vp = 0;
    }
    p.x = e.clientX;
    p.y = e.clientY;
    if (this._pointers.size >= 2) {
      const d = this._pinchDist();
      if (this._pinch > 8 && d > 8) this.onZoom?.(clamp(this._pinch / d, 0.94, 1.06));
      this._pinch = d;
      return;
    }
    if (!this.start || e.pointerId !== this.start.id) return;
    const dx = e.clientX - this.start.x;
    const dy = e.clientY - this.start.y;
    if (!this.moved) {
      if (Math.abs(dx) + Math.abs(dy) < 10) return;
      this.moved = true;
      this.dragging = true;
      this.startYaw = this.ty;
      this.startPitch = this.tp;
      this.surface.classList.add('is-looking');
    }
    const prev = this.ty;
    const prevP = this.tp;
    // 좌우는 끝을 두지 않는다 — 360° 를 넘겨 계속 돈다.
    this.ty = this.startYaw + dx * DRAG_K;
    this.tp = clamp(this.startPitch - dy * DRAG_K * DRAG_K_PITCH, -MAX_PITCH, MAX_PITCH);
    const now = performance.now();
    const dt = Math.max(8, now - (this.lastMove || now - 16));
    this.vy = clamp(((this.ty - prev) / dt) * 1000 * 0.55, -INERTIA_MAX, INERTIA_MAX);
    this.vp = clamp(((this.tp - prevP) / dt) * 1000 * 0.55, -INERTIA_MAX_P, INERTIA_MAX_P);
    this.lastMove = now;
  }

  _up(e) {
    if (e && e.pointerId != null) this._pointers.delete(e.pointerId);
    if (this._pointers.size < 2) this._pinch = 0;
    if (!this.start || (e && e.pointerId !== this.start.id)) {
      // 핀치가 끝나 손가락 하나가 남았으면 그 자리에서 다시 끌 수 있게 한다(기준을 새로 잡으므로 튐 없음).
      this._rearmDrag();
      return;
    }
    const held = performance.now() - this.start.t;
    const wasDrag = this.moved;
    this.start = null;
    this.moved = false;
    if (wasDrag) {
      this.dragging = false;
      this.draggedAt = performance.now();
      this.surface.classList.remove('is-looking');
      return;
    }
    if (held > 380) return;
    const now = performance.now();
    const gap = now - this._lastTap;
    this._lastTap = now;
    this.taps.push(now);
    this.taps = this.taps.filter((t) => now - t < 2600);
    this.onTap?.(e?.clientX || 0, e?.clientY || 0);
    if (this.taps.length >= 5) {
      // 다섯 번 연속 톡 — 숨은 연출. 이때는 정면 복귀를 하지 않는다.
      this.taps.length = 0;
      this._lastTap = 0;
      clearTimeout(this._resetTimer);
      this.onSecret?.();
      return;
    }
    // 두 번 톡 — 조금 기다렸다가 정면으로 돌린다(다섯 번 톡과 겹치지 않게).
    if (gap < 360) {
      clearTimeout(this._resetTimer);
      this._resetTimer = setTimeout(() => {
        if (!this.taps.length) return;
        this.recenter();
      }, 320);
    }
  }

  _cancel(e) {
    if (e && e.pointerId != null) this._pointers.delete(e.pointerId);
    this._pinch = 0;
    this._endDrag();
  }

  /** 방금 드래그였는가 — 드래그 끝의 click 이 대사 넘김으로 새지 않게. */
  consumedDrag() {
    return performance.now() - this.draggedAt < 420;
  }

  /**
   * 지금 시점을 옮기는 중인가 — 끌기·관성·걷기(키·버튼).
   *  · 이동 중에는 프레임을 촘촘히 그려야 손이 화면에 붙어 보인다(아이들 땐 느리게 돌려 발열을 줄인다).
   *  · 관성은 눈에 보이게 도는 동안만 — 잦아든 뒤에도 오래 '이동 중'으로 두면
   *    중경 판이 돌아오지 않는다.
   */
  looking() {
    return this.dragging
      || Math.abs(this.vy) > 0.08 || Math.abs(this.vp) > 0.08
      || this.hold.fwd || this.hold.back || this.hold.left || this.hold.right;
  }

  update(dt) {
    if (!this.dragging) {
      // 관성 — 좌우는 감지 않고 계속 돌고(360°), 상하는 ±75°에서 멈춘다.
      this.ty += this.vy * dt;
      this.tp = clamp(this.tp + this.vp * dt, -MAX_PITCH, MAX_PITCH);
      const damp = Math.pow(INERTIA_DAMP, dt);
      this.vy *= damp;
      this.vp *= damp;
      if (Math.abs(this.vy) < 0.0012) this.vy = 0;
      if (Math.abs(this.vp) < 0.0012) this.vp = 0;
    }
    const ease = 1 - Math.exp(-11 * dt);
    this.yaw = lerp(this.yaw, this.ty, ease);
    this.pitch = lerp(this.pitch, this.tp, ease);
  }

  dispose() {
    clearTimeout(this._resetTimer);
    this.releaseKeys();
    this.surface.removeEventListener('pointerdown', this._down);
    this.surface.removeEventListener('wheel', this._wheel);
    window.removeEventListener('pointermove', this._move);
    window.removeEventListener('pointerup', this._up);
    window.removeEventListener('pointercancel', this._cancel);
    window.removeEventListener('keydown', this._keydown);
    window.removeEventListener('keyup', this._keyup);
    window.removeEventListener('blur', this._blur);
    this._cancel();
  }
}

/** WASD · 방향키 → 이동 방향. */
const KEY_MOVE = {
  w: 'fwd', W: 'fwd', ArrowUp: 'fwd',
  s: 'back', S: 'back', ArrowDown: 'back',
  a: 'left', A: 'left', ArrowLeft: 'left',
  d: 'right', D: 'right', ArrowRight: 'right',
};


/* ------------------------------- 디오라마 ------------------------------- */

export class Diorama {
  constructor({ canvas, surface, mode = 'play', onFallback = null, onSecret = null, onTap = null, onLook = null }) {
    this.canvas = canvas;
    this.surface = surface;
    this.mode = mode;
    this.aspect = 1;
    this.width = 1;
    this.height = 1;
    this.onFallback = onFallback;
    this.ready = false;
    this.disabled = false;
    this.frames = 0;
    this.fps = 0;
    this.frameMs = 16;
    this.slowSince = 0;
    this.degraded = 0;
    this.qIndex = 0;
    this.software = false;
    this._lastDegrade = 0;
    this.time = 0;
    this.artKey = 'joseon';
    this.visualEra = 'joseon';
    this.phase = 'night';
    this.weather = 'snow';
    this.sceneText = '';
    this.turn = 1;
    this.aura = 0;
    this.auraOn = false;
    // v13 — 3D 단서 핫스팟 · 줌인 조사 · 손전등
    this.clues = [];
    this.scan = null;
    this.torch = null;
    this.scanDim = 0;
    this.pivot = new THREE.Vector3(0, 0, -60);
    this.radius = 152;
    // v14 — 걸어 들어가기 · 줌 · 키를 누르고 있는 동안의 이동
    this.basePivot = new THREE.Vector3(0, 0, PIVOT_Z);
    this.walk = new THREE.Vector3();
    this.walkT = new THREE.Vector3();
    this.zoom = 1;
    this.zoomT = 1;
    this.hold = { fwd: 0, back: 0, left: 0, right: 0 };
    this.probe = null;
    this.pulseAmt = 0;
    this.focusAmt = 0;
    this.focusOn = false;
    this.mood = this.moodFor();
    this.textures = new Map();
    this.maxFps = mode === 'title' ? 30 : 30;
    this.reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
    this._raf = 0;
    this._last = 0;
    this._acc = 0;
    this._visible = true;
    this.build();
    this.look = new LookControls(surface, {
      onSecret: () => onSecret?.(),
      onTap: (x, y) => onTap?.(x, y),
      onReset: () => { this.resetWalk(); this.flashHint(); },
      onZoom: (f) => this.zoomBy(f),
      onHold: (dir, on) => this.holdBy(dir, on),
    });
    this.onLookChange = onLook;
    this.contextLost = false;
    this._bindResize();
    this.resize();
    this.start();
  }

  /* --- 화면 크기 · 방향 전환 --- */

  /**
   * 캔버스 배율 — 화면 배율에 기기 상한(PIXEL_CAP)을 씌우고 품질 단계를 곱한다.
   * 폰에서 배율을 그대로 쓰면(3~4배) 캔버스 픽셀이 화면의 9~16배가 되어,
   * 같은 장면을 그려도 프레임이 무너지고 손가락을 따라오지 못한다.
   */
  pixelRatio() {
    const dpr = Math.min(window.devicePixelRatio || 1, PIXEL_CAP);
    return Math.max(0.5, dpr * Q_STEPS[this.qIndex]);
  }

  /**
   * 창 크기·회전·주소창 접힘까지 한 곳에서 받는다.
   *  · 회전 직후엔 레이아웃이 늦게 앉는 기기가 있어 한 번 더 잰다.
   *  · 캔버스 크기·카메라 종횡비를 함께 고쳐 화면이 납작해지거나 늘어나지 않는다.
   */
  _bindResize() {
    if (this._onResize) return;
    this._onResize = () => {
      clearTimeout(this._resizeTimer);
      clearTimeout(this._resizeTimer2);
      this._resizeTimer = setTimeout(() => this.resize(), 60);
      this._resizeTimer2 = setTimeout(() => this.resize(), 320);
    };
    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', this._onResize);
    try { window.visualViewport?.addEventListener('resize', this._onResize); } catch { /* noop */ }
  }

  _unbindResize() {
    if (!this._onResize) return;
    clearTimeout(this._resizeTimer);
    clearTimeout(this._resizeTimer2);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('orientationchange', this._onResize);
    try { window.visualViewport?.removeEventListener('resize', this._onResize); } catch { /* noop */ }
    this._onResize = null;
  }

  /* --- 장면 → 분위기 --- */
  moodFor() {
    const pal = ART_PALETTE[this.artKey] || ART_PALETTE.joseon;
    const ph = PHASE[this.phase] || PHASE.night;
    const place = PLACES.find((p) => p.re.test(this.sceneText || '')) || PLACE_DEFAULT;
    const light = LIGHTS[place.light] || LIGHTS.lamp;
    const particle = WEATHER_PARTICLE[this.weather] || 'dust';
    return {
      pal, ph, place, light,
      fogColor: new THREE.Color(pal.fog).lerp(new THREE.Color(pal.sky[1]), 0.5).lerp(new THREE.Color(ph.fog), 0.45).getHex(),
      // 월드 단위(카메라 96 거리)에 맞춘 안개 농도 — 너무 짙으면 원경이 지워진다.
      fogDensity: 0.0009 * place.fog * (this.weather === 'mist' ? 1.45 : 1) * (this.weather === 'snow' ? 1.2 : 1),
      ambColor: new THREE.Color(ph.amb),
      ambIntensity: ph.ambI * (this.weather === 'snow' ? 1.12 : 1),
      keyColor: new THREE.Color(light.color),
      keyIntensity: light.intensity * ph.keyMul,
      keyPos: new THREE.Vector3(light.pos[0], light.pos[1], light.pos[2]),
      keyDistance: light.distance,
      flicker: light.flicker,
      particle,
      particleMul: ph.particle * (this.weather === 'snow' ? 1.25 : 1),
      pitch: place.pitch,
      zoom: place.zoom,
      panYaw: (place.pan * Math.PI) / 180,
      sil: place.sil,
      sky: [new THREE.Color(pal.sky[0]).lerp(new THREE.Color(ph.fog), 0.25), new THREE.Color(pal.sky[1]).lerp(new THREE.Color(ph.fog), 0.3)],
      rim: new THREE.Color(pal.rim),
      glow: new THREE.Color(pal.key),
    };
  }

  /* --- 씬 구성 --- */
  build() {
    const canvas = this.canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas, antialias: false, alpha: false, powerPreference: 'low-power', stencil: false, depth: true,
    });
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.setClearColor(0x07080a, 1);
    this.renderer.autoClear = true;
    // 소프트웨어 렌더(헤드리스·저사양)면 처음부터 낮은 품질로 시작한다.
    try {
      const gl = this.renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const name = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      this.software = /swiftshader|software|llvmpipe|basic render|mesa offscreen/i.test(name);
    } catch { this.software = false; }
    if (this.software) { this.qIndex = Q_STEPS.length - 1; this.maxFps = 6; }    if (this.renderer.outputColorSpace !== undefined && THREE.SRGBColorSpace) {
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    }

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x0a0b12, 0.012);
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 1, 900);
    this.camera.rotation.order = 'YXZ';
    this.camera.position.set(0, 0, CAM_Z);

    this.ambient = new THREE.AmbientLight(0x8090a8, Number(this.mood?.ambIntensity ?? 0.6));
    this.scene.add(this.ambient);

    this.keyLight = new THREE.PointLight(0xffb066, 20, 80, 2);
    this.keyLight.position.set(-10, -6, 10);
    this.scene.add(this.keyLight);

    this.auraLightA = new THREE.PointLight(0xffd27a, 0, 120, 2);
    this.auraLightA.position.set(-18, 16, -6);
    this.auraLightB = new THREE.PointLight(0x8be3ff, 0, 120, 2);
    this.auraLightB.position.set(20, 10, -10);
    this.scene.add(this.auraLightA, this.auraLightB);


    this.root = new THREE.Group();
    this.scene.add(this.root);

    // 소프트웨어 렌더에서는 원통 분할과 겹치는 중경 판을 줄여 프레임을 지킨다.
    const lat = this.software ? 36 : FX.lat;
    // 하늘 — 닫힌 구(돔). 위로 73°·아래로 73°까지 기울여도 천정·천저가 비지 않는다.
    //  색은 paintSky() 가 천정→지평선 그라데이션으로 칠한다(재질 색은 흰색 — 곱해도 그대로).
    this.skyMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, depthWrite: false, side: THREE.BackSide });
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(SKY_R, this.software ? 24 : FX.sky[0], this.software ? 16 : FX.sky[1]),
      this.skyMat,
    );
    this.sky.renderOrder = 0;
    this.root.add(this.sky);

    // 원경 — 키 아트를 원통에 감아 좌우로 넓게 펼친다.
    const artMat = () => new THREE.MeshBasicMaterial({
      transparent: true, depthWrite: false, opacity: 1, side: THREE.BackSide, fog: true,
    });
    this.farMat = artMat();
    this.farMat.color.setRGB(1.22, 1.2, 1.18);
    this.farMat.alphaMap = new THREE.CanvasTexture(edgeFadeCanvas(0.2, 0.22));
    this.far = new THREE.Mesh(wrapGeometry(LAYERS.far.r, LAYERS.far.h, lat), this.farMat);
    this.far.position.y = LAYERS.far.y;
    this.far.renderOrder = 1;
    this.root.add(this.far);

    // 전경 실루엣 두 겹 — 화면을 꽉 덮는 판이라 픽셀마다 광원 계산을 하는 재질은 폰 GPU 에서 비싸다.
    //  실루엣은 거의 검정이라 조명을 받아도 눈에 띄는 차이가 없으므로, 조명 없는 재질로 바꿔
    //  같은 그림을 훨씬 싼 값에 그린다(분위기 색은 applyMood 가 옅게 섞어 준다).
    const silMat = (color, opacity) => new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, depthWrite: false, side: THREE.BackSide, fog: true,
    });
    this.silFarMat = silMat(0x05060a, 0.95);
    this.silFar = new THREE.Mesh(wrapGeometry(LAYERS.silFar.r, LAYERS.silFar.h, this.software ? 28 : FX.silSeg), this.silFarMat);
    this.silFar.position.y = LAYERS.silFar.y;
    this.silFar.renderOrder = 2;
    if (this.software) this.silFar.visible = false;
    this.root.add(this.silFar);

    // 중경 — 같은 그림의 흐린 판.
    const ramp = new THREE.CanvasTexture(alphaRampCanvas());
    this.rampTex = ramp;
    this.midMat = artMat();
    this.midMat.alphaMap = new THREE.CanvasTexture(edgeFadeCanvas(0.34, 0.28));
    this.midMat.opacity = 0.5;
    this.mid = new THREE.Mesh(wrapGeometry(LAYERS.mid.r, LAYERS.mid.h, lat), this.midMat);
    this.mid.position.y = LAYERS.mid.y;
    this.mid.renderOrder = 3;
    // 소프트웨어 렌더·저사양: 겹치는 흐린 판은 접는다(원경은 그대로 보인다).
    if (this.software) this.mid.visible = false;
    this.root.add(this.mid);

    this.silNearMat = silMat(0x030407, 0.86);
    this.silNear = new THREE.Mesh(wrapGeometry(LAYERS.silNear.r, LAYERS.silNear.h, this.software ? 28 : FX.silSeg), this.silNearMat);
    this.silNear.position.y = LAYERS.silNear.y;
    this.silNear.renderOrder = 4;
    this.root.add(this.silNear);

    // 바닥 안개 — 원경 벽면의 아랫단과 바닥이 만나는 자리를 안개로 덮는다(360° 모두).
    const mistTex = new THREE.CanvasTexture(mistCanvas());
    mistTex.colorSpace = THREE.SRGBColorSpace;
    mistTex.minFilter = THREE.LinearFilter;
    mistTex.generateMipmaps = false;
    this.mistMat = new THREE.MeshBasicMaterial({
      map: mistTex, color: 0x9aa8c0, transparent: true, opacity: 0.55,
      depthWrite: false, side: THREE.BackSide, fog: false,
    });
    // 바닥에 깔리는 띠 — 지평선 아래(−24°~−6°)만 덮어 가운데 그림을 흐리지 않는다.
    this.mist = new THREE.Mesh(new THREE.CylinderGeometry(320, 320, 130, this.software ? 24 : FX.mistSeg, 1, true), this.mistMat);
    this.mist.position.y = -98;
    this.mist.renderOrder = 1.5;
    // 소프트웨어 렌더에서는 화면의 아래 3분의 1을 덮는 반투명 띠가 비싸다 — 접는다.
    if (this.software) this.mist.visible = false;
    this.root.add(this.mist);

    // 바닥 — 발밑에서 원경까지 깔리는 받침. (조명 계산을 아끼려 기본 재질)
    const floorTex = new THREE.CanvasTexture(floorCanvas(this.software ? 512 : FX.floorSize));
    floorTex.colorSpace = THREE.SRGBColorSpace;
    this.floorMat = new THREE.MeshBasicMaterial({ map: floorTex, fog: true });
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(LAYERS.floor.r, 64), this.floorMat);
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.set(0, LAYERS.floor.y, 0);
    this.root.add(this.floor);

    // 광원 글로우
    this.glowTex = new THREE.CanvasTexture(glowCanvas('255,200,140'));
    this.glowTex.colorSpace = THREE.SRGBColorSpace;
    this.glowMat = new THREE.SpriteMaterial({
      map: this.glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.85, fog: false,
    });
    this.glow = new THREE.Sprite(this.glowMat);
    this.glow.scale.set(46, 46, 1);
    this.glow.position.set(-10, -5, 12);
    this.root.add(this.glow);
    // 손전등 — 어두운 장면에서 화면을 비추는 불빛(3D 스포트라이트).
    this.torch = new THREE.PointLight(0xfff0cf, 0, 130, 1.6);
    this.torch.position.set(0, 0, 20);
    this.scene.add(this.torch);
    this.torchGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      opacity: 0, fog: false, color: 0xfff2d8,
    }));
    this.torchGlow.scale.setScalar(34);
    this.root.add(this.torchGlow);

    // 바닥에 번지는 등불 빛 — 크게 내려다볼 때 바닥이 '빈 판'으로 보이지 않게.
    this.floorGlowMat = new THREE.MeshBasicMaterial({
      map: this.glowTex, color: 0xffb066, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, opacity: 0.14, fog: true,
    });
    this.floorGlow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.floorGlowMat);
    this.floorGlow.rotation.x = -Math.PI / 2;
    this.floorGlow.position.set(0, LAYERS.floor.y + 0.6, -46);
    this.floorGlow.scale.set(380, 380, 1);
    this.floorGlow.renderOrder = 5;
    this.root.add(this.floorGlow);

    this.particles = null;
    this.buildStars();
    this.buildMotes();
    this.buildParticles();
    this.layout();
  }

  /**
   * 360° 전 방위에 떠 있는 빛알 · 먼 광원 포인트.
   *  · 카메라 궤도(반경 ≈ 240) 바깥에 두어 시선을 어디로 돌려도 앞을 지나지 않는다.
   *  · 아주 천천히 떠오르며 숨 쉰다 — 뒤를 돌아봐도 공간이 빈 판처럼 보이지 않는다.
   */
  buildMotes() {
    if (this.motes) {
      this.root.remove(this.motes);
      this.motes.traverse?.((o) => { o.material?.dispose?.(); });
      this.motes = null;
    }
    if (!this.glowTex) return;
    const n = this.software ? 6 : FX.motes;
    const rnd = seeded(9182 + (this.artKey?.length || 3));
    const grp = new THREE.Group();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + (rnd() - 0.5) * 0.55;
      const r = 254 + rnd() * 62;
      const y = -44 + rnd() * 118;
      const mat = new THREE.SpriteMaterial({
        map: this.glowTex, transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, opacity: 0.14 + rnd() * 0.16, fog: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.position.set(Math.sin(a) * r, y, Math.cos(a) * r);
      sp.scale.setScalar(24 + rnd() * 46);
      sp.renderOrder = 5;
      sp.userData = {
        y0: y, phase: rnd() * TAU, amp: 1.4 + rnd() * 3.6, spd: 0.2 + rnd() * 0.26,
        base: mat.opacity, warm: i % 3 !== 2,
      };
      grp.add(sp);
    }
    this.motes = grp;
    this.root.add(grp);
  }

  /* --- 별 — 위로 크게 올려다볼 때 하늘 돔이 빈 판이 되지 않게 --- */
  buildStars() {
    const n = this.software ? 200 : FX.stars;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3);
    const size = new Float32Array(n);
    const rnd = seeded(20261208);
    for (let i = 0; i < n; i++) {
      // 천정(θ=0)에서 지평선 바로 위(θ≈80°)까지, 방위는 고르게.
      const th = Math.acos(1 - rnd() * 0.82);
      const ph = rnd() * Math.PI * 2;
      const r = SKY_R - 44;
      pos[i * 3] = r * Math.sin(th) * Math.cos(ph);
      pos[i * 3 + 1] = r * Math.cos(th);
      pos[i * 3 + 2] = r * Math.sin(th) * Math.sin(ph);
      // 드물게 큰 별, 대부분은 티끌만 한 별.
      size[i] = 2.2 + Math.pow(rnd(), 3) * 6.2;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    // 기존 파티클과 같은 방식(gl_PointSize 를 거리로 나누기) — 470 거리에서도 화면에 몇 px 로 맺힌다.
    this.starMat = new THREE.ShaderMaterial({
      uniforms: {
        uOpacity: { value: 0.95 * (STAR_MUL[this.phase] ?? 0.6) },
        uColor: { value: new THREE.Color(0xdfe8ff) },
        uMap: { value: new THREE.CanvasTexture(starCanvas()) },
      },
      vertexShader: `
        attribute float aSize;
        varying float vTw;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * (620.0 / max(1.0, -mv.z));
          vTw = 1.0;
        }`,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform sampler2D uMap;
        varying float vTw;
        void main() {
          float a = texture2D(uMap, gl_PointCoord).a;
          gl_FragColor = vec4(uColor, a * uOpacity * vTw);
        }`,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
    });
    this.stars = new THREE.Points(geo, this.starMat);
    this.stars.frustumCulled = false;
    this.stars.renderOrder = 0;
    this.root.add(this.stars);
  }

  /* --- 파티클 --- */
  buildParticles() {
    const kind = this.mood?.particle || 'dust';
    const style = PARTICLE_STYLE[kind] || PARTICLE_STYLE.dust;
    const soft = this.software ? 0.62 : 1;
    // 360° 를 도는 카메라 어느 쪽을 봐도 눈·먼지가 날린다 — 상자도 360° 공간 전체를 덮는다.
    const count = Math.round(clamp(style.count * (this.software ? 1 : 1.35) * (this.mood?.particleMul || 1) * soft, 26, FX.particleMax));
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
   	const vel = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const phase = new Float32Array(count);
    const sway = new Float32Array(count);
    const blink = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * PART_BOX;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 150;
      pos[i * 3 + 2] = PART_Z0 + Math.random() * PART_DZ;
      const jitter = 0.55 + Math.random() * 0.9;
      vel[i * 3] = style.vel[0] * jitter;
      vel[i * 3 + 1] = style.vel[1] * jitter;
      vel[i * 3 + 2] = style.vel[2] * jitter;
      size[i] = style.size * (0.5 + Math.random() * 1.1);
      phase[i] = Math.random() * Math.PI * 2;
      sway[i] = style.sway * (0.4 + Math.random());
      blink[i] = style.blink;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aVel', new THREE.BufferAttribute(vel, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    geo.setAttribute('aSway', new THREE.BufferAttribute(sway, 1));
    geo.setAttribute('aBlink', new THREE.BufferAttribute(blink, 1));

    this.pMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(style.color) },
        uOpacity: { value: style.opacity * (this.reduce ? 0.7 : 1) },
        uSoft: { value: style.soft },
        uStreak: { value: style.streak },
        uAura: { value: 0 },
      },
      vertexShader: `
        uniform float uTime;
        attribute vec3 aVel;
        attribute float aSize;
        attribute float aPhase;
        attribute float aSway;
        attribute float aBlink;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          float t = uTime;
          p += aVel * t;
          p.x += sin(t * 0.7 + aPhase) * aSway * 6.0;
          p.z += cos(t * 0.45 + aPhase) * aSway * 2.0;
          p.y = mod(p.y + 72.0, 150.0) - 72.0;
          p.x = mod(p.x + ${(PART_BOX / 2).toFixed(1)}, ${PART_BOX.toFixed(1)}) - ${(PART_BOX / 2).toFixed(1)};
          p.z = mod(p.z - (${PART_Z0.toFixed(1)}), ${PART_DZ.toFixed(1)}) + (${PART_Z0.toFixed(1)});
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * (300.0 / max(1.0, -mv.z));
          float blink = mix(1.0, 0.35 + 0.65 * (0.5 + 0.5 * sin(t * 1.7 + aPhase)), aBlink);
          vAlpha = blink;
        }`,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform float uSoft;
        uniform float uStreak;
        uniform float uAura;
        varying float vAlpha;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float r = length(d) * 2.0;
          float a = pow(smoothstep(1.0, 0.0, r), uSoft);
          if (uStreak > 0.5) {
            a = smoothstep(1.0, 0.0, abs(d.x) * 7.0) * smoothstep(1.0, 0.15, abs(d.y) * 1.9);
          }
          vec3 col = mix(uColor, vec3(1.0, 0.85, 0.55), uAura * 0.75);
          gl_FragColor = vec4(col, a * uOpacity * vAlpha);
        }`,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geo, this.pMat);
    this.points.frustumCulled = false;
    // 소프트웨어 렌더에서는 3D 입자를 접는다(2D 근경 입자가 이미 있다).
    if (this.software) this.points.visible = false;
    this.root.add(this.points);
  }

  /* --- 배치 --- */
  viewAt(z) {
    const dist = this.camera.position.z - z;
    const h = 2 * Math.tan((FOV * Math.PI) / 360) * dist;
    return { h, w: h * this.aspect };
  }

  coverAt(z, texAspect, over = 1.06) {
    const v = this.viewAt(z);
    const viewAspect = v.w / v.h;
    let w;
    let h;
    // cover — 그림이 화면을 빈틈없이 덮도록 큰 쪽을 기준으로 맞춘다.
    if (texAspect > viewAspect) { h = v.h; w = v.h * texAspect; } else { w = v.w; h = v.w / texAspect; }
    return { w: w * over, h: h * over };
  }

  layout() {
    if (!this.renderer) return;
    // 배경은 원통 조각(wrapGeometry)이라 화면 크기·시야각이 바뀌어도 다시 깔 필요가 없다.
    // 그림의 크기·반복은 useTexture → fitLayer 가 맡는다.
  }

  resize() {
    if (!this.renderer || this.disabled) return;
    const rect = this.surface.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || window.innerWidth));
    const h = Math.max(1, Math.round(rect.height || window.innerHeight));
    // 화면이 접혀 크기가 0 이 된 순간은 건너뛰다 — 0 으로 잡았다가 풀리면 비율이 깨진다.
    if (w < 2 || h < 2) return;
    this.width = w; this.height = h;
    this.aspect = w / h;
    this._surfRect = { left: rect.left, top: rect.top, width: w, height: h };
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.setSize(w, h, false);
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
    this.layout();
    if (!this.contextLost) this.renderOnce();
  }

  /* --- 상태 반영 --- */
  setEra(visualEra, artKey) {
    const key = ART_PALETTE[artKey] ? artKey : this.artKey;
    const changed = key !== this.artKey || visualEra !== this.visualEra;
    this.visualEra = visualEra || this.visualEra;
    this.artKey = key;
    if (changed) {
      this.mood = this.moodFor();
      this.paintSky();
      this.buildSilhouette(true);
    }
    this.applyMood();
  }

  setPhase(phase) {
    if (!PHASE[phase] || phase === this.phase) return;
    this.phase = phase;
    this.mood = this.moodFor();
    this.applyMood();
    this.paintSky();
  }

  setWeather(kind) {
    const next = WEATHER_PARTICLE[kind] ? kind : 'dust';
    if (next === this.weather && this.points) return;
    this.weather = next;
    this.mood = this.moodFor();
    this.rebuildParticles();
    this.applyMood();
  }

  setScene({ text, turn } = {}) {
    const nextText = text || '';
    const placeChanged = (PLACES.find((p) => p.re.test(nextText)) || PLACE_DEFAULT).key
      !== (PLACES.find((p) => p.re.test(this.sceneText || '')) || PLACE_DEFAULT).key;
    this.sceneText = nextText;
    this.turn = turn || 1;
    this.mood = this.moodFor();
    this.applyMood();
    if (placeChanged) this.buildSilhouette(false);
  }

  setArt(url) {
    if (!url || url === this.artUrl) return;
    this.artUrl = url;
    const hit = this.textures.get(url);
    if (hit) { this.useTexture(hit); return; }
    const loader = new THREE.TextureLoader();
    loader.load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearFilter;
        tex.generateMipmaps = false;
        tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
        this.textures.set(url, tex);
        if (this.artUrl === url) this.useTexture(tex);
      },
      undefined,
      () => { /* 그림이 없어도 하늘·실루엣만으로 무대는 선다 */ },
    );
  }

  useTexture(tex) {
    this.farTex = tex;
    this.farMat.map = tex;
    this.farMat.needsUpdate = true;
    this.fitLayer(this.far, this.farMat, LAYERS.far, tex);
    // 중경은 같은 그림을 흐리게 — 초점이 나간 앞쪽 판처럼 보여야 복제처럼 보이지 않는다.
    const blur = this.blurFrom(tex.image);
    if (blur) {
      this._midTex?.dispose?.();
      this._midTex = blur;
      this.midMat.map = blur;
      this.midMat.needsUpdate = true;
      this.fitLayer(this.mid, this.midMat, LAYERS.mid, blur, tex, 1.75);
    }
    this.layout();
    this.renderOnce();
  }

  /**
   * 그림을 원통에 감을 때의 크기 — 화면이 보는 각도 안에서 예전과 같은 크기로 보이도록
   * 높이를 맞추고, 그림의 가로세로비가 유지되도록 좌우 반복 횟수를 정한다.
   * (거울 반복이라 이음매가 눈에 띄지 않고, 빈 구멍도 생기지 않는다)
   */
  fitLayer(mesh, mat, layer, tex, aspectSrc, boost = 1) {
    if (!mesh || !tex) return;
    const src = aspectSrc || tex;
    const w = src.image?.width || 16;
    const h = src.image?.height || 9;
    const aspect = clamp(w / h, 0.2, 4);
    const dist = layer.r + CAM_Z;
    const H0 = 2 * Math.tan((FOV * Math.PI) / 360) * dist * 1.04 * boost;
    const arc = layer.r * TAU;
    // 360° 를 도는 동안 그림이 몇 번 반복되는지 — 거울 반복은 짝수여야
    // 원통이 스스로 만나는 자리(좌우 끝)가 같은 화소로 이어져 이음매가 보이지 않는다.
    const ideal = arc / Math.max(0.05, H0 * aspect);
    const rep = Math.max(2, Math.round(ideal / 2) * 2);
    // 반복을 정수로 맞추면 그림의 가로세로비가 조금 어긋나므로 높이로 되돌린다(왜곡 0).
    const H = clamp(arc / (rep * aspect), H0 * 0.7, H0 * 1.3);
    mesh.scale.set(1, H / layer.h, 1);
    mesh.position.y = layer.y;
    mesh.userData.rep = rep;
    mesh.userData.height = H;
    tex.wrapS = THREE.MirroredRepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(rep, 1);
    tex.offset.set(0, 0);
    tex.needsUpdate = true;
    mat.needsUpdate = true;
  }

  /** 그림을 작게 줄여 흐리게 구운 텍스처 — 중경(보케)용. */
  blurFrom(img) {
    if (!img || !img.width) return null;
    try {
      const w = 200;
      const h = Math.max(2, Math.round((w * img.height) / img.width));
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d');
      if (!g) return null;
      g.filter = 'blur(9px)';
      g.drawImage(img, -12, -12, w + 24, h + 24);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.minFilter = THREE.LinearFilter;
      t.generateMipmaps = false;
      return t;
    } catch {
      return null;
    }
  }

  paintSky() {
    const m = this.mood || this.moodFor();
    const key = `${m.sky[0].getHexString()}-${m.sky[1].getHexString()}-${m.glow.getHexString()}`;
    if (this._skyKey === key) return;
    this._skyKey = key;
    // 지평선에 엄은 빛 한 줄 — 하늘과 안개、바닥이 만나는 경계가 평면으로 보이지 않게.
    const horizon = new THREE.Color().copy(m.sky[1]).lerp(m.glow, 0.3).getStyle();
    const canvas = gradientCanvas(
      `#${m.sky[0].getHexString()}`, `#${m.sky[1].getHexString()}`, 8, 256,
      { at: 0.485, color: horizon },
    );
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this._skyTex?.dispose?.();
    this._skyTex = tex;
    this.skyMat.map = tex;
    this.skyMat.needsUpdate = true;
  }

  buildSilhouette(force) {
    const pal = ART_PALETTE[this.artKey] || ART_PALETTE.joseon;
    const kind = pal.sil;
    const seed = this.artKey.length + (this.mood?.place?.key?.length || 3);
    if (!force && this._silKind === `${kind}${seed}`) return;
    this._silKind = `${kind}${seed}`;
    const far = new THREE.CanvasTexture(silCanvas(kind, `#${(pal.tint || '#07080a').replace('#', '')}`, seed, 6, this.software ? 1024 : FX.silW));
    far.colorSpace = THREE.SRGBColorSpace;
    const near = new THREE.CanvasTexture(silCanvas(kind, '#04050a', seed + 5, 4, this.software ? 1024 : FX.silW));
    near.colorSpace = THREE.SRGBColorSpace;
    for (const t of [far, near]) {
      t.minFilter = THREE.LinearFilter;
      t.generateMipmaps = false;
      // 한 장이 원통 360° 를 그대로 감는다(반복 없음 = 이음매 없음).
      t.wrapS = THREE.ClampToEdgeWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      t.repeat.set(1, 1);
      t.offset.set(0, 0);
    }
    for (const mesh of [this.silFar, this.silNear]) {
      if (mesh.material.map) mesh.material.map.dispose();
    }
    this.silFarMat.map = far;
    this.silFarMat.needsUpdate = true;
    this.silNearMat.map = near;
    this.silNearMat.needsUpdate = true;
    this.silFarBase = new THREE.Color(pal.tint || '#07080a').multiplyScalar(0.85);
    this.silNearBase = new THREE.Color(0x03040a);
    this.silFarMat.color.copy(this.silFarBase);
    this.silNearMat.color.copy(this.silNearBase);
  }

  rebuildParticles() {
    if (!this.points) return;
    this.root.remove(this.points);
    this.points.geometry.dispose();
    this.pMat.dispose();
    this.buildParticles();
    this.renderOnce();
  }

  applyMood() {
    if (!this.renderer) return;
    const m = this.mood;
    if (!m) return;
    this.scene.fog.color.setHex(m.fogColor);
    this.scene.fog.density = m.fogDensity;
    this.ambient.color.copy(m.ambColor);
    this.ambient.intensity = m.ambIntensity;
    this.keyLight.color.copy(m.keyColor);
    this.keyLight.intensity = m.keyIntensity;
    this.keyLight.position.copy(m.keyPos);
    this.keyLight.distance = m.keyDistance;
    this.glowMat.color.copy(m.glow);
    this.glow.position.copy(m.keyPos);
    this.glow.scale.setScalar(clamp(m.keyDistance * 0.7, 24, 70));
    // 실루엣은 조명을 받지 않는 판이라, 광원 반사 대신 분위기 색을 아주 옅게 섞어 준다.
    if (this.silFarBase) this.silFarMat.color.copy(this.silFarBase).lerp(m.rim, 0.05);
    if (this.silNearBase) this.silNearMat.color.copy(this.silNearBase).lerp(m.rim, 0.03);
    this.floorGlowMat?.color.copy(m.glow);
    // 바닥 안개·떠 있는 빛알도 장면 색을 따라간다.
    if (this.mistMat) this.mistMat.color.setHex(m.fogColor).lerp(m.rim, 0.22);
    if (this.motes) {
      for (const sp of this.motes.children) {
        sp.material.color.copy(sp.userData.warm ? m.glow : m.rim).multiplyScalar(sp.userData.warm ? 1 : 0.8);
      }
    }
    if (this.starMat) this.starMat.uniforms.uOpacity.value = 0.95 * (STAR_MUL[this.phase] ?? 0.6);
    if (this.pMat) this.pMat.uniforms.uTime.value = Math.min(600, this.time);
    this.renderOnce();
  }

  /* --- 연출 --- */

  /** 단서·소지품 획득, 인터랙션 성공 — 빛이 크게 한 번 숨쉰다. */
  pulse(kind = 'gain') {
    if (this.disabled) return;
    this.pulseAmt = kind === 'fail' ? -1 : 1;
    this.pulseTone = kind === 'fail' ? new THREE.Color(0xff5a3c) : new THREE.Color(0xffd08a);
    this.renderOnce();
  }

  /** 선택지 고를 때 — 카메라가 살짝 다가간다. */
  focus(on) {
    this.focusOn = !!on;
  }

  /** 숨은 연출 — 하늘과 등불이 금빛·오로라로 물든다. */
  secretAura(on) {
    this.auraOn = !!on;
    if (on) {
      this.auraLightsOn = true;
      this.renderOnce();
    }
  }

  /** 두 번 탭 복귀 — 안내를 잠깐 보여 준다. */
  flashHint() {
    if (!this.surface) return;
    this.surface.classList.add('is-recentred');
    clearTimeout(this._hintTimer);
    this._hintTimer = setTimeout(() => this.surface.classList.remove('is-recentred'), 900);
  }

  /* ------------------------- v14: 직접 걷고 당겨 보기 ------------------------- */

  /** 이동·줌 목표만 제자리로(시선은 따로). */
  resetWalk() {
    this.walkT.set(0, 0, 0);
    this.zoomT = 1;
  }

  /** 시선 방향 기준으로 목표 지점을 옮긴다. */
  nudge(dx, dz) {
    this.walkT.x = clamp(this.walkT.x + dx, -WALK_X, WALK_X);
    this.walkT.z = clamp(this.walkT.z + dz, -WALK_FWD, WALK_BACK);
  }

  /** 한 걸음 · 줌 · 정면 복귀 — 버튼과 키가 같이 쓴다. */
  steer(dir, times = 1) {
    const s = Math.sin(this.look?.yaw || 0);
    const c = Math.cos(this.look?.yaw || 0);
    const k = WALK_STEP * times;
    if (dir === 'fwd') this.nudge(-s * k, -c * k);
    else if (dir === 'back') this.nudge(s * k, c * k);
    else if (dir === 'left') this.nudge(-c * k, s * k);
    else if (dir === 'right') this.nudge(c * k, -s * k);
    else if (dir === 'in') this.zoomBy(0.88);
    else if (dir === 'out') this.zoomBy(1.14);
    else if (dir === 'home') this.recenter();
    this.renderOnce();
    return this.pose();
  }

  /** 키를 누르고 있는 동안 계속 걷기. */
  holdBy(dir, on) {
    if (dir in this.hold) this.hold[dir] = !!on;
  }

  /**
   * 줌 배율만 바꾼다(그리기는 루프가 다음 프레임에 맡는다).
   *  · 핑치·휠은 이벤트마다 불리므로, 여기서 바로 그리면 한 프레임에 두 번 그리게 된다.
   */
  zoomBy(f) {
    this.zoomT = clamp(this.zoomT * (Number(f) || 1), ZOOM_MIN, ZOOM_MAX);
    return this.zoomT;
  }

  /** 정면 복귀 — 시선·이동·줌을 모두 제자리로. */
  recenter() {
    this.resetWalk();
    this.look?.recenter?.();
    this.renderOnce();
  }

  /** 지금 서 있는 자리 — 시험·디버그용. */
  pose() {
    return {
      walk: { x: +this.walkT.x.toFixed(1), z: +this.walkT.z.toFixed(1) },
      zoom: +this.zoomT.toFixed(3),
      yaw: +wrapAngle(this.look?.yaw || 0).toFixed(3),
      yawRaw: +(this.look?.yaw || 0).toFixed(3),
      pitch: +(this.look?.pitch || 0).toFixed(3),
    };
  }

  /**
   * 지금 중심·시선에서 카메라가 갈 수 있는 최대 반경 — 벽면(SAFE_R)을 뚫지 않는 선.
   * 중심이 이미 안쪽에 있으므로 |o + d·r| = SAFE_R 의 양의 근이 답이다.
   */
  radiusRoom(o, yaw, cp) {
    const dx = Math.sin(yaw) * cp;
    const dz = Math.cos(yaw) * cp;
    const a = Math.max(1e-4, dx * dx + dz * dz);
    const b = o.x * dx + o.z * dz;
    const c = o.x * o.x + o.z * o.z - SAFE_R * SAFE_R;
    const disc = b * b - a * c;
    if (disc <= 0) return c > 0 ? 30 : ORBIT_R * 4;
    return (-b + Math.sqrt(disc)) / a;
  }

  /* --- 루프 --- */
  renderOnce() {
    if (!this.renderer || this.disabled) return;
    try {
      this.updateCamera(0);
      this.renderer.render(this.scene, this.camera);
    } catch (e) {
      this.lastError = String(e && e.message ? e.message : e);
      this.fail();
    }
  }

  updateCamera(dt) {
    const m = this.mood || this.moodFor();
    const t = this.time;
    const step = dt || 0.016;
    // 걸어 들어가기 — 시선 방향을 따라 피벗이 움직인다.
    const walkEase = 1 - Math.exp(-6.5 * step);
    this.walk.lerp(this.walkT, walkEase);
    this.zoom = lerp(this.zoom, this.zoomT, 1 - Math.exp(-7 * step));
    if (this.hold.fwd || this.hold.back || this.hold.left || this.hold.right) {
      const sp = WALK_SPEED * step;
      const s = Math.sin(this.look.yaw);
      const c = Math.cos(this.look.yaw);
      let dx = 0;
      let dz = 0;
      if (this.hold.fwd) { dx -= s * sp; dz -= c * sp; }
      if (this.hold.back) { dx += s * sp; dz += c * sp; }
      if (this.hold.left) { dx -= c * sp; dz += s * sp; }
      if (this.hold.right) { dx += c * sp; dz -= s * sp; }
      this.nudge(dx, dz);
    }
    const idleYaw = this.reduce ? 0 : Math.sin(t * 0.11) * 0.012 + Math.sin(t * 0.043) * 0.007;
    const idlePitch = this.reduce ? 0 : Math.cos(t * 0.09) * 0.006;
    const turnPan = ((this.turn % 5) - 2) * 0.006;
    // 좌우는 360° — 끝에서 멈추지 않는다. 상하는 ±75°.
    const yaw = this.look.yaw + m.panYaw + idleYaw + turnPan;
    const pitchBase = m.pitch + this.focusAmt * -0.02;
    const pitch = clamp(this.look.pitch + pitchBase + idlePitch, -MAX_PITCH, MAX_PITCH);
    // 디오라마 가운데를 중심으로 카메라가 돈다 — 원경은 거의 제자리, 근경은 크게 흔들린다.
    const zoom = m.zoom + this.focusAmt * -10 + Math.max(0, this.pulseAmt) * -1.6;
    // 단서 조사 중에는 그 좌표를 중심으로 — 부드럽게 이동하고, 닫으면 제자리로.
    //  (매 프레임 새 벡터를 만들면 끄는 동안 GC 가 끼어든다 — 하나를 돌려 쓴다)
    if (!this._pivotWant) this._pivotWant = new THREE.Vector3();
    const wantPivot = this._pivotWant;
    if (this.probe) wantPivot.copy(this.probe.pos);
    else wantPivot.set(this.basePivot.x + this.walk.x, this.basePivot.y + this.walk.y, this.basePivot.z + this.walk.z);
    const cp0 = Math.cos(pitch);
    let wantR = this.probe ? 62 : ORBIT_R * this.zoom - zoom;
    // 걸어 들어간 자리에서 뒤를 돌아도 가장 안쪽 벽면(245)을 뚫지 않게 반경을 조여 준다.
    if (!this.probe) wantR = Math.min(wantR, Math.max(30, this.radiusRoom(wantPivot, yaw, cp0)));
    // 조사 중에는 카메라 앞을 가로막는 바닥·근경 판을 걷어 낸다.
    const probing = !!this.probe;
    if (this.floor) this.floor.visible = !probing;
    if (this.floorGlow) this.floorGlow.visible = !probing;
    if (this.silNear) this.silNear.visible = !probing;
    if (this.mid) this.mid.visible = !probing && !this.software && (this.midDim ?? 0.5) > 0.04;
    const k = 1 - Math.exp(-(dt || 0.016) * 4.2);
    this.pivot.lerp(wantPivot, k);    this.radius = lerp(this.radius, wantR, k);
    const r = this.radius;
    const cp = Math.cos(pitch);
    const drift = this.reduce ? 0 : Math.sin(t * 0.23) * 0.5;
    // 고개를 들고 내리는 것은 카메라가 날아오르는 게 아니라 '시선을 들어 올리는' 것에 가깝게.
    this.camera.position.set(
      this.pivot.x + Math.sin(yaw) * r * cp + drift,
      this.pivot.y + (this.reduce ? 0 : Math.cos(t * 0.19) * 0.35),
      this.pivot.z + Math.cos(yaw) * r * cp,
    );
    if (!this._lookAt) this._lookAt = new THREE.Vector3();
    this._lookAt.set(this.pivot.x, this.pivot.y + Math.tan(clamp(pitch, -PITCH_TAN_MAX, PITCH_TAN_MAX)) * r * cp, this.pivot.z);
    this.camera.lookAt(this._lookAt);
    this.camera.rotation.z = this.reduce ? 0 : Math.sin(t * 0.07) * 0.004;
    // 시점이 실제로 움직였을 때만 알린다(매 프레임 호출하면 힌트가 계속 지워진다).
    const moved = Math.abs(this.look.yaw - (this._emitYaw || 0)) > 0.004
      || Math.abs(this.look.pitch - (this._emitPitch || 0)) > 0.004;
    if (moved) {
      this._emitYaw = this.look.yaw;
      this._emitPitch = this.look.pitch;
      this.onLookChange?.(this.look.yaw, this.look.pitch);
    }
  }

  step(dt) {
    const m = this.mood || this.moodFor();
    this.time += dt;
    // 매 프레임 기준값으로 되돌린 뒤 연출을 얹는다(오로라·펄스 잔상이 남지 않게).
    this.scene.fog.color.setHex(m.fogColor);
    this.scene.fog.density = m.fogDensity;
    this.ambient.color.copy(m.ambColor);
    this.ambient.intensity = m.ambIntensity;
    this.keyLight.color.copy(m.keyColor);
    this.look.update(dt);
    // 둘러보는 동안에는 화면을 통째로 덮는 반투명 중경 판을 걷어 한 픽셀을 덧그리는 겹을 줄인다.
    //  손을 떼면 다시 어려온다 — 초점이 잠깐 풀렸다 돌아오는 정도로만 보인다.
    if (this.mid && !this.software) {
      const want = this.probe || !this.look?.looking?.() ? 0.5 : 0;
      this.midDim = lerp(this.midDim ?? 0.5, want, 1 - Math.exp(-10 * dt));
      this.midMat.opacity = this.midDim;
    }
    this.focusAmt = lerp(this.focusAmt, this.focusOn ? 1 : 0, 1 - Math.exp(-3.2 * dt));
    this.pulseAmt = this.pulseAmt * Math.pow(0.02, dt);

    // 광원 숨결
    const flick = m.flicker ? (1 + Math.sin(this.time * 9.3) * m.flicker * 0.4 + (Math.random() - 0.5) * m.flicker) : 1;
    this.keyLight.intensity = m.keyIntensity * flick * (1 + Math.max(0, this.pulseAmt) * 2.4);
    if (this.pulseAmt < -0.02) this.keyLight.color.copy(this.pulseTone || m.keyColor);
    this.glowMat.opacity = clamp(0.55 * flick + Math.max(0, this.pulseAmt) * 0.8, 0, 1.6);

    // 숨은 연출 — 오로라
    this.aura = lerp(this.aura, this.auraOn ? 1 : 0, 1 - Math.exp(-2.4 * dt));
    this.auraLightA.intensity = this.aura * 90;
    this.auraLightB.intensity = this.aura * 70;
    if (this.aura > 0.01) {
      this.scene.fog.color.lerp(new THREE.Color(0x2a2038), this.aura * 0.5);
      this.scene.fog.density = m.fogDensity * (1 - this.aura * 0.35);
      this.ambient.color.lerp(new THREE.Color(0xffe6b0), this.aura * 0.6);
    }
    this.pMat.uniforms.uAura.value = this.aura;
    if (this.pMat) this.pMat.uniforms.uTime.value = Math.min(600, this.time);

    // 떠 있는 빛알 — 천천히 오르내리고 숨 쉰다.
    if (this.motes && !this.reduce) {
      for (const sp of this.motes.children) {
        const u = sp.userData;
        sp.position.y = u.y0 + Math.sin(this.time * u.spd + u.phase) * u.amp;
        sp.material.opacity = u.base * (0.7 + 0.3 * Math.sin(this.time * u.spd * 2.3 + u.phase));
      }
    }

    // 손전등 — 켜져 있으면 주변광과 안개를 눌러 어둡게 만들고, 불빛 자리만 밝힌다.
    this.scanDim = lerp(this.scanDim, this.scan ? 1 : 0, 1 - Math.exp(-3.4 * dt));
    if (this.scanDim > 0.01) {
      this.ambient.intensity *= 1 - 0.72 * this.scanDim;
      this.keyLight.intensity *= 1 - 0.6 * this.scanDim;
      this.scene.fog.color.multiplyScalar(1 - 0.35 * this.scanDim);
      this.torch.intensity = 70 * this.scanDim * (0.92 + Math.sin(this.time * 11) * 0.08);
      this.torchGlow.material.opacity = 0.42 * this.scanDim;
    } else if (this.torch) {
      this.torch.intensity = 0;
      this.torchGlow.material.opacity = 0;
    }

    // 단서 핫스팟 — 은은하게 숨 쉰다.
    for (const c of this.clues) {
      if (!c.sprite) continue;
      const pulse = 0.62 + 0.38 * Math.sin(this.time * 2.1 + (c.phase || 0));
      c.sprite.material.opacity = c.found ? 0 : 0.55 * pulse;
      c.sprite.scale.setScalar(5.4 + pulse * 1.8);
    }

    this.updateCamera(dt);
  }

  /**
   * 지금 목표 갱신률(fps) — 프레임 페이싱.
   *  · 평소에는 maxFps(기본 30)로 천천히 돌려 발열·배터리를 아낀다.
   *  · 손으로 시점을 옮기는 동안은 화면이 손을 따라오는 속도가 곧 '렉'이라 60fps 를 노린다.
   *    목표를 올려도 기기가 못 그리면 그만큼만 그린다(그리는 데 걸리는 시간이 먼저다) —
   *    실제로 늘어나는 것은 '쓸 수 있는 프레임을 버리지 않는 것'뿐이다.
   *    품질이 바닥까지 내려간 기기(20fps 이하로 판단된 곳)에서만 올리지 않는다.
   */
  fpsTarget() {
    if (this.maxFps >= 24 && this.look?.looking?.()) return Math.max(this.maxFps, LOOK_FPS);
    return this.maxFps;
  }

  loop(now) {
    if (this.disabled) return;
    this._raf = requestAnimationFrame(this.loopBound);
    if (!this._last) this._last = now;
    const dt = Math.min(0.05, (now - this._last) / 1000);
    this._last = now;
    this._acc = Math.min(this._acc + dt, 1);
    const stepMs = 1000 / this.fpsTarget();
    // 1ms 여유 — 60fps 목표에서 16.67 대 16.6 의 부동소수 오차로 한 프레임을 거르지 않게.
    if (this._acc * 1000 < stepMs - 1) return;
    const step = this._acc;
    this._acc = 0;
    const t0 = performance.now();
    try {
      this.step(step);
      this.renderer.render(this.scene, this.camera);
    } catch (e) {
      this.fail(e);
      return;
    }
    const cost = performance.now() - t0;
    this.frameMs = this.frameMs * 0.85 + Math.min(60, cost) * 0.15;
    this.frames++;
    this._rendered = (this._rendered || 0) + 1;
    if (now - (this._fpsAt || 0) > 1000) {
      this.fps = Math.round((this.frames * 1000) / Math.max(1, now - (this._fpsAt || now)));
      this.frames = 0;
      this._fpsAt = now;
      // 실제 프레임 간격이 목표보다 크게 벌어지면(소프트웨어 렌더·저사양) 스스로 품질을 낮춘다.
      const gap = now - (this._prevFrameAt || now);
      this._prevFrameAt = now;
      if (gap > (1000 / this.maxFps) * 1.9 && this._rendered > 20) this.degrade();
    }
  }

  /**
   * 바깥(2D 무대)이 잰 실제 fps 를 알려 준다 — 낮은 상태가 이어질 때만 품질을 낮춘다.
   */
  noteFps(fps) {
    if (this.disabled) return;
    if (!Number.isFinite(fps) || fps <= 0) return;
    // 최저 품질에서는 조금 느린 것으로 3D 를 접지 않는다 — 정말 느릴 때만.
    const floor = this.qIndex >= Q_STEPS.length - 1 ? 20 : 34;
    if (fps >= floor) { this.slowStreak = 0; this._slowSince = 0; return; }
    this.slowStreak = (this.slowStreak || 0) + 1;
    // 언제부터 느렸는지 — 회전·리사이즈·탭 전환처럼 잠깐 멈추는 순간은 3D 를 접을 이유가 아니다.
    if (!this._slowSince) this._slowSince = performance.now();
    if (this.slowStreak < 2) return;
    this.degrade();
  }

  /** 한 단계 품질을 낮춘다. 바닥까지 내려가도 오래 느리면 3D 를 접는다. */
  degrade() {
    if (this.disabled) return;
    const now = performance.now();
    if (now - this._lastDegrade < 900) return;
    this._lastDegrade = now;
    if (this.qIndex >= Q_STEPS.length - 1) {
      // 바닥 품질에서도 4초 넘게 계속 느리고, 3D 한 프레임 자체가 무거울 때만 2D 로 돌아간다.
      //  (다른 작업으로 메인 스레드가 바쁜 경우는 3D 탓이 아니다 — frameMs 로 가른다)
      const heavy = (this.frameMs || 0) > 50;
      if ((this.slowStreak || 0) >= 10 && now - (this._slowSince || now) > 4000 && heavy) this.fail();
      return;
    }
    this.slowStreak = 0;
    this._slowSince = 0;
    this.qIndex += 1;
    this.maxFps = Q_FPS[this.qIndex];
    try {
      this.renderer.setPixelRatio(this.pixelRatio());
      this.renderer.setSize(this.width, this.height, false);
    } catch { /* noop */ }
  }

  /** 화면 캡처·시험용 — 품질을 직접 지정한다(0 = 최고). */
  setQuality(index = 0) {
    const i = clamp(Number(index) || 0, 0, Q_STEPS.length - 1);
    this.qIndex = i;
    this.maxFps = Q_FPS[i];
    try {
      this.renderer.setPixelRatio(this.pixelRatio());
      this.renderer.setSize(this.width, this.height, false);
    } catch { /* noop */ }
    this.renderOnce();
  }

  /* --------------------- v13: 단서 핫스팟 · 줌인 조사 · 손전등 --------------------- */

  glowSprite(color, size = 6) {
    const mat = new THREE.SpriteMaterial({
      map: this.glowTex, color, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, opacity: 0.5, fog: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.scale.setScalar(size);
    return sp;
  }

  /** 이 장면의 단서 핫스팟을 3D 공간에 세운다. */
  setClues(list = []) {
    for (const c of this.clues) {
      this.root.remove(c.sprite);
      c.sprite.material?.dispose?.();
    }
    this.clues = [];
    if (!this.renderer) return;
    (list || []).forEach((c, i) => {
      const core = c.kind !== 'look';
      const sp = this.glowSprite(core ? 0xffd98a : 0x9fd8ff, core ? 6 : 4.4);
      sp.position.set(c.at[0], c.at[1], c.at[2]);
      sp.renderOrder = 6;
      this.root.add(sp);
      this.clues.push({ id: c.id, at: c.at, kind: c.kind || 'core', sprite: sp, phase: i * 2.1, found: false });
    });
    this.renderOnce();
  }

  /** 단서 하나를 조사 — 카메라가 그 좌표로 다가간다. */
  probeTo(id) {
    const c = this.clues.find((x) => x.id === id);
    if (!c) return false;
    this.probe = { id, pos: c.sprite.position.clone() };
    return true;
  }

  releaseProbe() {
    this.probe = null;
  }

  markClueFound(id) {
    const c = this.clues.find((x) => x.id === id);
    if (c) { c.found = true; c.sprite.material.opacity = 0; c.sprite.visible = false; }
  }

  /** 월드 좌표 → 무대 안 CSS 픽셀. */
  projectPoint(v3) {
    if (!this.camera || !this.surface) return null;
    const p = v3.clone().project(this.camera);
    if (p.z > 1) return null;
    const rect = this.surfaceRect();
    if (!rect) return null;
    return { x: (p.x * 0.5 + 0.5) * rect.width, y: (-p.y * 0.5 + 0.5) * rect.height, w: rect.width, h: rect.height };
  }

  /** 무대 영역 — 화면 크기가 바뀔 때만 잰다(포인터 이벤트마다 재면 layout 강제). */
  surfaceRect() {
    if (this._surfRect) return this._surfRect;
    const r = this.surface?.getBoundingClientRect?.();
    if (!r || r.width < 2) return null;
    this._surfRect = { left: r.left, top: r.top, width: r.width, height: r.height };
    return this._surfRect;
  }

  clueScreen(id) {
    const c = this.clues.find((x) => x.id === id);
    if (!c) return null;
    return this.projectPoint(c.sprite.position);
  }

  clueScreenAll() {
    return this.clues.map((c) => ({ id: c.id, ...(this.clueScreen(c.id) || {}) })).filter((x) => x.x != null);
  }

  /** 탭 지점 근처의 단서 — 화면 44px 이내. */
  hitClue(clientX, clientY) {
    if (!this.surface || !this.clues.length) return null;
    const rect = this.surfaceRect();
    if (!rect) return null;
    let best = null;
    let bestD = 46;
    for (const c of this.clues) {
      if (c.found) continue;
      const p = this.projectPoint(c.sprite.position);
      if (!p) continue;
      const d = Math.hypot(p.x - (clientX - rect.left), p.y - (clientY - rect.top));
      if (d < bestD) { bestD = d; best = c.id; }
    }
    return best;
  }

  /** 손전등 탐색 시작 — 불빛은 화면 포인터를 따라간다. */
  startScan(spots = []) {
    this.scan = {
      spots: spots.map((sp, i) => {
        const sprite = this.glowSprite(0xbfe9ff, 4);
        sprite.position.set(sp.at[0], sp.at[1], sp.at[2]);
        sprite.material.opacity = 0;
        sprite.visible = false;
        this.root.add(sprite);
        return { id: sp.id, at: sp.at, sprite, phase: i * 1.7, found: false };
      }),
    };
    this.renderOnce();
  }

  /**
   * 손전등을 포인터 쪽으로 기울인다 — 빛의 자리만 옮긴다(그리기는 루프가 맡는다).
   *  · 포인터 이벤트마다 여기서 바로 그리면 한 프레임에 두 번 그려, 손전등을 끌 때 끊긴다.
   */
  aimTorch(ndcX, ndcY) {
    if (!this.torch || !this.camera) return;
    if (!this._aimV) this._aimV = new THREE.Vector3();
    const v = this._aimV.set(clamp(ndcX, -1, 1), clamp(ndcY, -1, 1), 0.5).unproject(this.camera);
    const dir = v.sub(this.camera.position).normalize();
    const dz = Math.min(-0.08, dir.z);
    const dist = clamp((-26 - this.camera.position.z) / dz, 18, 140);
    this.torch.position.copy(this.camera.position).add(dir.multiplyScalar(dist));
    if (this.torchGlow) this.torchGlow.position.copy(this.torch.position);
  }

  scanPositions() {
    if (!this.scan) return [];
    return this.scan.spots.map((s) => ({ id: s.id, found: s.found, ...(this.projectPoint(s.sprite.position) || {}) }));
  }

  markScanFound(id) {
    if (!this.scan) return false;
    const s = this.scan.spots.find((x) => x.id === id);
    if (!s || s.found) return false;
    s.found = true;
    s.sprite.visible = true;
    s.sprite.material.opacity = 0.9;
    return true;
  }

  scanFoundCount() {
    return this.scan ? this.scan.spots.filter((s) => s.found).length : 0;
  }

  stopScan() {
    if (!this.scan) return;
    for (const s of this.scan.spots) { this.root.remove(s.sprite); s.sprite.material?.dispose?.(); }
    this.scan = null;
    this.renderOnce();
  }

  /** 3D 를 접고 2D 무대로 — 콘솔 오류 없이 조용히. */
  fail() {
    if (this.disabled) return;
    this.disabled = true;
    this.ready = false;
    clearTimeout(this._ctxTimer);
    this._unbindResize();
    cancelAnimationFrame(this._raf);
    this._raf = 0;
    try { this.look?.dispose(); } catch { /* noop */ }
    try {
      this.scene?.traverse?.((o) => {
        o.geometry?.dispose?.();
        if (o.material && !Array.isArray(o.material)) o.material.dispose?.();
      });
      // GL 컨텍스트를 실제로 반납한다 — 여러 페이지가 동시에 뜨는 환경에서 렌더러가 죽지 않게.
      this.renderer?.forceContextLoss?.();
      this.renderer?.dispose?.();
    } catch { /* noop */ }
    this.onFallback?.();
  }

  /**
   * WebGL 컨텍스트를 잃었을 때 — 흐름만 멈추고 기다린다(회복되면 그 자리에서 이어 간다).
   *  · 모바일에서 앱을 오래 내려놓거나 GPU 가 리셋되면 흔히 일어난다.
   *  · 10초 안에 돌아오지 않으면 2D 무대로 내려간다(그림이 멈춘 3D 보다 낫다).
   */
  handleContextLost() {
    if (this.disabled) return;
    this.contextLost = true;
    this.ready = false;
    this.stop();
    clearTimeout(this._ctxTimer);
    this._ctxLossCount = (this._ctxLossCount || 0) + 1;
    // 소프트웨어 렌더는 3D 자체가 느려 되살려도 쓸 수 없다. 같은 기기에서 반복해서 잃는 경우도 GPU 가 불안한 것.
    //  → 두 경우는 기다리지 않고 2D 무대로 내려간다(멈춘 3D 보다 낫다).
    if (this.software || this._ctxLossCount >= 3) { this.fail(); return; }
    this._ctxTimer = setTimeout(() => { if (this.contextLost) this.fail(); }, 10000);
  }

  /** 컨텍스트가 돌아왔을 때 — 크기를 다시 재고 같은 장면을 이어 그린다. */
  handleContextRestored() {
    if (this.disabled || !this.contextLost) return;
    clearTimeout(this._ctxTimer);
    this.contextLost = false;
    try {
      const rect = this.surface?.getBoundingClientRect?.();
      this._surfRect = null;
      this.renderer.setPixelRatio(this.pixelRatio());
      if (rect?.width > 1 && rect?.height > 1) {
        this.width = Math.round(rect.width);
        this.height = Math.round(rect.height);
      }
      this.renderer.setSize(this.width, this.height, false);
      this.camera.aspect = this.width / Math.max(1, this.height);
      this.camera.updateProjectionMatrix();
      // 텍스처·기하가 새로 올라가도록 한 번 표시해 준다.
      this.scene?.traverse?.((o) => {
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            if (m.map) m.map.needsUpdate = true;
            m.needsUpdate = true;
          }
        }
      });
      this.ready = true;
      this.start();
      this.renderOnce();
      this.onRestore?.();
    } catch {
      this.fail();
    }
  }

  start() {
    if (this.disabled) return;
    if (!this.loopBound) this.loopBound = this.loop.bind(this);
    if (this._raf) return;
    this.ready = true;
    this._last = 0;
    this._raf = requestAnimationFrame(this.loopBound);
  }

  stop() {
    cancelAnimationFrame(this._raf);
    this._raf = 0;
  }

  setPaused(on) {
    if (this.look) {
      this.look.keyEnabled = !on;
      if (on) this.look.releaseKeys();
    }
    if (on) this.stop();
    else this.start();
  }

  dispose() {
    this._unbindResize();
    clearTimeout(this._ctxTimer);
    this.fail();
  }
}

/**
 * 3D 무대를 만든다. 하나라도 걸리면 null — 부르는 쪽이 2D 로 계속 간다.
 * @returns {Promise<Diorama|null>}
 */
export async function createStage3D(opts) {
  try {
    if (opts?.reduce === true) return null;
    if (!webglSupported()) return null;
    const th = await loadThree();
    if (!th) return null;
    if (!opts?.canvas || !opts?.surface) return null;
    // 컨텍스트 상실(모바일 백그라운드·GPU 리셋) — 멈췄다가 돌아오면 이어 간다. 끝내 안 오면 2D 로.
    const dio = new Diorama(opts);
    opts.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      dio.handleContextLost();
    }, false);
    opts.canvas.addEventListener('webglcontextrestored', () => {
      dio.handleContextRestored();
    }, false);
    return dio;
  } catch {
    return null;
  }
}

/** 시험·디버그용 — 지금 THREE 가 준비됐는지. */
export function threeReady() {
  return !!THREE;
}
