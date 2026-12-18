/* ===== 메인 페이지 및 준비 중 페이지 공통 스크립트 ===== */
import { load, resetInputs, armReset, read, valid } from './inputs.js';

load();
armReset(resetInputs);
document.querySelector('#loan-form').onsubmit = e => e.preventDefault();
document.querySelector('.form-action').hidden = true;
document.querySelector('#input-toggle').hidden = true;

const host = document.querySelector('#services');
if (host) {
  const arrow = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15m-6-6 6 6-6 6"/></svg>';
  // 카드 일러스트: 각 계산기가 보여줄 내용을 그림으로 요약
  const art = {
    loan: `<svg viewBox="0 0 200 110" aria-hidden="true"><path d="M10 100h180" stroke="var(--line-strong)" stroke-width="1.5"/>
      <path d="M14 46h172" stroke="var(--equal)" stroke-width="4" stroke-linecap="round"/>
      <path d="M14 22L186 74" stroke="var(--principal)" stroke-width="4" stroke-linecap="round"/>
      <circle cx="94" cy="46" r="6" fill="var(--surface)" stroke="var(--c)" stroke-width="3"/>
      <path d="M94 54v42" stroke="var(--c)" stroke-width="1.5" stroke-dasharray="3 4"/></svg>`,
    relocation: `<svg viewBox="0 0 200 110" aria-hidden="true" fill="none" stroke-linejoin="round" stroke-linecap="round">
      <path d="M22 60l28-24 28 24v40H22z" fill="var(--surface)" stroke="var(--c)" stroke-width="3"/><path d="M42 100V78h16v22" stroke="var(--c)" stroke-width="3"/>
      <path d="M122 60l28-24 28 24v40h-56z" fill="var(--c)" stroke="var(--c)" stroke-width="3"/><path d="M142 100V78h16v22" stroke="var(--surface)" stroke-width="3"/>
      <path d="M88 50h24m-6-6 6 6-6 6M112 72H88m6-6-6 6 6 6" stroke="var(--ink-2)" stroke-width="2.5"/></svg>`,
    interest: `<svg viewBox="0 0 200 110" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M10 100h180" stroke="var(--line-strong)" stroke-width="1.5"/>
      <path d="M14 40h100" stroke="var(--ink-3)" stroke-width="2.5" stroke-dasharray="4 6"/>
      <path d="M14 40L114 20" stroke="var(--c)" stroke-width="4"/>
      <path d="M14 40L114 62" stroke="var(--green)" stroke-width="4"/>
      <path d="M114 14v86" stroke="var(--line-strong)" stroke-width="1.5" stroke-dasharray="3 4"/>
      <path d="M114 20L186 70M114 62L186 92" stroke="var(--ink-3)" stroke-width="2.5"/></svg>`,
    early: `<svg viewBox="0 0 200 110" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M10 100h180" stroke="var(--line-strong)" stroke-width="1.5"/>
      <path d="M14 16L186 98" stroke="var(--ink-3)" stroke-width="2.5" stroke-dasharray="4 6"/>
      <path d="M14 16L84 49.5V76L148 98" stroke="var(--c)" stroke-width="4"/>
      <circle cx="84" cy="49.5" r="6" fill="var(--surface)" stroke="var(--c)" stroke-width="3"/></svg>`
  };
  const services = [
    { id: 'loan', tag: '상환방식 비교', title: '원리금균등 vs 원금균등', desc: '월 상환액과 총 이자가 얼마나 다른지 그래프로 비교해요.', href: 'loan/index.html', theme: 'purple' },
    { id: 'relocation', tag: '주담대 전환 비교', title: '주담대 유지 vs 이주비 갈아타기', desc: '이주 기간 동안 지금 주담대를 둘지, 이주비로 갈아탈지 비용을 비교해요.', href: 'relocation/index.html', theme: 'orange' },
    { id: 'interest', tag: '이주비 이자방식 비교', title: '매월 · 후불 · 무이자', desc: '후불 중 매달 갚는 경우까지, 입주 뒤 주담대와 이어서 비교해요.', href: 'interest/index.html', theme: 'orange' },
    { id: 'early', tag: '중도상환', title: '중도상환 계산기', desc: '중간에 갚았을 때 수수료와 줄어드는 이자를 경우별로 정리해 드려요.', theme: 'green' }
  ];
  host.innerHTML = services.map(({ id, tag, title, desc, href, theme }) => {
    const el = href ? 'a' : 'article';
    return `<${el} class="service-card theme-${theme}${href ? '' : ' unavailable'}" ${href ? `href="${href}"` : 'aria-disabled="true"'}>
      <div><div class="service-tags"><span class="tag">${tag}</span>${href ? '' : '<span class="soon">준비 중</span>'}</div><h2>${title}</h2><p>${desc}</p>
      ${href ? `<div class="service-foot">계산하기${arrow}</div>` : ''}</div>
      <div class="service-art">${art[id]}</div></${el}>`;
  }).join('');

  // 공통 대출 정보 하단 안내 (PC는 오른쪽, 모바일은 아래)
  const guide = document.createElement('p');
  guide.className = 'form-guide';
  guide.setAttribute('aria-live', 'polite');
  document.querySelector('#input-panel').append(guide);
  const where = '<span class="wide">오른쪽</span><span class="narrow">아래</span>';
  const icon = s => `<svg viewBox="0 0 24 24" aria-hidden="true">${s}</svg>`;
  const showGuide = () => {
    const ok = valid(read());
    guide.dataset.state = ok ? 'done' : 'todo';
    guide.innerHTML = ok
      ? icon('<path d="M20 6 9 17l-5-5"/>') + `<span>입력 완료! ${where}에서 <b>원하는 계산기</b>를 선택하세요.</span>`
      : icon('<circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v4h1"/>') + `<span><b>대출 금액</b>부터 입력한 뒤, ${where}에서 계산기를 선택하세요. 입력한 정보는 모든 계산기에 그대로 적용돼요.</span>`;
  };
  document.addEventListener('loan-input-changed', showGuide);
  showGuide();
}
