/* =========================================================
   주담대 vs 이주비 비교 계산기 v1.7
   계산: common/js/finance.js(compareRelocation) · 입력: common/js/inputs.js
   표시 형식: common/js/format.js · 그래프: common/js/charts.js
   색: 주담대 유지 = 원리금균등 핑크(eq), 이주비로 갈아타기 = 파랑(pr), 차이 = 테마색 반투명
   ========================================================= */
import { compareRelocation } from '../../common/js/finance.js';
import { read, valid, load, resetInputs, armReset, update, bindDate } from '../../common/js/inputs.js';
import { money, won, short, dots, monthText, dateText, today } from '../../common/js/format.js';
import { createChart } from '../../common/js/charts.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const workspace = $('.workspace');
const mobile = matchMedia('(max-width: 900px)');
const pageSize = 10;
const MODES = { monthly: '매월 납부', deferred: '후불', free: '무이자' };
let result = null, used = null, selected = 0, chartTab = 'cost', charts = [], detailSide = 'equal', page = 0;

/* ===== 1. 이주비 입력 (공통 입력 아래에 추가) ===== */
const KEY = 'sodam-hees-relocation-v1';
const DEFAULTS = { date: today(), months: '36', rate: '3.80', mode: 'monthly', compound: 'simple', fee: '0.75', extra: '0', extraFee: '0.75' };
const calIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 14h2m4 0h2m-8 3h2m4 0h2"/></svg>';
const field = (id, label, unit, mode = 'decimal', cls = '', quick = '') => `<section class="input-card ${cls}">
  <div class="field-heading"><label for="${id}">${label}</label>${quick}</div>
  <div class="stepper"><div><input autocomplete="off" id="${id}" inputmode="${mode}"/><span>${unit}</span></div></div></section>`;
const extraHTML = `
  <h3 class="group-title">이주비로 갈아타기</h3>
  <section class="input-card"><label for="r-date-open">갈아타는 날</label>
    <div class="date-field"><input id="r-date" type="hidden"/><button aria-haspopup="dialog" id="r-date-open" class="date-btn" type="button"><span id="r-date-label"></span><span aria-hidden="true">${calIcon}</span></button></div></section>
  ${field('r-months', '이주 기간', '개월', 'numeric', 'half')}
  ${field('r-rate', '이주비 금리', '%', 'decimal', 'half')}
  ${field('r-fee', '주담대 중도상환수수료율', '%')}
  <section class="input-card mode-card"><span class="lbl" id="r-mode-label">이주비 이자 방식</span>
    <div class="mode-row">
      <div class="seg mini" role="group" aria-labelledby="r-mode-label" id="r-mode">${Object.entries(MODES).map(([k, v]) => `<button type="button" data-v="${k}">${v}</button>`).join('')}</div>
      <div class="seg mini" role="group" aria-label="후불 이자 계산" id="r-compound"><button type="button" data-v="simple">단리</button><button type="button" data-v="compound">복리</button></div>
    </div></section>
  ${field('r-extra', '매달 추가 상환', '원', 'numeric', 'extra-card', '<div class="quick-buttons two"><button type="button" data-extra="500000">+50만</button><button type="button" data-extra="100000">+10만</button></div>')}
  ${field('r-extra-fee', '이주비 중도상환수수료율', '%', 'decimal', 'extra-card')}`;
$('#loan-form .input-scroll').insertAdjacentHTML('afterbegin', '<h3 class="group-title first">지금 갚고 있는 주담대<small>처음 빌린 금액·기간·금리·실행일</small></h3>');
$('#error').insertAdjacentHTML('beforebegin', extraHTML);

const el = { date: $('#r-date'), months: $('#r-months'), rate: $('#r-rate'), fee: $('#r-fee'), extra: $('#r-extra'), extraFee: $('#r-extra-fee') };
const ex = { mode: 'monthly', compound: 'simple' };
function readExtra() {
  const n = s => s === '' ? NaN : Number(s.replaceAll(',', ''));
  return { date: el.date.value, months: n(el.months.value), rate: n(el.rate.value), mode: ex.mode, compound: ex.compound === 'compound', feeRate: n(el.fee.value), extra: n(el.extra.value), extraFeeRate: n(el.extraFee.value) };
}
function saveExtra() {
  try { sessionStorage.setItem(KEY, JSON.stringify({ date: el.date.value, months: el.months.value, rate: el.rate.value, fee: el.fee.value, extra: el.extra.value, extraFee: el.extraFee.value, mode: ex.mode, compound: ex.compound })); } catch {}
}
function loadExtra(reset) {
  let v = {};
  if (!reset) try { v = JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch {}
  for (const k of ['date', 'months', 'rate', 'fee', 'extra', 'extraFee']) el[k].value = typeof v[k] === 'string' ? v[k] : DEFAULTS[k];
  ex.mode = MODES[v.mode] ? v.mode : DEFAULTS.mode;
  ex.compound = v.compound === 'compound' ? 'compound' : 'simple';
  syncExtra();
}
// 입력 상태를 화면에 반영: 무이자면 금리·추가 상환 끄기, 복리 선택은 후불일 때만
function syncExtra() {
  $('#r-date-label').textContent = /^\d{4}-\d{2}-\d{2}$/.test(el.date.value) ? dateText(el.date.value) : '날짜 선택';
  $$('#r-mode button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === ex.mode)));
  $$('#r-compound button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === ex.compound)));
  $('#r-compound').classList.toggle('off', ex.mode !== 'deferred');
  const free = ex.mode === 'free';
  el.rate.disabled = free;
  el.rate.closest('.input-card').classList.toggle('is-off', free);
  $$('.extra-card').forEach(c => { c.classList.toggle('is-off', free); c.querySelectorAll('input,button').forEach(i => i.disabled = free); });
  saveExtra();
  update(); // 공통 요약·다시 계산 배너 갱신 (loan-input-changed)
}
const decimal = input => () => {
  let s = input.value.replace(/[^0-9.]/g, '');
  const i = s.indexOf('.');
  if (i >= 0) s = s.slice(0, i + 1) + s.slice(i + 1).replaceAll('.', '').slice(0, 2);
  input.value = s.slice(0, 6);
  syncExtra();
};
for (const k of ['rate', 'fee', 'extraFee']) {
  el[k].oninput = decimal(el[k]);
  el[k].onblur = () => { if (el[k].value !== '' && Number.isFinite(Number(el[k].value))) el[k].value = Number(el[k].value).toFixed(2); syncExtra(); };
}
el.months.oninput = () => { el.months.value = el.months.value.replace(/\D/g, '').slice(0, 3); syncExtra(); };
el.extra.oninput = () => { el.extra.value = money(Number(el.extra.value.replace(/\D/g, '').slice(0, 12)) || 0); syncExtra(); };
$$('[data-extra]').forEach(b => b.onclick = () => { el.extra.value = money(Math.min(999999999999, (Number(el.extra.value.replaceAll(',', '')) || 0) + Number(b.dataset.extra))); syncExtra(); });
$$('#r-mode button').forEach(b => b.onclick = () => { ex.mode = b.dataset.v; syncExtra(); });
$$('#r-compound button').forEach(b => b.onclick = () => { ex.compound = b.dataset.v; syncExtra(); });
bindDate({
  button: $('#r-date-open'), get: () => el.date.value, set: v => { el.date.value = v; syncExtra(); },
  range: () => { const y = new Date().getFullYear(); return [y - 30, y + 10]; }, title: '갈아타는 날 선택'
});

/* ===== 2. 입력 패널 접기 · 계산 ===== */
function view(v) {
  workspace.dataset.view = v;
  const open = v === 'input';
  $('#input-toggle').setAttribute('aria-expanded', String(open));
  $('#loan-form').hidden = !open;
  $('#input-summary').hidden = open;
}
$('#input-toggle').onclick = () => view(workspace.dataset.view === 'input' && result ? 'analysis' : 'input');
$('#input-summary').onclick = () => view('input');
$('#input-summary').title = '눌러서 대출 정보 수정';

function showEmpty() {
  result = null;
  charts.forEach(c => c.destroy()); charts = [];
  $('#results').hidden = true; $('#stale').hidden = true; $('#empty').hidden = false;
  view('input');
}
armReset(() => { resetInputs(); loadExtra(true); showEmpty(); });

const snapshot = () => JSON.stringify([read(), readExtra()]);
function fail(msg) { const err = $('#error'); err.textContent = msg; err.hidden = false; view('input'); }
$('#loan-form').onsubmit = e => {
  e.preventDefault();
  const c = read(), x = readExtra();
  if (!valid(c)) return fail('금액, 기간(1~100년), 금리(0~100%), 실행일을 확인해주세요.');
  try {
    result = compareRelocation(c, x);
  } catch (err) { return fail(err.message); }
  // 이자 방식별 비교: 같은 조건에서 방식만 바꿔 계산
  result.modes = [['monthly', false], ['deferred', false], ['deferred', true], ['free', false]].map(([mode, compound]) => ({ mode, compound, r: compareRelocation(c, { ...x, mode, compound }) }));
  result.noExtra = x.extra > 0 && x.mode !== 'free' ? compareRelocation(c, { ...x, extra: 0 }) : null;
  used = { c, x, key: snapshot() };
  selected = x.months; detailSide = 'equal'; page = 0;
  $('#detail-section').open = false;
  render();
  view('analysis');
  if (mobile.matches) $('#analysis-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
};
$('#recalc').onclick = () => $('#loan-form').requestSubmit();

/* ===== 3. 결과 ===== */
// 차이 = 갈아타기 − 유지. 비용 행은 더 싼 쪽 색(− 파랑: 갈아타기가 쌈, + 핑크: 유지가 쌈), 원금·내는 돈 행은 회색
const gapCell = (a, b, neutral) => {
  const d = b - a;
  if (Math.abs(d) < 0.5) return '<td class="diff">0원</td>';
  return `<td class="diff ${neutral ? '' : d < 0 ? 'less' : 'more'}">${d < 0 ? '−' : '+'}${short(Math.abs(d))}</td>`;
};
const row = ([k, a, b, strong, neutral]) => `<tr class="${strong ? 'strong' : ''}"><th scope="row">${k}</th><td>${won(a)}</td><td>${won(b)}</td>${gapCell(a, b, neutral)}</tr>`;
const deferred = () => used.x.mode === 'deferred';

function render() {
  const r = result, { x } = used, M = x.months, K = r.keep, C = r.change;
  $('#results').hidden = false; $('#empty').hidden = true; $('#stale').hidden = true;

  // 전체 요약
  $('#summary-principal').textContent = `갈아타는 날 남은 원금 ${won(r.balance)}`;
  $('#summary-body').innerHTML = [
    ['중도상환수수료', 0, r.changeFees],
    [`${M}개월 이자`, r.keepInterest, r.changeInterest],
    ['총 비용', r.keepTotal, r.changeTotal, 1],
    ['첫 달 내는 돈', K[1].pay, C[1].pay, 0, 1],
    ['끝날 때 갚을 돈', r.keepEnd, r.changeEnd, 0, 1]
  ].map(row).join('');
  const notes = [];
  if (x.mode === 'free') notes.push('무이자라서 갈아타기 비용은 중도상환수수료뿐이에요. 조합이 낸 이자는 나중에 분담금에 반영될 수 있어요.');
  else if (r.breakEvenRate === null) notes.push('중도상환수수료가 커서 이주비 금리가 0%여도 갈아타는 쪽이 더 들어요.');
  else {
    const be = Math.floor(r.breakEvenRate * 100 + 1e-9) / 100;
    notes.push(`이주비 금리가 <b>연 ${be.toFixed(2)}% 이하</b>면 갈아타는 게 유리해요. (지금 입력 연 ${x.rate.toFixed(2)}%)`);
  }
  if (r.noExtra) {
    const saved = r.noExtra.changeTotal - r.changeTotal, less = r.noExtra.changeEnd - r.changeEnd;
    notes.push(`매달 <b>${short(x.extra)}</b>씩 추가로 갚으면 비용이 <b class="c-pr">${short(saved)}</b> ${saved >= 0 ? '줄고' : '늘고'}${r.changeFees - r.fee > 0.5 ? `(이주비 수수료 ${short(r.changeFees - r.fee)} 포함)` : ''}, 끝날 때 갚을 돈이 <b>${short(less)}</b> 줄어요.`);
  }
  if (deferred()) notes.push(`후불(${x.compound ? '복리' : '단리'})이라 이자 <b>${short(r.changeUnpaid)}</b>은 이주 기간이 끝날 때 원금과 함께 갚아요.`);
  $('#summary-notes').innerHTML = notes.map(n => `<li>${n}</li>`).join('');

  // 이자 방식별 비교
  $('#mode-body').innerHTML = r.modes.map(({ mode, compound, r: m }) => {
    const name = MODES[mode] + (mode === 'deferred' ? (compound ? ' (복리)' : ' (단리)') : ''), on = mode === x.mode && (mode !== 'deferred' || compound === x.compound);
    return `<tr class="${on ? 'current' : ''}"><th scope="row">${name}${on ? '<em>입력</em>' : ''}</th><td>${won(m.change[1].pay)}</td><td>${won(m.changeTotal)}</td><td>${won(m.changeEnd)}</td></tr>`;
  }).join('');

  // 슬라이더 (0 = 갈아타는 날)
  const slider = $('#repayment-slider');
  slider.max = M;
  $('#slider-first').textContent = `갈아타는 날 (${dots(x.date)})`;
  $('#slider-last').textContent = `${M}개월 (${dots(C[M].date)})`;

  drawCharts();
  select(selected);
  syncTabs();
  renderDetails();
}

/* ===== 4. 그래프 ===== */
const tipRow = (cls, label, v) => `<div><span><i style="background:var(--${cls})"></i>${label}</span><span>${won(v)}</span></div>`;
const legendLines = '<span class="k-eq"><i></i><em>주담대 유지</em></span><span class="k-pr"><i></i><em>이주비로 갈아타기</em></span>';
function drawCharts() {
  charts.forEach(c => c.destroy()); charts = [];
  const r = result, { x } = used, M = x.months, K = r.keep, C = r.change, area = $('#chart-area');
  area.innerHTML = '';
  const host = document.createElement('div'); host.className = 'chart'; area.append(host);
  const head = i => `<b>${i ? `${i}개월 · ${dots(C[i].date)}` : `갈아타는 날 · ${dots(C[0].date)}`}</b>`;
  let finding = '', legend = legendLines;

  if (chartTab === 'pay') {
    // 매달 내는 돈: 1개월부터 (갈아타는 날의 수수료는 요약 표에)
    const A = K.slice(1).map(v => v.pay), B = C.slice(1).map(v => v.pay), dates = C.slice(1).map(v => v.date);
    const b1 = B[0];
    finding = `주담대를 유지하면 매달 <b class="c-eq">${short(A[0])}</b>, 갈아타면 ${x.mode === 'monthly' ? '' : `${MODES[x.mode]}라서 `}매달 <b class="c-pr">${short(b1)}</b>${x.extra > 0 && x.mode !== 'free' ? `(추가 상환 ${short(x.extra)} 포함)` : ''}을 내요.`;
    charts.push(createChart(host, {
      n: M, dates, onSelect: i => select(i + 1),
      layers: [{ type: 'line', values: A, cls: 'l-eq' }, { type: 'line', values: B, cls: 'l-pr' }],
      dots: [{ values: A, cls: 'dot-eq' }, { values: B, cls: 'dot-pr' }],
      ends: [{ values: A, cls: 'end-eq', text: short(A.at(-1)) }, { values: B, cls: 'end-pr', text: short(B.at(-1)) }],
      tip: i => head(i + 1) + tipRow('equal', '주담대 유지', A[i]) + tipRow('principal', '갈아타기', B[i])
    }));
    charts.at(-1).offset = 1;
  } else {
    const A = chartTab === 'cost' ? K.map(v => v.cost) : K.map(v => v.balance);
    const B = chartTab === 'cost' ? C.map(v => v.cost) : C.map(v => v.balance + v.unpaid);
    const dates = C.map(v => v.date), d = B[M] - A[M];
    if (chartTab === 'cost') {
      finding = Math.abs(d) < 0.5 ? `${M}개월 동안 드는 비용이 같아요.`
        : d < 0 ? `${M}개월 동안 <b class="c-pr">이주비로 갈아타면 ${short(-d)}</b> 덜 들어요.` : `${M}개월 동안 <b class="c-eq">주담대를 유지하면 ${short(d)}</b> 덜 들어요.`;
      const [f1, f2] = r.flips;
      if (f1?.to === 'change') finding += ` ${r.fee > 0 ? '수수료 때문에 처음엔 더 들지만 ' : ''}<b>${f1.m}개월</b>부터 갈아타기가 유리해요.`;
      const back = f1?.to === 'keep' ? f1 : f2;
      if (back) finding += ` <b>${back.m}개월</b>부터는 다시 유지가 유리해요.`;
      if (!r.flips.length && r.fee > 0 && d > 0) finding += ' 수수료를 끝까지 만회하지 못해요.';
      legend += '<span class="k-diff"><i class="box"></i><em>비용 차이</em></span>';
    } else {
      finding = `이주 기간이 끝나면 유지는 <b class="c-eq">${short(A[M])}</b>, 갈아타기는 <b class="c-pr">${short(B[M])}</b>${r.changeUnpaid > 0.5 ? '(쌓인 이자 포함)' : ''}을 갚아야 해요.`;
      legend += '<span class="k-diff"><i class="box"></i><em>갚을 돈 차이</em></span>';
    }
    const marks = chartTab === 'cost' ? r.flips.map((f, k) => ({ i: f.m, label: k ? '' : `${f.m}개월부터 ${f.to === 'change' ? '갈아타기' : '유지'} 유리`, short: k ? '' : `${f.m}개월 역전` })) : [];
    charts.push(createChart(host, {
      n: M + 1, dates, onSelect: i => select(i), marks,
      layers: [{ type: 'area', lower: A, upper: B, cls: 'gap' }, { type: 'line', values: A, cls: 'l-eq' }, { type: 'line', values: B, cls: 'l-pr' }],
      dots: [{ values: A, cls: 'dot-eq' }, { values: B, cls: 'dot-pr' }],
      ends: [{ values: A, cls: 'end-eq', text: short(A[M]) }, { values: B, cls: 'end-pr', text: short(B[M]) }],
      tip: i => head(i) + `<div><span>${chartTab === 'cost' ? '누적 비용' : '갚아야 할 돈'}</span><span></span></div>` + tipRow('equal', '주담대 유지', A[i]) + tipRow('principal', '갈아타기', B[i])
    }));
    charts.at(-1).offset = 0;
  }
  $('#chart-finding').innerHTML = finding;
  $('#chart-legend').innerHTML = legend;
  setCharts();
}
const setCharts = () => charts.forEach(c => c.set(Math.max(0, selected - c.offset)));
$$('#chart-tabs button').forEach(btn => btn.onclick = () => {
  chartTab = btn.dataset.chart;
  $$('#chart-tabs button').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
  if (result) drawCharts();
});

/* ===== 5. 경과 기간 선택: 슬라이더 · 그래프 · 표 연동 ===== */
function select(i) {
  if (!result) return;
  const M = used.x.months;
  selected = Math.max(0, Math.min(M, i));
  const a = result.keep[selected], b = result.change[selected], slider = $('#repayment-slider');
  slider.value = selected;
  slider.setAttribute('aria-valuetext', selected ? `${selected}개월 ${dots(b.date)}` : '갈아타는 날');
  $('#selected-period').textContent = selected ? `${selected}개월 / ${M}개월` : `갈아타는 날 / ${M}개월`;
  $('#selected-date').textContent = monthText(b.date);
  const fees = s => s.slice(0, selected + 1).reduce((t, v) => t + v.fee, 0);
  const ints = s => s.slice(0, selected + 1).reduce((t, v) => t + v.interest, 0);
  const rows = [
    ['지금까지 비용', a.cost, b.cost, 1],
    ['<span class="sub">중도상환수수료</span>', fees(result.keep), fees(result.change)],
    ['<span class="sub">이자</span>', ints(result.keep), ints(result.change)],
    [selected ? '이번 달 내는 돈' : '이날 내는 돈', a.pay, b.pay, 0, 1],
    ['남은 원금', a.balance, b.balance, 0, 1]
  ];
  if (deferred()) rows.push(['아직 안 낸 이자', 0, b.unpaid, 0, 1]);
  $('#hover-body').innerHTML = rows.map(row).join('');
  setCharts();
}
$('#repayment-slider').addEventListener('input', e => select(Number(e.target.value)));

/* ===== 6. 상세 일정 (개월별, 페이지) ===== */
function syncTabs() { $$('[data-group=detail] button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.method === detailSide))); }
$$('[data-group=detail] button').forEach(b => b.onclick = () => { detailSide = b.dataset.method; page = 0; syncTabs(); renderDetails(); });
function renderDetails() {
  if (!result) return;
  const change = detailSide === 'principal';
  const rows = change ? result.change.filter(v => v.m > 0 || v.fee > 0) : result.keep.slice(1), pages = Math.ceil(rows.length / pageSize);
  page = Math.min(page, pages - 1);
  $('#detail-body').innerHTML = rows.slice(page * pageSize, (page + 1) * pageSize).map(v => `<tr><td>${v.m ? v.m + '개월' : '갈아타는 날'}</td><td>${dots(v.date)}</td><td>${won(v.principal)}</td><td>${won(v.interest)}</td><td>${won(v.fee)}</td><td>${won(v.pay)}</td><td>${won(v.balance)}</td></tr>`).join('');
  $('#page-no').textContent = `${page + 1} / ${pages}`;
  $('#prev').disabled = page === 0;
  $('#next').disabled = page + 1 >= pages;
  const note = change && deferred() ? `후불이라 이자는 매달 내지 않고 쌓여요. 이주 기간이 끝날 때 남은 원금 ${won(result.change.at(-1).balance)}과 쌓인 이자 ${won(result.changeUnpaid)}을 함께 갚아요.`
    : change && used.x.mode === 'free' ? '무이자라서 이자는 조합이 대신 내요.' : '';
  $('#detail-note').textContent = note;
  $('#detail-note').hidden = !note;
}
$('#prev').onclick = () => { page = Math.max(0, page - 1); renderDetails(); };
$('#next').onclick = () => { page++; renderDetails(); };

$$('.fold-toggle').forEach(btn => btn.onclick = () => {
  const card = btn.closest('.card'), open = card.classList.toggle('is-collapsed') === false;
  btn.setAttribute('aria-expanded', String(open));
});

/* ===== 7. 시작 / 복원 / 입력 변경 ===== */
// 공통 입력 요약 뒤에 이주비 조건을 덧붙이고, 계산 뒤 바뀌면 다시 계산 배너
document.addEventListener('loan-input-changed', () => {
  const x = readExtra(), s = document.createElement('span');
  s.className = 'summary-date';
  s.textContent = `이주비 ${x.mode === 'free' ? '무이자' : `연 ${Number(x.rate || 0).toFixed(2)}% · ${MODES[x.mode]}${x.mode === 'deferred' ? (x.compound ? '(복리)' : '(단리)') : ''}`} · ${x.months || 0}개월${x.extra > 0 && x.mode !== 'free' ? ` · 매달 ${short(x.extra)} 추가 상환` : ''}`;
  $('#input-summary').append(s);
  if (result) $('#stale').hidden = snapshot() === used.key;
});
load();
loadExtra();
if (valid(read())) $('#loan-form').requestSubmit();
document.addEventListener('loan-restored', () => { loadExtra(); if (valid(read())) $('#loan-form').requestSubmit(); else showEmpty(); });
