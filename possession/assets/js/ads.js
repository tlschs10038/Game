/**
 * ads.js — 슬롯 3개(top / mid / end).
 * 승인 전에는 높이가 고정된 빈 자리만 그려 레이아웃이 흔들리지 않는다(CLS 0).
 */
import { ADS } from './config.js';
import { isEN } from './i18n.js';

let scriptLoaded = false;

function loadScript() {
  if (scriptLoaded) return;
  scriptLoaded = true;
  const s = document.createElement('script');
  s.async = true;
  s.crossOrigin = 'anonymous';
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(ADS.client)}`;
  document.head.appendChild(s);
}

export function mountAds(root = document) {
  const slots = root.querySelectorAll('[data-ad-slot]');
  slots.forEach((el) => {
    if (el.dataset.adMounted === '1') return;
    el.dataset.adMounted = '1';

    if (!ADS.enabled || !ADS.client || ADS.client.includes('0000')) {
      // 승인 전: 광고 자리임을 숨기지 않고, 클릭을 유도하지 않는다.
      const ph = document.createElement('div');
      ph.className = 'ad-ph';
      ph.innerHTML = `<span>${isEN ? 'Advertisement' : '광고'}</span>`;
      el.appendChild(ph);
      el.classList.add('ad--off');
      return;
    }

    loadScript();
    const ins = document.createElement('ins');
    ins.className = 'adsbygoogle';
    ins.style.display = 'block';
    ins.dataset.adClient = ADS.client;
    ins.dataset.adSlot = ADS.slots[el.dataset.adSlot] || '';
    ins.dataset.adFormat = 'auto';
    ins.dataset.fullWidthResponsive = 'true';
    el.appendChild(ins);
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch { /* 광고 차단 */ }
  });
}
