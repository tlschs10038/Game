/**
 * ads.js — 슬롯 3개(top / mid / end).
 * 광고가 꺼져 있는 동안에는 마크업의 hidden 속성을 그대로 두어 빈 광고 자리가 화면에 보이지 않는다.
 * 실제 슬롯 ID가 준비되면 hidden을 풀고 그 자리에 광고를 붙인다(레이아웃 시프트 없음).
 */
import { ADS } from './config.js';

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

function slotIdFor(el) {
  return (ADS.slots && ADS.slots[el.dataset.adSlot]) || '';
}

export function mountAds(root = document) {
  const slots = root.querySelectorAll('[data-ad-slot]');
  slots.forEach((el) => {
    if (el.dataset.adMounted === '1') return;
    el.dataset.adMounted = '1';

    const slotId = slotIdFor(el);
    if (!ADS.enabled || !ADS.client || !slotId) {
      // 승인 전: 자리를 차지하지도, 빈 상자를 그리지도 않는다.
      el.hidden = true;
      el.setAttribute('aria-hidden', 'true');
      return;
    }

    el.hidden = false;
    el.removeAttribute('aria-hidden');
    loadScript();
    const ins = document.createElement('ins');
    ins.className = 'adsbygoogle';
    ins.style.display = 'block';
    ins.dataset.adClient = ADS.client;
    ins.dataset.adSlot = slotId;
    ins.dataset.adFormat = 'auto';
    ins.dataset.fullWidthResponsive = 'true';
    el.appendChild(ins);
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch { /* 광고 차단 */ }
  });
}
