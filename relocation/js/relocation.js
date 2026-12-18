/* 주담대 vs 이주비 화면 (loan.js 패턴) */
import { read, valid, load, resetInputs, armReset } from '../../common/js/inputs.js';
import { money, won, short, ym, dots, monthText, dateText, today } from '../../common/js/format.js';
import { createChart } from '../../common/js/charts.js';
import { mountDatePicker } from '../../common/js/datepicker.js';
import { compareRelocation, balanceAt } from '../../common/js/relocation-calc.js';
import { monthAt } from '../../common/js/finance.js';
import { getMv, setMv } from '../../common/js/mv-store.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const workspace = $('.workspace'), mobile = matchMedia('(max-width: 900px)');
const MODES = { monthly: '매월', deferred: '후불', free: '무이자' };
let res = null, loan = null, mv = null, sel = 0, tab = 'cost', charts = [], dm = 'keep', page = 0;
let mode = 'monthly';

/* ===== 입력 ===== */
$('#mv-date').value = today();
$('#mv-end').value = today().slice(0, 7);
// 날짜 선택: 대출 실행일과 같은 공통 달력
const thisYear = new Date().getFullYear();
mountDatePicker($('#mv-date'), { label: '갈아타는 날 선택', years: [thisYear - 30, thisYear + 10] });
mountDatePicker($('#mv-end'), { mode: 'month', label: '입주 예정 달 선택', years: [thisYear - 1, thisYear + 15] });
mountDatePicker($('#pre-month'), { mode: 'month', label: '중간 상환 달 선택', empty: '선택 안 함', years: [thisYear - 1, thisYear + 15] });
$$('#mv-mode button').forEach(b => b.onclick = () => { mode = b.dataset.mode; $$('#mv-mode button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); $('#mv-rate').disabled = mode === 'free'; });
/* 이주비 금리: 연 금리와 같은 입력 방식 / 이주 기간: 빠른 버튼 + 끝나는 달 안내 */
const mvRate = $('#mv-rate');
// 기간 = 갈아타는 달 ~ 끝나는 달(입주) 개월 수
const mvMonthsCount = () => { const d = $('#mv-date').value, e = $('#mv-end').value; if (!d || !e) return NaN; const [y1, m1] = d.split('-').map(Number), [y2, m2] = e.split('-').map(Number); return (y2 - y1) * 12 + (m2 - m1); };
const monthsNote = () => {
  const n = mvMonthsCount();
  $('#mv-months-note').textContent = n > 0 ? `갈아타는 날부터 ${Math.floor(n / 12)}년 ${n % 12}개월 (${n}개월) 동안 이주비를 써요 (입주까지)` : '끝나는 달은 갈아타는 날 이후로 골라 주세요';
};
mvRate.oninput = () => { let s = mvRate.value.replace(/[^0-9.]/g, ''); const i = s.indexOf('.'); if (i >= 0) s = s.slice(0, i + 1) + s.slice(i + 1).replaceAll('.', '').slice(0, 2); mvRate.value = s.slice(0, 6); };
mvRate.onblur = () => { if (mvRate.value !== '' && Number.isFinite(Number(mvRate.value))) mvRate.value = Number(mvRate.value).toFixed(2); };
$('#mv-end').addEventListener('input', monthsNote);
$('#mv-date').addEventListener('input', monthsNote);
$$('[data-mv-add]').forEach(b => b.onclick = () => {
  const step = Number(b.dataset.step);
  if (!mvRate.disabled) mvRate.value = Math.min(100, (Number(mvRate.value) || 0) + step).toFixed(2);
});
/* 이주비 금액: 대출 금액과 같은 입력 방식 + 남은 주담대와 비교 안내 */
const mvAmount = $('#mv-amount');
function amountNote() {
  const c = read(), d = $('#mv-date').value, a = Number(mvAmount.value.replaceAll(',', ''));
  if (!valid(c) || !(d > c.date)) { $('#mv-amount-note').textContent = ''; return; }
  const B = balanceAt(c, d).balance;
  $('#mv-amount-note').textContent = !a ? `갈아탈 때 남은 주담대 ${short(B)}`
    : a >= B ? `남은 주담대 ${short(B)}를 다 갚아요.${a - B >= 1e4 ? ` 남는 ${short(a - B)}은 안 받는 걸로 계산해요` : ''}`
    : `이주비가 남은 주담대 ${short(B)}보다 ${short(B - a)} 적어요. 주담대는 다 갚아야 해서 모자란 금액은 내 돈으로 갚는다고 계산해요`;
}
mvAmount.oninput = () => { mvAmount.value = money(Number(mvAmount.value.replace(/\D/g, '').slice(0, 12)) || 0); amountNote(); };
$$('[data-mv-amt]').forEach(b => b.onclick = () => { mvAmount.value = money(Math.min(999999999999, (Number(mvAmount.value.replaceAll(',', '')) || 0) + Number(b.dataset.mvAmt))); amountNote(); });
$('#mv-date').addEventListener('input', amountNote);
document.addEventListener('loan-input-changed', amountNote);
const preK = () => { const d = $('#mv-date').value, e = $('#pre-month').value; if (!d || !e) return 0; const [y1, m1] = d.split('-').map(Number), [y2, m2] = e.split('-').map(Number); return (y2 - y1) * 12 + (m2 - m1); };
const preAmount = $('#pre-amount'), preFeeEl = $('#pre-fee');
preAmount.oninput = () => { preAmount.value = money(Number(preAmount.value.replace(/\D/g, '').slice(0, 12)) || 0); };
preFeeEl.oninput = () => { let s = preFeeEl.value.replace(/[^0-9.]/g, ''); const i = s.indexOf('.'); if (i >= 0) s = s.slice(0, i + 1) + s.slice(i + 1).replaceAll('.', '').slice(0, 2); preFeeEl.value = s.slice(0, 5); };
preFeeEl.onblur = () => { if (preFeeEl.value !== '' && Number.isFinite(Number(preFeeEl.value))) preFeeEl.value = Math.min(10, Number(preFeeEl.value)).toFixed(2); };
const readMv = () => ({ pre: { k: preK(), amount: Number(preAmount.value.replaceAll(',', '')) || 0, feeRate: Number(preFeeEl.value) || 0 }, amount: Number($('#mv-amount').value.replaceAll(',', '')), switchDate: $('#mv-date').value, months: mvMonthsCount(), rate: Number($('#mv-rate').value), mode });

/* 두 입력 바는 따로 접고 펼친다 (계산하면 둘 다 접힘) */
const syncCalc = () => { $('#calc-bar').hidden = $('#loan-form').hidden && $('.mv-panel').dataset.open === 'false'; };
function openCommon(open) {
  $('#input-toggle').setAttribute('aria-expanded', String(open));
  $('#loan-form').hidden = !open;
  $('#input-summary').hidden = open;
  syncCalc();
}
function openMv(open) {
  $('.mv-panel').dataset.open = String(open);
  $('#mv-toggle').setAttribute('aria-expanded', String(open));
  syncCalc();
}
function view(v) { workspace.dataset.view = v; openCommon(v === 'input'); openMv(v === 'input'); }
$('#input-toggle').onclick = () => openCommon($('#loan-form').hidden);
$('#mv-toggle').onclick = () => openMv($('.mv-panel').dataset.open === 'false');
$('#input-summary').onclick = () => openCommon(true);
$('#mv-summary').onclick = () => openMv(true);
armReset(() => { resetInputs(); res = null; $('#results').hidden = true; $('#empty').hidden = false; view('input'); });

// 입력 확인: 빠진 것을 한 줄로 알려준다 (0·빈칸이면 계산하지 않음)
function problems(c, m) {
  const p = [];
  if (!valid(c)) p.push('공통 대출 정보(금액, 기간, 금리, 실행일)');
  if (!(m.amount > 0)) p.push('이주비 금액');
  if (!m.switchDate || (valid(c) && !(m.switchDate > c.date))) p.push('갈아타는 날(대출 실행일 이후)');
  if (!(m.months >= 1 && m.months <= 120)) p.push('입주 예정(갈아타는 달 이후, 10년 이내)');
  if (!Number.isFinite(m.rate) || m.rate < 0 || m.rate > 100) p.push('이주비 금리');
  const pa = m.pre.amount;
  if (pa > 0 && !(m.pre.k >= 1 && m.pre.k < m.months)) p.push('중간 상환 달(갈아타는 달과 입주 사이)');
  return p;
}
function run(e, quiet) {
  e?.preventDefault();
  const c = read(), m = readMv(), p = problems(c, m), err = $('#mv-error');
  err.hidden = !p.length || quiet;
  if (p.length) { err.textContent = `${p.join(', ')}을 확인해 주세요.`; if (!quiet) { openMv(true); if (!valid(c)) openCommon(true); } return; }
  m.feeRate = c.fee;
  loan = c; mv = m;
  res = compareRelocation(c, m);
  sel = 0; page = 0;
  $('#mv-summary').textContent = `이주비 ${short(m.amount)} · ${dots(m.switchDate)} ~ ${dots($('#mv-end').value + '-01')} (${m.months}개월)${m.pre.amount > 0 ? ` · 중간 상환 ${short(m.pre.amount)}` : ''} · ${mode === 'free' ? '무이자' : `연 ${m.rate.toFixed(2)}% ${MODES[mode]}`}`;
  $('#empty').hidden = true;
  render(); view('analysis');
  if (mobile.matches) $('#analysis-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
$('#mv-form').onsubmit = run;
$('#calc-all').onclick = () => run();
$('#loan-form').onsubmit = run;

/* ===== 차이 칸: 더 싼 쪽 색, 원금은 회색 ===== */
const gap = (k, s, neutral) => {
  const d = s - k;
  if (Math.abs(d) < 0.5) return '<td class="diff">0원</td>';
  return `<td class="diff ${neutral ? '' : d < 0 ? 'c-sw' : 'c-keep'}">${d < 0 ? '−' : '+'}${short(Math.abs(d))}</td>`;
};

function render() {
  const r = res, K = r.keep, S = r.sw, P = r.P;
  $('#results').hidden = false;
  $('#summary-sub').textContent = `${P}개월 · ${dots(K[0].date)} ~ ${dots(K[P].date)}`;
  const kPay = K[1].total, sPay = S[1].total;
  const rows = [
    ['갈아탈 때 남은 주담대', r.B, r.B, 0, 1],
    ['이주비로 갚는 금액', 0, r.U, 0, 1],
    ...(r.cash ? [['내 돈으로 갚는 금액', 0, r.cash, 0, 1]] : []),
    ...(r.pre ? [[`중간 상환 ${dots(r.sw[r.pre.k].date)}`, 0, r.pre.amount, 0, 1]] : []),
    ['주담대 중도상환수수료', 0, r.fee],
    ...(r.pre ? [['이주비 중간 상환 (수수료)', 0, r.preFee]] : []),
    ['이주 기간 이자', r.keepCost, r.switchCost - r.fee - r.preFee],
    ['총 비용 (이자 + 수수료)', r.keepCost, r.switchCost, 1],
    ['첫 달 내는 돈', kPay, sPay],
    ['이주 기간 끝 남은 원금', K[P].balance, S[P].debt, 0, 1]
  ];
  const be = r.breakEven <= 0 ? '수수료만으로도 유지가 더 적게 들어요'
    : `이주비 금리가 <b>연 ${r.breakEven.toFixed(2)}%</b>보다 낮으면 갈아타는 쪽이 비용이 적어요 (매월 이자 기준)`;
  $('#summary-body').innerHTML = rows.map(([k, a, b, strong, neutral]) => `<tr class="${strong ? 'strong' : ''}"><th scope="row">${k}</th><td>${won(a)}</td><td>${won(b)}</td>${gap(a, b, neutral)}</tr>`).join('')
    + `<tr class="be-row"><th scope="row">손익분기 금리</th><td colspan="3">${be}</td></tr>`;
  const sl = $('#repayment-slider'); sl.max = P;
  $('#slider-first').textContent = `갈아타는 날 (${dots(K[0].date)})`;
  $('#slider-last').textContent = `${P}개월 (${dots(K[P].date)})`;
  draw(); select(sel); details();
}

/* ===== 그래프 ===== */
const tipRow = (cls, label, v) => `<div><span><i style="background:var(--${cls})"></i>${label}</span><span>${won(v)}</span></div>`;
function draw() {
  charts.forEach(c => c.destroy()); charts = [];
  const r = res, K = r.keep, S = r.sw, n = r.P + 1, dates = K.map(x => x.date), area = $('#chart-area');
  area.innerHTML = '';
  const host = document.createElement('div'); area.append(host);
  const head = i => `<b>${i ? `${i}개월 · ` : '갈아타는 날 · '}${dots(dates[i])}</b>`;
  let legend = '<span class="k-keep"><i></i><em>주담대 유지</em></span><span class="k-sw"><i></i><em>이주비 갈아타기</em></span>', finding = '', o;
  if (tab === 'cost') {
    const kc = K.map(x => x.cum), sc = S.map(x => x.cum), save = r.saving;
    finding = save > 0
      ? `수수료 <b>${short(r.fee)}</b>를 내고도 ${r.crossover ? `<b>${r.crossover}개월째</b>부터 ` : ''}갈아타는 쪽이 적게 들어요. ${r.P}개월 동안 <b class="c-sw">${short(save)}</b> 아껴요.`
      : `이 조건에선 주담대를 그대로 두는 쪽이 <b class="c-keep">${short(-save)}</b> 적게 들어요.${r.crossover && r.crossBack ? ` ${r.crossover}~${r.crossBack - 1}개월째만 갈아타기가 더 적고, 이주비 원금이 줄지 않아 <b>${r.crossBack}개월째</b>부터 다시 유지가 적어져요.` : ''} 이주비 금리가 <b>연 ${(Math.floor(r.breakEven * 100) / 100).toFixed(2)}%</b> 아래여야 갈아타는 게 이득이에요.`;
    legend += '<span class="k-diff"><i class="box"></i><em>비용 차이</em></span>';
    o = { layers: [{ type: 'area', lower: kc.map((v, i) => Math.min(v, sc[i])), upper: kc.map((v, i) => Math.max(v, sc[i])), cls: 'gap-diff' }, { type: 'line', values: kc, cls: 'l-keep' }, { type: 'line', values: sc, cls: 'l-sw' }],
      dots: [{ values: kc, cls: 'dot-keep' }, { values: sc, cls: 'dot-sw' }],
      marks: [...(r.crossover ? [{ i: r.crossover, label: r.crossBack ? `${r.crossover}개월째 갈아타기가 더 적어짐` : `${r.crossover}개월째부터 갈아타기가 더 적어요`, short: `${r.crossover}개월 역전` }] : []), ...(r.crossBack ? [{ i: r.crossBack, label: `${r.crossBack}개월째 다시 유지가 더 적음`, short: " " }] : []), ...(r.pre ? [{ i: r.pre.k, label: '중간 상환', short: '중간 상환' }] : [])],
      ends: [{ values: kc, cls: 'end-keep', text: short(r.keepCost) }, { values: sc, cls: 'end-sw', text: short(r.switchCost) }],
      tip: i => head(i) + '<div><span>지금까지 비용</span><span></span></div>' + tipRow('keep', '유지', kc[i]) + tipRow('switch', '갈아타기', sc[i]) };
  } else if (tab === 'pay') {
    // 매달 꾸준히 내는 돈만 선으로. 한 번에 내는 큰 돈(수수료·내 돈 상환·후불 이자·중간 상환·원금)은 따로 표시해 축이 눌리지 않게
    const P = r.P, monthlyU = i => mode === 'monthly' ? S[i].interest - (S[i].fee || 0) : 0;
    const kp = K.map((x, i) => i ? x.total : K[1].total), sp = S.map((x, i) => monthlyU(i || 1));
    const once = [];
    once.push({ i: 0, text: `갈아타는 날 ${short(r.fee)}`, what: '주담대 중도상환수수료' });
    if (r.cash) once.push({ i: 0, text: `갈아타는 날 ${short(r.cash)}`, what: '모자란 원금을 내 돈으로 상환, 비용 아님' });
    if (r.pre) once.push({ i: r.pre.k, text: `${dots(S[r.pre.k].date)} ${short(r.pre.amount + r.preFee)}`, what: '이주비 중간 상환 + 수수료' });
    const last = (mode === 'deferred' ? S[P].interest : 0);
    once.push({ i: P, text: `입주 때 ${short(r.uEnd + last)}`, what: mode === 'deferred' ? '이주비 원금 + 후불 이자' : '이주비 원금' });
    const oneAt = i => once.filter(o => o.i === i);
    finding = `매달 내는 돈은 유지하면 <b class="c-keep">${short(K[1].total)}</b>(원금 포함), 갈아타면 <b class="c-sw">${short(sp[1])}</b>${mode === 'monthly' ? '(이자만)' : ''}이에요. 한 번에 내는 돈은 ${once.map(o => `<b>${o.text}</b>(${o.what})`).join(', ')}이에요.`;
    o = { layers: [{ type: 'line', values: kp, cls: 'l-keep' }, { type: 'line', values: sp, cls: 'l-sw' }],
      dots: [{ values: kp, cls: 'dot-keep' }, { values: sp, cls: 'dot-sw' }],
      tip: i => head(i) + tipRow('keep', '유지', i ? kp[i] : 0) + tipRow('switch', '갈아타기 매달', i ? sp[i] : 0) + oneAt(i).map(o => `<div><span>+ ${o.what}</span><span>${o.text.split(" ").slice(-1)[0]}</span></div>`).join('') };
  } else {
    const kb = K.map(x => x.balance), sb = S.map(x => x.debt), g = sb[r.P] - K[r.P].balance;
    finding = `유지하면 원금이 줄어 끝날 때 <b class="c-keep">${short(K[r.P].balance)}</b>, 갈아타면 <b class="c-sw">${short(sb[r.P])}</b>${r.R ? '' : ' 그대로'}예요. 차이 <b class="c-diff">${short(g)}</b>는 그동안 더 갚은 원금이에요.`;
    legend += '<span class="k-diff"><i class="box"></i><em>원금 차이</em></span>';
    o = { layers: [{ type: 'area', lower: kb, upper: sb, cls: 'gap-diff' }, { type: 'line', values: kb, cls: 'l-keep' }, { type: 'line', values: sb, cls: 'l-sw' }],
      dots: [{ values: kb, cls: 'dot-keep' }, { values: sb, cls: 'dot-sw' }],
      ends: [{ values: kb, cls: 'end-keep', text: short(K[r.P].balance) }, { values: sb, cls: 'end-sw', text: short(sb[r.P]) }],
      tip: i => head(i) + '<div><span>남은 원금</span><span></span></div>' + tipRow('keep', '유지', kb[i]) + tipRow('switch', '갈아타기', sb[i]) };
  }
  charts.push(createChart(host, { n, dates, onSelect: select, ...o }));
  $('#chart-finding').innerHTML = finding;
  $('#chart-legend').innerHTML = legend;
  charts.forEach(c => c.set(sel));
}
$$('#chart-tabs button').forEach(b => b.onclick = () => { tab = b.dataset.chart; $$('#chart-tabs button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); if (res) draw(); });

/* ===== 시점 선택: 슬라이더 · 그래프 · 표 ===== */
function select(i) {
  if (!res) return;
  const r = res; sel = Math.max(0, Math.min(r.P, i));
  const k = r.keep[sel], s = r.sw[sel];
  $('#repayment-slider').value = sel;
  $('#selected-period').textContent = sel ? `${sel}개월 / ${r.P}개월` : '갈아타는 날';
  $('#selected-date').textContent = monthText(k.date);
  const sTotal = sel === r.P ? s.interest : s.total;
  const rows = [
    // 갈아타는 날: 비용(수수료)과 내 돈 상환(원금)을 나눠서 보여준다
    ...(sel ? [['이번 달 내는 돈', k.total, sTotal, 1]] : [['오늘 내는 비용 (수수료)', 0, r.fee, 1], ...(r.cash ? [['내 돈으로 갚는 원금 (비용 아님)', 0, r.cash, 0, 1]] : [])]),
    ...(sel ? [['그중 이자·수수료', k.interest, s.interest]] : []),
    ['지금까지 쓴 비용', k.cum, s.cum],
    ['남은 원금', k.balance, s.debt, 0, 1]
  ];
  $('#hover-body').innerHTML = rows.map(([t, a, b, strong, neutral]) => `<tr class="${strong ? 'strong' : ''}"><th scope="row">${t}</th><td>${won(a)}</td><td>${won(b)}</td>${gap(a, b, neutral)}</tr>`).join('');
  charts.forEach(c => c.set(sel));
}
$('#repayment-slider').addEventListener('input', e => select(Number(e.target.value)));

/* ===== 월별 상세 (10행씩) ===== */
function details() {
  const rows = dm === 'keep' ? res.keep : res.sw, pages = Math.ceil(rows.length / 10);
  page = Math.min(page, pages - 1);
  $('#detail-body').innerHTML = rows.slice(page * 10, page * 10 + 10).map(x => {
    const cost = x.i === 0 ? (x.fee || 0) : x.interest, pay = x.i === 0 ? (x.fee || 0) + x.principal : x.principal + x.interest;
    return `<tr><td>${x.i ? x.i + '개월' : '시작'}</td><td>${ym(x.date)}</td><td>${won(x.principal)}</td><td>${won(cost)}</td><td>${won(pay)}</td><td>${won(x.balance)}</td></tr>`;
  }).join('');
  $('#page-no').textContent = `${page + 1} / ${pages}`;
  $('#prev').disabled = page === 0; $('#next').disabled = page + 1 >= pages;
}
$$('[data-group=detail] button').forEach(b => b.onclick = () => { dm = b.dataset.method; page = 0; $$('[data-group=detail] button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); details(); });
$('#prev').onclick = () => { page--; details(); };
$('#next').onclick = () => { page++; details(); };
$$('.fold-toggle').forEach(btn => btn.onclick = () => { const open = btn.closest('.card').classList.toggle('is-collapsed') === false; btn.setAttribute('aria-expanded', String(open)); });

/* 이주비 조건 초기화: 공통과 같은 2단계 확인 */
{
  const b = $('#mv-reset'), label = b.innerHTML; let timer;
  b.onclick = () => {
    if (b.dataset.armed === undefined) { b.dataset.armed = ''; b.textContent = '한 번 더 누르면 초기화'; timer = setTimeout(() => { delete b.dataset.armed; b.innerHTML = label; }, 3000); return; }
    clearTimeout(timer); delete b.dataset.armed; b.innerHTML = label;
    $('#mv-amount').value = '0'; $('#mv-date').value = today(); $('#mv-end').value = today().slice(0, 7);
    $('#mv-rate').value = '0.00'; $('#pre-month').value = ''; ['#mv-date', '#mv-end', '#pre-month'].forEach(id => $(id).dispatchEvent(new Event('input'))); preAmount.value = '0'; preFeeEl.value = '0.00'; $('#mv-error').hidden = true;
    $$('#mv-mode button')[0].click();
    monthsNote(); amountNote();
    res = null; $('#results').hidden = true; $('#empty').hidden = false; openMv(true);
  };
}

/* ===== 이주비 조건: 이자방식 비교 페이지와 공유 ===== */
function restoreMv() {
  const v = getMv();
  if (v.amount != null) $('#mv-amount').value = Number(v.amount).toLocaleString('ko-KR');
  if (v.rate != null) $('#mv-rate').value = Number(v.rate).toFixed(2);
  if (v.start) $('#mv-date').value = v.start.length === 7 ? v.start + '-01' : v.start;
  if (v.end) $('#mv-end').value = v.end;
  if (v.preFee != null) preFeeEl.value = Number(v.preFee).toFixed(2);
  ['#mv-date', '#mv-end'].forEach(id => $(id).dispatchEvent(new Event('input')));
  if (v.mode) $$('#mv-mode button').find(b => b.dataset.mode === v.mode)?.click();
}
function saveMv() {
  setMv({ amount: Number($('#mv-amount').value.replaceAll(',', '')) || 0, rate: Number($('#mv-rate').value) || 0, start: $('#mv-date').value, end: $('#mv-end').value, mode, preFee: Number(preFeeEl.value) || 0 });
}
restoreMv();
['input', 'click', 'focusout'].forEach(t => $('.mv-panel').addEventListener(t, () => setTimeout(saveMv), true));
['#mv-date', '#mv-end'].forEach(id => $(id).addEventListener('input', saveMv));

/* ===== 시작: 저장된 입력으로 바로 계산 ===== */
load();
monthsNote();
amountNote();
$('.sharehint').textContent = '= 지금 갖고 있는 주담대';
run(null, true);
