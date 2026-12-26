/* ===== 고칠 입력 칸 표시 (모든 계산기 공통) =====
 * 빨간 테두리 + 연한 빨간 배경. 계산하기를 누르면 첫 번째 칸으로 화면 이동.
 * 그 칸에서 값을 고치면 표시는 바로 사라짐. */
const cardOf = el => el?.closest?.('.input-card, .pre-grid > div') || el;

export function unmark(card) {
  card.classList.remove('is-invalid');
  card.querySelectorAll('[aria-invalid]').forEach(i => i.removeAttribute('aria-invalid'));
}

/** targets(입력 요소나 카드)만 표시하고, scope 안의 다른 표시는 지움 */
export function markInvalid(targets, { scope = document, scroll = false } = {}) {
  const cards = [...new Set(targets.filter(Boolean).map(cardOf))];
  scope.querySelectorAll('.is-invalid').forEach(c => { if (!cards.includes(c)) unmark(c); });
  for (const c of cards) {
    c.classList.add('is-invalid');
    c.querySelectorAll('input').forEach(i => i.setAttribute('aria-invalid', 'true'));
  }
  if (scroll && cards[0]) {
    const c = cards[0], seen = () => { const r = c.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; };
    c.scrollIntoView({ behavior: 'smooth', block: 'center' });
    // 부드러운 이동이 안 되는 환경이면 바로 이동
    setTimeout(() => { if (!seen()) c.scrollIntoView({ block: 'center' }); }, 700);
  }
  return cards;
}

/** 표시된 칸 안에서 입력하거나 빠른 버튼·방식 버튼을 누르면 표시를 지움
 *  (달력이 보내는 input 이벤트는 버블링되지 않아 캡처 단계에서 받음) */
export function autoClear(root = document) {
  const off = e => { const c = e.target.closest?.('.is-invalid'); if (c) unmark(c); };
  ['input', 'change'].forEach(t => root.addEventListener(t, off, true));
  root.addEventListener('click', e => { if (e.target.closest?.('.quick-buttons button, .mode-seg button')) off(e); }, true);
}
