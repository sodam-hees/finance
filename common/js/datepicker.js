/* =========================================================
   공통 달력 (대출 실행일과 같은 모양) — 모든 계산기에서 재사용
   mountDatePicker(input, { mode: 'day' | 'month', label, empty, years: [from, to] })
   - input: 값을 담는 hidden input (YYYY-MM-DD 또는 YYYY-MM)
   - 값이 바뀌면 input 에 'input' 이벤트를 보낸다. 코드로 값을 바꾼 뒤에도 'input' 을 보내면 버튼 글자가 맞춰진다.
   ========================================================= */
import { dateText, today } from './format.js';

const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const monthLabel = v => `${Number(v.slice(0, 4))}년 ${Number(v.slice(5, 7))}월`;
const ICON = '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 14h2m4 0h2m-8 3h2m4 0h2"/></svg>';

export function mountDatePicker(input, { mode: kind = 'day', label = '날짜 선택', empty = '선택', years } = {}) {
  const monthOnly = kind === 'month';
  const now = new Date().getFullYear(), [lo, hi] = years || [now - 30, now + 1];
  // 버튼 (대출 실행일과 같은 모양)
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'date-btn'; btn.setAttribute('aria-haspopup', 'dialog');
  btn.innerHTML = `<span></span><span aria-hidden="true">${ICON}</span>`;
  input.after(btn);
  const text = btn.firstChild;
  const sync = () => { const v = input.value; text.textContent = v ? (monthOnly ? monthLabel(v) : dateText(v)) : empty; };
  input.addEventListener('input', sync);
  if (input.id) { const l = document.querySelector(`label[for="${input.id}"]`); if (l) l.htmlFor = (btn.id = input.id + '-open'); }

  // 달력 창
  const dlg = document.createElement('dialog');
  dlg.className = 'cal-dialog' + (monthOnly ? ' month-only' : ''); dlg.setAttribute('aria-label', label);
  dlg.innerHTML = `<div class="calendar-head"><button class="c-prev" type="button" aria-label="이전">‹</button><button class="c-year" type="button" aria-label="연도 선택"></button><button class="c-month" type="button" aria-label="월 선택"></button><button class="c-next" type="button" aria-label="다음">›</button></div>
    <div class="calendar-content"><div class="cal-range" hidden><button class="c-gprev" type="button" aria-label="이전 연도 그룹">‹</button><span class="c-rtext"></span><button class="c-gnext" type="button" aria-label="다음 연도 그룹">›</button></div><div class="calendar-grid"></div><div class="cal-limits" hidden></div></div>
    <div class="calendar-actions"><button class="cal-today" type="button">${monthOnly ? '이번 달' : '오늘'}</button><div class="cal-selected" aria-live="polite"></div><button class="cal-confirm" type="button">선택 완료</button></div>`;
  document.body.append(dlg);
  const q = s => dlg.querySelector(s), grid = q('.calendar-grid');
  const base = monthOnly ? 'month' : 'day';
  let y, m, d, mode = base, group = 0;

  const groups = () => { const g = []; for (let end = hi; end >= lo; end -= 12) g.unshift([Math.max(lo, end - 11), end]); return g; };
  const chooseGroup = () => { group = groups().findIndex(([a, b]) => y >= a && y <= b); };
  const clampDay = () => { d = Math.min(d, new Date(y, m, 0).getDate()); };
  const value = () => monthOnly ? iso(y, m, 1).slice(0, 7) : iso(y, m, d);
  const cell = (txt, on, click, cls = '') => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; b.className = cls; b.setAttribute('aria-pressed', String(on)); b.onclick = click; grid.append(b); return b; };

  function draw() {
    const gs = groups();
    grid.replaceChildren(); grid.dataset.mode = mode;
    q('.c-year').textContent = y + '년 ▼'; q('.c-month').textContent = m + '월 ▼';
    q('.c-year').setAttribute('aria-pressed', String(mode === 'year'));
    q('.c-month').setAttribute('aria-pressed', String(mode === 'month' && !monthOnly));
    q('.c-month').hidden = monthOnly;
    q('.cal-range').hidden = q('.cal-limits').hidden = mode !== 'year';
    q('.c-prev').hidden = q('.c-next').hidden = mode === 'year';
    if (mode === 'year') {
      const [a, b] = gs[group];
      q('.c-rtext').textContent = `${a}년 ~ ${b}년`; q('.cal-limits').textContent = `선택 가능 연도: ${lo}년 ~ ${hi}년`;
      q('.c-gprev').disabled = group === 0; q('.c-gnext').disabled = group === gs.length - 1;
      for (let v = a; v <= b; v++) cell(v, v === y, () => { y = v; clampDay(); mode = base; draw(); });
    } else if (mode === 'month') {
      for (let v = 1; v <= 12; v++) cell(v + '월', v === m, () => { m = v; clampDay(); mode = base; draw(); });
    } else {
      ['일', '월', '화', '수', '목', '금', '토'].forEach((w, i) => { const e = document.createElement('span'); e.textContent = w; e.className = 'weekday day-' + i; grid.append(e); });
      const first = new Date(y, m - 1, 1).getDay(), n = new Date(y, m, 0).getDate();
      for (let i = 0; i < first; i++) grid.append(document.createElement('span'));
      for (let v = 1; v <= n; v++) { const val = iso(y, m, v), b = cell(v, v === d, () => { d = v; draw(); }, 'day-' + new Date(y, m - 1, v).getDay()); b.setAttribute('aria-label', val); if (val === today()) b.classList.add('calendar-today'); }
      while (grid.children.length < 49) grid.append(document.createElement('span'));
    }
    // ‹ › : 일 선택은 한 달씩, 월 선택은 한 해씩
    q('.c-prev').disabled = mode === 'month' ? y === lo : y === lo && m === 1;
    q('.c-next').disabled = mode === 'month' ? y === hi : y === hi && m === 12;
    q('.cal-selected').textContent = monthOnly ? monthLabel(value()) : dateText(value());
  }
  function shift(k) {
    const t = new Date(y, m - 1 + (mode === 'month' ? 12 : 1) * k, 1);
    if (t.getFullYear() < lo || t.getFullYear() > hi) return;
    y = t.getFullYear(); m = t.getMonth() + 1; clampDay(); draw();
  }
  btn.onclick = () => {
    const v = input.value || today();
    [y, m, d] = (v.length === 7 ? v + '-01' : v).split('-').map(Number);
    y = Math.min(hi, Math.max(lo, y)); mode = base; chooseGroup(); draw(); dlg.showModal();
  };
  q('.c-year').onclick = () => { mode = mode === 'year' ? base : 'year'; chooseGroup(); draw(); };
  q('.c-month').onclick = () => { mode = mode === 'month' ? 'day' : 'month'; draw(); };
  q('.c-prev').onclick = () => shift(-1); q('.c-next').onclick = () => shift(1);
  q('.c-gprev').onclick = () => { if (group > 0) group--; draw(); };
  q('.c-gnext').onclick = () => { if (group < groups().length - 1) group++; draw(); };
  q('.cal-today').onclick = () => { [y, m, d] = today().split('-').map(Number); mode = base; draw(); };
  q('.cal-confirm').onclick = () => { input.value = value(); input.dispatchEvent(new Event('input')); dlg.close(); btn.focus(); };
  dlg.addEventListener('click', e => { if (e.target !== dlg) return; const r = dlg.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close(); });
  sync();
  return { sync };
}
