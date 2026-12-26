/* 주담대 vs 이주비 화면 (loan.js 패턴) */
import { read, valid, load, resetInputs, armReset, badFields } from '../../common/js/inputs.js';
import { markInvalid, autoClear } from '../../common/js/invalid.js';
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
// 지금 주담대 상환방식 (이 계산기의 공통 대출 정보에서 선택, 탭 안에서 유지)
const METHODS = { equal: '원리금균등', principal: '원금균등' }, MKEY = 'sodam-hees-method-v1';
let method = 'equal';
try { if (METHODS[sessionStorage.getItem(MKEY)]) method = sessionStorage.getItem(MKEY); } catch {}
const PAID_OFF = '선택한 이주비 실행일 기준 기존 주택담보대출이 모두 상환되었습니다. 대출 실행일과 이주비 실행일을 확인해 주세요.';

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
  const B = balanceAt({ ...c, method }, d).balance;
  $('#mv-amount-note').textContent = B <= 0.5 ? '이 날짜엔 주담대를 이미 다 갚았어요'
    : !a ? `갈아탈 때 남은 주담대 ${short(B)}`
    : a > B - 1 ? `남은 주담대 ${short(B)}을 다 갚아요.${a - B >= 1e4 ? ` 남는 ${short(a - B)}은 안 받는 걸로 계산해요` : ''}`
    : `이주비가 남은 주담대 ${short(B)}보다 ${short(B - a)} 적어요. 주담대를 다 갚는 조건이라 모자란 금액은 내 돈으로 갚는다고 계산해요`;
}
mvAmount.oninput = () => { mvAmount.value = money(Number(mvAmount.value.replace(/\D/g, '').slice(0, 12)) || 0); amountNote(); };
$$('[data-mv-amt]').forEach(b => b.onclick = () => { mvAmount.value = money(Math.min(999999999999, (Number(mvAmount.value.replaceAll(',', '')) || 0) + Number(b.dataset.mvAmt))); amountNote(); });
$('#mv-date').addEventListener('input', amountNote);
document.addEventListener('loan-input-changed', amountNote);
const preK = () => { const d = $('#mv-date').value, e = $('#pre-month').value; if (!d || !e) return 0; const [y1, m1] = d.split('-').map(Number), [y2, m2] = e.split('-').map(Number); return (y2 - y1) * 12 + (m2 - m1); };
const preAmount = $('#pre-amount'), preFeeEl = $('#pre-fee'), PRE_NOTE = $('#pre-note').textContent;
preAmount.oninput = () => { preAmount.value = money(Number(preAmount.value.replace(/\D/g, '').slice(0, 12)) || 0); };
preFeeEl.oninput = () => { let s = preFeeEl.value.replace(/[^0-9.]/g, ''); const i = s.indexOf('.'); if (i >= 0) s = s.slice(0, i + 1) + s.slice(i + 1).replaceAll('.', '').slice(0, 2); preFeeEl.value = s.slice(0, 5); };
preFeeEl.onblur = () => { if (preFeeEl.value !== '' && Number.isFinite(Number(preFeeEl.value))) preFeeEl.value = Math.min(10, Number(preFeeEl.value)).toFixed(2); };
const readMv = () => ({ pre: { k: preK(), amount: $('#pre-month').value ? Number(preAmount.value.replaceAll(',', '')) || 0 : 0, feeRate: Number(preFeeEl.value) || 0 }, amount: Number($('#mv-amount').value.replaceAll(',', '')), switchDate: $('#mv-date').value, months: mvMonthsCount(), rate: $('#mv-rate').value.trim() === '' ? NaN : Number($('#mv-rate').value), mode });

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
armReset(() => { resetInputs(); res = null; $('#results').hidden = true; $('#stale').hidden = true; $('#empty').hidden = false; view('input'); });

// 입력 확인: 빠진 것을 한 줄로 알려준다 (0·빈칸이면 계산하지 않음)
// 확인 문구 이름 → 표시할 칸
autoClear($('.mv-panel'));
const PROBLEM_EL = { '이주비 금액': () => $('#mv-amount'), '갈아타는 날': () => $('#mv-date'), '입주 예정': () => $('#mv-end'), '이주비 금리': () => $('#mv-rate'), '중간 상환 달': () => $('#pre-month') };
function problems(c, m) {
  const p = [];
  if (!valid(c)) p.push(...badFields(c).map(x => x.name));
  if (!(m.amount > 0)) p.push('이주비 금액');
  if (!m.switchDate || (valid(c) && !(m.switchDate > c.date))) p.push('갈아타는 날(대출 실행일 이후)');
  if (!(m.months >= 1 && m.months <= 120)) p.push('입주 예정(갈아타는 달 이후, 10년 이내)');
  // 무이자는 금리를 쓰지 않음. 매월·후불은 빈칸이면 확인 (0.00을 직접 넣은 건 0%로 계산)
  if (m.mode !== 'free' && (!Number.isFinite(m.rate) || m.rate < 0 || m.rate > 100)) p.push('이주비 금리');
  const pa = m.pre.amount;
  if (pa > 0 && !(m.pre.k >= 1 && m.pre.k < m.months)) p.push('중간 상환 달(갈아타는 달과 입주 사이)');
  return p;
}
// 결과를 만든 입력 그대로인지 비교하는 값 (바뀌면 '다시 계산' 띠)
const inputKey = () => JSON.stringify([read(), readMv(), method]);
let resultKey = null;
const checkStale = () => { $('#stale').hidden = !res || inputKey() === resultKey; };
function run(e, quiet) {
  e?.preventDefault();
  const c = read(), m = readMv(), p = problems(c, m), err = $('#mv-error');
  c.method = method;
  // 갈아타는 날 이미 다 갚은 주담대는 비교하지 않음
  const paidOff = !p.length && balanceAt(c, m.switchDate).balance <= 0.5;
  err.hidden = !(p.length || paidOff) || quiet;
  if (p.length || paidOff) {
    err.textContent = paidOff ? PAID_OFF : `다음 항목을 확인해 주세요: ${p.join(', ')}`;
    if (!quiet) {
      openMv(true); if (!valid(c) || paidOff) openCommon(true);
      // 고칠 칸 표시: 공통 대출 정보 → 이주비 조건 순서, 첫 칸으로 이동
      const t = [...badFields(c).map(x => x.el), ...(paidOff ? [$('#date-open'), $('#mv-date')] : []), ...p.map(name => PROBLEM_EL[name.split('(')[0]]?.()).filter(Boolean)];
      markInvalid(t, { scroll: true });
    }
    return;
  }
  markInvalid([]);
  m.feeRate = c.fee;
  loan = c; mv = m;
  res = compareRelocation(c, m);
  resultKey = inputKey(); $('#stale').hidden = true;
  sel = 0; page = 0;
  // 중간 상환액이 이주비 잔액보다 많으면 잔액까지만 갚는 걸로 계산하고 알려줌
  const preCut = res.pre && res.pre.amount < m.pre.amount;
  $('#pre-note').textContent = preCut ? `중간 상환은 남은 이주비 ${won(res.pre.amount)}까지만 갚을 수 있어 그 금액으로 계산했어요` : PRE_NOTE;
  $('#pre-note').classList.toggle('warn-note', !!preCut);
  $('#mv-summary').textContent = `이주비 ${short(m.amount)} · ${dots(m.switchDate)} ~ ${dots($('#mv-end').value + '-01')} (${m.months}개월)${res.pre ? ` · 중간 상환 ${short(res.pre.amount)}` : ''} · ${mode === 'free' ? '무이자' : `연 ${m.rate.toFixed(2)}% ${MODES[mode]}`}`;
  $('#empty').hidden = true;
  render(); view('analysis');
  if (mobile.matches) $('#analysis-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
$('#mv-form').onsubmit = run;
$('#calc-all').onclick = () => run();
$('#loan-form').onsubmit = run;

/* ===== 차이 칸: 더 싼 쪽 색, 원금은 회색 ===== */
const gap = (k, s, neutral) => {
  if (k == null || s == null) return '<td class="diff">–</td>';
  const d = s - k;
  if (Math.abs(d) < 0.5) return '<td class="diff">0원</td>';
  return `<td class="diff ${neutral ? '' : d < 0 ? 'c-sw' : 'c-keep'}">${d < 0 ? '−' : '+'}${short(Math.abs(d))}</td>`;
};

const cell = v => v == null ? '–' : won(v);
/* 손익분기 금리: 엔진이 낸 값(반올림 전) 하나를 요약표·그래프 문구가 같이 씀. 화면엔 소수 둘째 자리 반올림 */
const pct2 = v => (Math.round(v * 100) / 100).toFixed(2);
function beText(r) {
  const v = r.breakEven;
  if (v == null || !Number.isFinite(v)) return '이 조건에선 손익분기 금리를 계산할 수 없어요';
  if (Math.abs(v) < 0.005) return '이주비 금리가 <b>연 0.00%</b>일 때 두 방식 비용이 같아요';
  if (v < 0) return '수수료만으로도 유지가 더 적게 들어요. 이주비가 무이자여도 갈아타는 쪽이 더 들어요';
  return `이주비 금리가 <b>연 ${pct2(v)}%</b>보다 낮으면 갈아타는 쪽이 비용이 적어요 (매월 이자 기준)`;
}
// 비용이 같다고 보는 기준: 표의 차이 칸과 같은 0.5원
const isTie = r => Math.abs(r.saving) < 0.5;

function render() {
  const r = res, K = r.keep, S = r.sw, P = r.P;
  $('#results').hidden = false;
  $('#summary-sub').textContent = `${P}개월 · ${dots(K[0].date)} ~ ${dots(K[P].date)}${r.keepPaidOff ? ` · 주담대는 ${dots(r.keepEnd)}에 다 갚아요` : ''}`;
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
    ['이주 기간 끝 남은 원금', K[P].balance, S[P].debt, 0, 1],
    [`입주 시 정산금액 (원금${r.settle.interest ? ' + 후불 이자' : ''})`, null, r.settle.total, 0, 1]
  ];
  $('#summary-body').innerHTML = rows.map(([k, a, b, strong, neutral]) => `<tr class="${strong ? 'strong' : ''}"><th scope="row">${k}</th><td>${cell(a)}</td><td>${cell(b)}</td>${gap(a, b, neutral)}</tr>`).join('')
    + `<tr class="be-row"><th scope="row">손익분기 금리${mode === 'free' ? ' (참고)' : ''}</th><td colspan="3">${beText(r)}</td></tr>`;
  $('#settle-note').textContent = `입주 시 정산금액은 이주비를 갚거나 대환할 대상 금액이에요${r.settle.interest ? `(원금 ${won(r.settle.principal)} + 후불 이자 ${won(r.settle.interest)})` : ''}. 실제 자기자금 부담액은 입주 시 대환대출 조건에 따라 달라집니다.`;
  const sl = $('#repayment-slider'); sl.max = P;
  $('#slider-first').textContent = `갈아타는 날 (${dots(K[0].date)})`;
  $('#slider-last').textContent = `${P}개월 (${dots(K[P].date)})`;
  draw(); select(sel); details();
}

/* ===== 남은 원금 문구: 고른 시점(갈아타는 날이면 입주 시점)의 실제 잔액 기준 ===== */
function balFinding(at) {
  const r = res, i = at, K = r.keep[i], S = r.sw[i], kb = K.balance, sb = S.debt, pre = r.pre;
  const when = i === 0 ? `갈아타는 날(${dots(S.date)})` : i === r.P ? `입주 때(${dots(S.date)})` : `${i}개월째(${dots(S.date)})`;
  if (i === 0) {
    const g0 = sb - kb;
    return `${when} 유지하면 남은 주담대 <b class="c-keep">${short(kb)}</b>, 갈아타면 이주비 원금 <b class="c-sw">${short(sb)}</b>이에요.${r.cash >= 0.5 ? ` 모자란 ${short(r.cash)}은 내 돈으로 갚아요.` : ''} ${Math.abs(g0) < 0.5 ? '두 방식의 남은 원금이 같아요.' : `이주비로 갈아타면 남은 원금이 <b class="c-diff">${short(Math.abs(g0))}</b> ${g0 > 0 ? '많아요' : '적어요'}.`}`;
  }
  const keepTxt = kb < 0.5 ? '유지하면 주담대를 다 갚아 <b class="c-keep">0원</b>' : `유지하면 원금이 줄어 <b class="c-keep">${short(kb)}</b>`;
  // 이주비: 중간 상환 전에는 그대로, 상환한 달부터는 줄어든 잔액
  const swTxt = !pre ? `갈아타면 이주비 원금 <b class="c-sw">${short(sb)}</b> 그대로예요`
    : i < pre.k ? `갈아타면 중간 상환 전이라 이주비 원금 <b class="c-sw">${short(sb)}</b> 그대로예요`
    : sb < 0.5 ? `갈아타면 ${dots(r.sw[pre.k].date)} 중간 상환으로 이주비를 다 갚아 <b class="c-sw">0원</b>이에요`
    : `갈아타면 ${dots(r.sw[pre.k].date)} 중간 상환으로 이주비 원금이 ${short(r.U)}에서 <b class="c-sw">${short(sb)}</b>으로 줄었어요`;
  const g = sb - kb;
  const gapTxt = Math.abs(g) < 0.5 ? '두 방식의 남은 원금이 같아요.'
    : g > 0 ? `이주비로 갈아타면 남은 원금이 <b class="c-diff">${short(g)}</b> 많아요.`
    : `이주비로 갈아타면 남은 원금이 <b class="c-diff">${short(-g)}</b> 적어요.`;
  return `${when} ${keepTxt}, ${swTxt}. ${gapTxt}`;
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
    const kc = K.map(x => x.cum), sc = S.map(x => x.cum), save = r.saving, X = r.cross, last = X.at(-1);
    // 역전이 여러 번이면 마지막 역전 기준으로 말함
    finding = isTie(r)
      ? '두 방식의 금융비용이 동일해요. 월 납부금액과 입주 시 남은 원금을 비교해 보세요.'
      : save > 0
      ? `${r.fee >= 0.5 ? `수수료 <b>${short(r.fee)}</b>을 내고도 ` : ''}${X.length > 1 ? `중간에 유지가 더 적은 때가 있지만 <b>${last}개월째</b>부터 다시 ` : last ? `<b>${last}개월째</b>부터 ` : ''}갈아타는 쪽이 적게 들어요. ${r.P}개월 동안 <b class="c-sw">${short(save)}</b> 아껴요.`
      : `이 조건에선 주담대를 그대로 두는 쪽이 <b class="c-keep">${short(-save)}</b> 적게 들어요.${X.length > 1 ? ` ${X.at(-2)}~${last - 1}개월째만 갈아타기가 더 적고, 이주비 원금이 줄지 않아 <b>${last}개월째</b>부터 다시 유지가 적어져요.` : ''} ${beText(r)}.`;
    legend += '<span class="k-diff"><i class="box"></i><em>비용 차이</em></span>';
    o = { layers: [{ type: 'area', lower: kc.map((v, i) => Math.min(v, sc[i])), upper: kc.map((v, i) => Math.max(v, sc[i])), cls: 'gap-diff' }, { type: 'line', values: kc, cls: 'l-keep' }, { type: 'line', values: sc, cls: 'l-sw' }],
      dots: [{ values: kc, cls: 'dot-keep' }, { values: sc, cls: 'dot-sw' }],
      marks: [...X.map((k, j) => ({ i: k, label: j % 2 ? `${k}개월째 다시 유지가 더 적음` : X.length > 1 ? `${k}개월째 ${j ? '다시 ' : ''}갈아타기가 더 적어짐` : `${k}개월째부터 갈아타기가 더 적어요`, short: j ? ' ' : `${k}개월 역전` })), ...(r.pre ? [{ i: r.pre.k, label: '중간 상환', short: '중간 상환' }] : [])],
      ends: [{ values: kc, cls: 'end-keep', text: short(r.keepCost) }, { values: sc, cls: 'end-sw', text: short(r.switchCost) }],
      tip: i => head(i) + '<div><span>지금까지 비용</span><span></span></div>' + tipRow('keep', '유지', kc[i]) + tipRow('switch', '갈아타기', sc[i]) };
  } else if (tab === 'pay') {
    // 매달 꾸준히 내는 돈만 선으로. 한 번에 내는 큰 돈(수수료·내 돈 상환·후불 이자·중간 상환·원금)은 따로 표시해 축이 눌리지 않게
    const P = r.P, monthlyU = i => mode === 'monthly' ? S[i].interest - (S[i].fee || 0) : 0;
    const kp = K.map((x, i) => i ? x.total : K[1].total), sp = S.map((x, i) => monthlyU(i || 1));
    const once = [];
    if (r.fee >= 0.5) once.push({ i: 0, amt: short(r.fee), text: `갈아타는 날 ${short(r.fee)}`, what: '주담대 중도상환수수료' });
    if (r.cash) once.push({ i: 0, amt: short(r.cash), text: `갈아타는 날 ${short(r.cash)}`, what: '모자란 원금을 내 돈으로 상환, 비용 아님' });
    if (r.pre) once.push({ i: r.pre.k, amt: short(r.pre.amount + r.preFee), text: `${dots(S[r.pre.k].date)} ${short(r.pre.amount + r.preFee)}`, what: r.preFee >= 0.5 ? '이주비 중간 상환 + 수수료' : '이주비 중간 상환' });
    if (r.settle.total >= 0.5) once.push({ i: P, amt: short(r.settle.total), text: `입주 때 ${short(r.settle.total)}`, what: `입주 정산: ${[r.settle.principal >= 0.5 ? '이주비 원금' : '', r.settle.interest >= 0.5 ? '후불 이자' : ''].filter(Boolean).join(' + ')}` });
    const oneAt = i => once.filter(o => o.i === i);
    // 원금균등은 매달 줄어듦: 마지막으로 낸 달(만기가 먼저면 만기 달)까지
    const kLast = K[r.keepPaidOff || P].total;
    finding = `매달 내는 돈은 유지하면 ${loan.method === 'principal' ? `<b class="c-keep">${short(K[1].total)}에서 ${short(kLast)}</b>으로 줄고(원금균등, 원금 포함)` : `<b class="c-keep">${short(K[1].total)}</b>(원리금균등, 원금 포함)`}${r.keepPaidOff ? `, 주담대는 ${r.keepPaidOff}개월째 다 갚아요` : ''}, 갈아타면 <b class="c-sw">${short(sp[1])}</b>${mode === 'monthly' && sp[1] >= 0.5 ? '(이자만)' : ''}${r.pre && mode === 'monthly' && r.pre.k < P ? `, ${dots(S[r.pre.k].date)} 중간 상환 뒤엔 <b class="c-sw">${short(sp[r.pre.k + 1])}</b>` : ''}이에요. ${once.length ? `한 번에 내는 돈은 ${once.map(o => `<b>${o.text}</b>(${o.what})`).join(', ')}이에요.` : ''}`;
    o = { layers: [{ type: 'line', values: kp, cls: 'l-keep' }, { type: 'line', values: sp, cls: 'l-sw' }],
      dots: [{ values: kp, cls: 'dot-keep' }, { values: sp, cls: 'dot-sw' }],
      tip: i => head(i) + tipRow('keep', '유지', i ? kp[i] : 0) + tipRow('switch', '갈아타기 매달', i ? sp[i] : 0) + oneAt(i).map(o => `<div><span>+ ${o.what}</span><span>${o.amt}</span></div>`).join('') };
  } else {
    const kb = K.map(x => x.balance), sb = S.map(x => x.debt);
    finding = balFinding(sel);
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
  const rows = [
    // 갈아타는 날: 비용(수수료)과 내 돈 상환(원금)을 나눠서 보여준다. 매달 줄은 정기 납부만 (입주 정산은 아래 따로)
    ...(sel ? [['이번 달 내는 돈', k.total, s.total, 1]] : [['오늘 내는 비용 (수수료)', 0, r.fee, 1], ...(r.cash ? [['내 돈으로 갚는 원금 (비용 아님)', 0, r.cash, 0, 1]] : [])]),
    ...(sel ? [['그중 이자·수수료', k.interest, s.interest]] : []),
    ['지금까지 쓴 비용', k.cum, s.cum],
    ['남은 원금', k.balance, s.debt, 0, 1],
    // 표 높이가 바뀌지 않게 줄은 늘 두고, 값은 마지막 달에만
    [`입주 시 정산금액 (원금${r.settle.interest ? ' + 후불 이자' : ''})`, null, sel === r.P ? r.settle.total : null, 0, 1]
  ];
  if (tab === 'bal') $('#chart-finding').innerHTML = balFinding(sel);
  $('#hover-body').innerHTML = rows.map(([t, a, b, strong, neutral]) => `<tr class="${strong ? 'strong' : ''}"><th scope="row">${t}</th><td>${cell(a)}</td><td>${cell(b)}</td>${gap(a, b, neutral)}</tr>`).join('');
  charts.forEach(c => c.set(sel));
}
$('#repayment-slider').addEventListener('input', e => select(Number(e.target.value)));

/* ===== 월별 상세 (10행씩) ===== */
function details() {
  // 갈아타기는 마지막에 '입주 정산' 줄: 정산 대상 원금과 후불 이자를 나눠 보여줌 (정기 납부 줄과 섞지 않음)
  const st = res.settle, settleRow = { settle: true, date: st.date, principal: st.principal, interest: st.interest, balance: 0 };
  const rows = dm === 'keep' ? res.keep : [...res.sw, settleRow], pages = Math.ceil(rows.length / 10);
  page = Math.min(page, pages - 1);
  $('#detail-body').innerHTML = rows.slice(page * 10, page * 10 + 10).map(x => {
    const cost = x.i === 0 ? (x.fee || 0) : x.interest, pay = x.i === 0 ? (x.fee || 0) + x.principal : x.principal + x.interest;
    return `<tr${x.settle ? ' class="settle-row"' : ''}><td>${x.settle ? '입주 정산' : x.i ? x.i + '개월' : '시작'}</td><td>${ym(x.date)}</td><td>${won(x.principal)}</td><td>${won(cost)}${x.settle && st.interest ? '<small>후불 이자</small>' : ''}</td><td>${won(pay)}</td><td>${won(x.balance)}</td></tr>`;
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
    res = null; $('#results').hidden = true; $('#stale').hidden = true; $('#empty').hidden = false; openMv(true); markInvalid([], { scope: $('.mv-panel') });
  };
}

/* ===== 이주비 조건: 이자방식 비교 페이지와 공유 ===== */
function restoreMv() {
  const v = getMv();
  if (v.amount != null) $('#mv-amount').value = Number(v.amount).toLocaleString('ko-KR');
  if (v.rate === null) $('#mv-rate').value = '';
  else if (v.rate != null) $('#mv-rate').value = Number(v.rate).toFixed(2);
  if (v.start) $('#mv-date').value = v.start.length === 7 ? v.start + '-01' : v.start;
  if (v.end) $('#mv-end').value = v.end;
  if (v.preFee != null) preFeeEl.value = Number(v.preFee).toFixed(2);
  if (v.preMonth != null) { $('#pre-month').value = v.preMonth; $('#pre-month').dispatchEvent(new Event('input')); }
  if (v.preAmount != null) preAmount.value = money(Number(v.preAmount) || 0);
  ['#mv-date', '#mv-end'].forEach(id => $(id).dispatchEvent(new Event('input')));
  if (v.mode) $$('#mv-mode button').find(b => b.dataset.mode === v.mode)?.click();
}
function saveMv() {
  setMv({ amount: Number($('#mv-amount').value.replaceAll(',', '')) || 0, rate: $('#mv-rate').value.trim() === '' ? null : Number($('#mv-rate').value) || 0, start: $('#mv-date').value, end: $('#mv-end').value, mode, preFee: Number(preFeeEl.value) || 0, preMonth: $('#pre-month').value, preAmount: Number(preAmount.value.replaceAll(',', '')) || 0 });
}
restoreMv();
['input', 'click', 'focusout'].forEach(t => $('.mv-panel').addEventListener(t, () => setTimeout(saveMv), true));
['#mv-date', '#mv-end', '#pre-month'].forEach(id => $(id).addEventListener('input', saveMv));

/* ===== 상환방식 선택 (이 계산기의 공통 대출 정보에만 표시) ===== */
$('#loan-form .fee-card').insertAdjacentHTML('beforebegin', `<section class="input-card method-card"><span class="lbl" id="method-label">상환방식</span>
  <div class="mode-seg two" role="group" aria-labelledby="method-label" id="loan-method">${Object.entries(METHODS).map(([k, v]) => `<button type="button" data-m="${k}">${v}</button>`).join('')}</div>
  <p class="field-note" id="method-note"></p></section>`);
function syncMethod() {
  $$('#loan-method button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.m === method)));
  $('#method-note').textContent = method === 'equal' ? '매달 같은 금액을 내요' : '원금을 매달 똑같이 갚아서 내는 돈이 점점 줄어요';
  try { sessionStorage.setItem(MKEY, method); } catch {}
}
$$('#loan-method button').forEach(b => b.onclick = () => { method = b.dataset.m; syncMethod(); document.dispatchEvent(new Event('loan-input-changed')); });
// 공통 대출 요약 줄 끝에 상환방식 표시 (inputs.js가 요약을 다시 쓴 뒤)
document.addEventListener('loan-input-changed', () => setTimeout(() => {
  const s = $('#input-summary'), t = ` · ${METHODS[method]}`;
  if (s.firstChild?.nodeType === 3) s.firstChild.textContent = s.firstChild.textContent.replace(/ · (원리금균등|원금균등)$/, '') + t;
}));
syncMethod();

/* ===== 입력이 결과와 달라지면 '다시 계산' 띠 (상환방식 비교와 같은 방식) ===== */
document.addEventListener('loan-input-changed', () => setTimeout(checkStale));
// 입력을 고치면 지난 확인 문구는 지움 (계산하기를 누르면 다시 확인)
const clearErr = () => { $('#mv-error').hidden = true; };
document.addEventListener('loan-input-changed', clearErr);
['input', 'click'].forEach(t => $('.mv-panel').addEventListener(t, e => { if (t === 'input' || e.target.closest('button[data-mv-amt], #mv-mode button, .quick-buttons button')) clearErr(); }, true));
['input', 'click', 'focusout'].forEach(t => $('.mv-panel').addEventListener(t, () => setTimeout(checkStale), true));
$('#recalc').onclick = () => run();

/* ===== 시작: 저장된 입력으로 바로 계산 ===== */
load();
monthsNote();
amountNote();
$('.sharehint').textContent = '= 지금 갖고 있는 주담대';
run(null, true);
