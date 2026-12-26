import { createChart } from '../../common/js/charts.js';
import { won, short, dots, span } from '../../common/js/format.js';
import { getMv, setMv, mergeStart } from '../../common/js/mv-store.js';
import { mountDatePicker } from '../../common/js/datepicker.js';
import { markInvalid } from '../../common/js/invalid.js';
import { SCENARIOS, compute, prepayCase, monthsBetween, addMonths, feeRatio } from '../../common/js/relocation-modes.js';

const $ = s => document.querySelector(s);
// 기본값: 모두 0, 날짜만 오늘 (실제 개발 규칙과 같음)
const thisMonth = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; })();
const SAMPLE = { amount: 0, rate: 0, start: thisMonth, end: thisMonth, mode: 'monthly', prepay: 0, feeRate: 0, mortRate: 0, mortYears: 0 };
// 주담대 전환 비교와 공유하는 이주비 조건 불러오기
function fromStore() {
  const v = getMv(), o = { ...SAMPLE };
  for (const k of ['amount', 'rate', 'mode', 'end', 'prepay', 'mortRate', 'mortYears']) if (v[k] != null && v[k] !== '') o[k] = v[k];
  if (v.start) o.start = v.start.slice(0, 7);
  if (v.preFee != null) o.feeRate = v.preFee;
  // 입주 후 주담대를 아직 안 넣었으면 공통 대출 정보(금리·기간)로 채움
  if (!(Number(v.mortYears) > 0)) { try { const c = JSON.parse(sessionStorage.getItem('sodam-hees-loan-v1')) || {}; o.mortYears = Number(c.years) || 0; if (!(Number(v.mortRate) > 0)) o.mortRate = Number(c.rate) || 0; } catch {} }
  return o;
}
const toStore = () => setMv({ amount: st.amount, rate: st.rate, start: mergeStart(getMv().start, st.start), end: st.end, mode: st.mode, preFee: st.feeRate, prepay: st.prepay, mortRate: st.mortRate, mortYears: st.mortYears });
const DEPOSIT = 2.5; // 예금 세후 금리 가정 (%)
const CASE_STEPS = [100000, 300000, 500000, 1000000, 2000000];
const NAME = Object.fromEntries(SCENARIOS.map(s => [s.id, s.name]));
const EMPTY = document.querySelector('#mv-empty').innerHTML;
// 차이 표시: 0이면 기호 없이 0원
const signed = d => Math.abs(d) < 0.5 ? '0원' : `${d < 0 ? '−' : '+'}${short(Math.abs(d))}`;
const minus = v => v >= 0.5 ? `−${short(v)}` : '0원';

let st = fromStore(), res, chart, chartKind = 'bal', range = 'focus', focus = null, hidden = new Set(), sel = null, detailS = 'prepay';

/* ---------- 입력 ---------- */
const fields = { amount: '#f-amount', rate: '#f-rate', start: '#f-start', end: '#f-end', prepay: '#f-prepay', feeRate: '#f-fee', mortRate: '#f-mrate', mortYears: '#f-myears' };
const num = v => Number(String(v).replace(/[^\d.-]/g, '')) || 0;
const fmtMoney = v => Math.max(0, Math.round(v)).toLocaleString('ko-KR');

function fillInputs() {
  for (const [k, sel] of Object.entries(fields)) {
    const el = $(sel);
    el.value = el.dataset.money !== undefined ? fmtMoney(st[k]) : el.dataset.pct !== undefined ? Number(st[k]).toFixed(2) : st[k];
  }
  document.querySelectorAll('#f-mode button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === st.mode));
  syncRange();
  ['#f-start', '#f-end'].forEach(q => $(q).dispatchEvent(new Event('sync')));
}
// 매달 상환 슬라이더: 기본 300만원, 더 큰 금액을 넣으면 그 금액까지 늘림
function syncRange() {
  const r = $('#pp-range'), max = Math.max(3000000, Math.ceil(st.prepay / 100000) * 100000);
  r.max = max; r.value = st.prepay;
  const ends = document.querySelectorAll('.slider-ends span');
  ends[1].textContent = short(max / 2).replace(/원$/, ''); ends[2].textContent = short(max);
}
function readInputs() {
  for (const [k, sel] of Object.entries(fields)) st[k] = k === 'start' || k === 'end' ? $(sel).value : num($(sel).value);
}
document.querySelectorAll('[data-money]').forEach(el => el.addEventListener('input', () => {
  const pos = el.value.length - el.selectionStart; el.value = fmtMoney(num(el.value));
  el.setSelectionRange(el.value.length - pos, el.value.length - pos);
}));
document.querySelectorAll('[data-pct]').forEach(el => el.addEventListener('blur', () => { el.value = num(el.value).toFixed(2); }));
$('#mv-form').addEventListener('input', () => { readInputs(); syncRange(); run(); });
document.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', () => {
  const k = b.dataset.add; st[k] = Math.max(0, Math.round((st[k] + Number(b.dataset.v)) * 100) / 100);
  fillInputs(); run();
}));
document.querySelectorAll('#f-mode button').forEach(b => b.addEventListener('click', () => { st.mode = b.dataset.mode; fillInputs(); run(); }));
$('#mv-reset').addEventListener('click', () => { st = { ...SAMPLE }; focus = null; hidden.clear(); fillInputs(); run(); });
$('#pp-range').addEventListener('input', e => { st.prepay = Number(e.target.value); $('#f-prepay').value = fmtMoney(st.prepay); run(); });

// 날짜: 공통 달력(월 선택)으로 통일
const yNow = new Date().getFullYear();
mountDatePicker($('#f-start'), { mode: 'month', label: '이주비 받는 달 선택', years: [yNow - 1, yNow + 15] });
mountDatePicker($('#f-end'), { mode: 'month', label: '입주 예정 달 선택', years: [yNow - 1, yNow + 20] });
['#f-start', '#f-end'].forEach(q => { const el = $(q); el.addEventListener('sync', () => el.dispatchEvent(new Event('input'))); el.addEventListener('input', () => { readInputs(); run(); }); });

/* ---------- 계산 + 그리기 ---------- */
function opts() {
  return { amount: st.amount, rate: st.rate, months: Math.max(0, monthsBetween(st.start, st.end)), start: st.start, prepay: st.prepay, feeRate: st.feeRate, mortRate: st.mortRate, mortYears: st.mortYears };
}

function run() {
  const o = opts();
  $('#months-note').textContent = o.months > 0 ? `이주 기간 ${o.months}개월${o.months >= 12 ? ` (${span(o.months)})` : ''}` : '입주 예정이 받는 달보다 뒤여야 해요';
  toStore();
  // 빠진 입력·범위 밖 값은 계산하지 않고 안내
  const bad = [!(st.rate >= 0 && st.rate <= 100) && '이주비 금리(0~100%)', !(st.mortRate >= 0 && st.mortRate <= 100) && '입주 후 주담대 금리(0~100%)', !(Number.isInteger(st.mortYears) && st.mortYears >= 1 && st.mortYears <= 100) && '입주 후 주담대 기간(1~100년)'].filter(Boolean);
  const filled = o.months > 0 && st.amount > 0, ok = filled && !bad.length;
  // 고칠 칸 표시 (입력할 때마다 다시 판단: 고치면 바로 사라짐). 금액을 넣기 전엔 표시 안 함
  const BAD_EL = { '이주비 금리': '#f-rate', '입주 후 주담대 금리': '#f-mrate', '입주 후 주담대 기간': '#f-mrate' };
  markInvalid(st.amount > 0 ? [...(o.months > 0 ? [] : [$('#f-end')]), ...bad.map(b => $(BAD_EL[b.split('(')[0]]))] : [], { scope: $('#mv-form') });
  $('#mv-empty').innerHTML = filled ? `<strong>입력값을 확인해 주세요</strong>다음 항목을 확인해 주세요: ${bad.join(', ')}` : EMPTY;
  document.querySelectorAll('.mode-page section.analysis > :not(#mv-empty):not(.cross-link)').forEach(el => el.hidden = !ok);
  $('#mv-empty').hidden = ok;
  if (!ok) { res = null; return; }
  res = compute(o);
  if (sel == null || sel > o.months + st.mortYears * 12) sel = o.months;
  renderCards(o); renderChart(o); renderEffect(o); renderCases(o); renderDetail(o);
}

function renderCards(o) {
  const S = Object.fromEntries(SCENARIOS.map(s => [s.id, res[s.id].summary]));
  const paid = ['monthly', 'deferred', 'prepay'];
  const low = Math.min(...paid.map(id => S[id].total));
  const lows = paid.filter(id => S[id].total - low < 0.5), best = lows.length === 1 ? lows[0] : null;
  $('#sum-grid').innerHTML = SCENARIOS.map(s => {
    const x = S[s.id], d = x.total - S.deferred.total;
    const tags = [s.id === st.mode ? '<span class="tag">우리 조합</span>' : '', s.id === best ? '<span class="tag best">가장 적음</span>' : '', s.id === 'free' ? '<span class="tag">참고</span>' : ''].join('');
    const monthly = s.id === 'prepay' ? (st.prepay > 0 ? `${short(st.prepay)} + 수수료` : '아래에서 정해요') : short(x.monthlyPay);
    return `<button type="button" class="card sum-card" data-s="${s.id}" aria-pressed="${focus === s.id}">
      <div class="tags">${tags}</div>
      <h3>${s.name}</h3><span class="sdesc">${s.id === 'prepay' ? (st.prepay > 0 ? `후불 중 매달 ${short(st.prepay)} 상환` : '매달 상환액을 정하면 계산해요') : s.desc}</span>
      <span class="big-l">총 이자·수수료 (이주 + 주담대 ${st.mortYears}년)</span>
      <span class="big">${short(x.total)}</span>
      <span class="vs">${s.id === 'deferred' ? '' : `후불보다 ${signed(d)}`}</span>
      <dl>
        <dt>이주 기간 매달</dt><dd>${monthly}</dd>
        <dt>입주 때 주담대로</dt><dd class="key">${short(x.transfer)}</dd>
        <dt>이주 기간 이자·수수료</dt><dd>${short(x.relocInt + x.fees)}</dd>
        <dt>주담대 월 상환액</dt><dd>${short(x.mortPay)}</dd>
        ${s.id === 'prepay' ? `<dt>내 돈으로 갚은 원금</dt><dd>${short(x.paidPrin)}</dd>` : ''}
      </dl>
    </button>`;
  }).join('');
  document.querySelectorAll('.sum-card').forEach(c => c.addEventListener('click', () => {
    focus = focus === c.dataset.s ? null : c.dataset.s; hidden.delete(c.dataset.s); renderCards(o); renderChart(o);
  }));
}

function series(id, kind) { return kind === 'bal' ? res[id].bal : kind === 'cost' ? res[id].cost : res[id].pay; }

function renderChart(o) {
  const N = o.months, total = res.monthly.bal.length;
  const n = range === 'focus' ? Math.min(total, N + 13) : total;
  const cut = a => a.slice(0, n);
  const dates = Array.from({ length: n }, (_, i) => addMonths(st.start, i));
  const visible = SCENARIOS.filter(s => !hidden.has(s.id));
  const layers = [];
  if (chartKind === 'bal' && !hidden.has('deferred') && !hidden.has('prepay') && st.prepay > 0)
    layers.push({ type: 'area', lower: cut(res.prepay.bal), upper: cut(res.deferred.bal), cls: 'a-save' });
  // 그리는 순서: 강조된 것이 맨 위
  const order = [...visible].sort((a, b) => (a.id === focus) - (b.id === focus));
  for (const s of order) layers.push({ type: 'line', values: cut(series(s.id, chartKind)), cls: `l-${s.id}${focus && focus !== s.id ? ' dim' : ''}` });

  $('#chart-legend').innerHTML = SCENARIOS.map(s => `<button type="button" class="k-${s.id}" data-s="${s.id}" aria-pressed="${!hidden.has(s.id)}"><i></i>${s.name}</button>`).join('')
    + (chartKind === 'bal' && st.prepay > 0 ? '<span class="k-save"><i class="box"></i>매달 상환으로 줄어든 금액</span>' : '');
  document.querySelectorAll('#chart-legend button').forEach(b => b.addEventListener('click', () => {
    const id = b.dataset.s; hidden.has(id) ? hidden.delete(id) : hidden.add(id);
    if (hidden.size === SCENARIOS.length) hidden.delete(id);
    renderChart(o);
  }));

  if (sel >= n) sel = Math.min(N, n - 1);
  chart?.destroy();
  $('#chart-area').innerHTML = '';
  const lows = visible.flatMap(s => cut(series(s.id, chartKind)));
  const min = chartKind === 'bal' && range === 'focus' ? Math.min(...lows) * 0.97 : 0;
  chart = createChart($('#chart-area'), {
    n, dates, layers, min,
    dots: visible.map(s => ({ values: cut(series(s.id, chartKind)), cls: `dot-${s.id}` })),
    marks: [{ i: N, label: `입주 · 주담대 전환 (${dots(addMonths(st.start, N))})`, short: '입주' }],
    tip: i => `<b>${dots(dates[i])} · ${i <= N ? `이주 ${i}개월째` : `주담대 ${i - N}회차`}</b>` + visible.map(s =>
      `<div><span><i style="background:var(--s-${s.id})"></i>${s.name}</span><span>${short(series(s.id, chartKind)[i])}</span></div>`).join(''),
    onSelect: i => { sel = i; chart.set(i); renderHover(o); },
  });
  chart.set(sel);
  renderHover(o);
  renderFinding(o);
}

function renderHover(o) {
  const N = o.months, i = sel;
  $('#sel-date').textContent = dots(addMonths(st.start, i));
  $('#sel-period').textContent = i === 0 ? '이주비 받는 달' : i < N ? `이주 ${i}개월째` : i === N ? '입주 (주담대 전환)' : `주담대 ${i - N}회차`;
  $('#hover-body').innerHTML = SCENARIOS.map(s => `<tr><th scope="row" class="r-${s.id}">${s.name}</th>
    <td>${short(res[s.id].bal[i])}</td><td>${short(res[s.id].pay[i])}</td><td>${short(res[s.id].cost[i])}</td></tr>`).join('');
}

function renderFinding(o) {
  const S = id => res[id].summary;
  let t;
  if (chartKind === 'bal') t = `후불이면 입주 때 <b>${short(S('deferred').transfer)}</b>이 주담대로 넘어가요. ${st.prepay > 0 ? `매달 <b class="c-g">${short(st.prepay)}</b>씩 갚으면 <b>${short(S('prepay').transfer)}</b>으로 줄어요.` : '매달 갚는 금액을 정하면 얼마나 줄어드는지 보여 드려요.'} 매월·무이자는 원금 <b>${short(st.amount)}</b> 그대로예요.`;
  else if (chartKind === 'cost') t = `입주 후 ${st.mortYears}년까지 이자·수수료 합계: 매월 <b>${short(S('monthly').total)}</b>, 후불 <b>${short(S('deferred').total)}</b>, 후불+상환 <b>${short(S('prepay').total)}</b>. ${S('deferred').total - S('monthly').total >= 0.5 ? '후불은 쌓인 이자에도 주담대 이자가 붙어서 매월보다 커요.' : Math.abs(S('deferred').total - S('monthly').total) < 0.5 ? '이 조건에선 매월과 후불의 합계가 같아요.' : ''}`;
  else t = `이주 기간엔 매월 <b>${short(S('monthly').monthlyPay)}</b>, 후불·무이자 <b>0원</b>, 후불+상환 <b>${short(st.prepay)}</b>+수수료. 입주 뒤 주담대 월 상환액은 후불 <b>${short(S('deferred').mortPay)}</b>, 매월·무이자 <b>${short(S('monthly').mortPay)}</b>이에요.`;
  $('#chart-finding').innerHTML = t;
}

function renderEffect(o) {
  $('#pp-out').textContent = short(st.prepay);
  if (st.prepay <= 0) { $('#pp-effect').innerHTML = '슬라이더를 움직여 후불 기간에 매달 갚는 금액을 정해 보세요.'; return; }
  const c = prepayCase(o, st.prepay, DEPOSIT), mort = res.deferred.summary.mortPay - res.prepay.summary.mortPay;
  $('#pp-effect').innerHTML = `매달 <b>${short(st.prepay)}</b>씩 ${o.months}개월 → 원금 <b>${short(c.paid)}</b> 상환. 후불 이자 <b class="p">${minus(c.savedReloc)}</b>, 수수료 <b>${short(c.fees)}</b>, 이주 기간 순이득 <b class="g">${short(c.net)}</b> (예금이었다면 ${short(c.deposit)}).
    입주 때 주담대가 <b class="p">${short(c.transferDown)}</b> 줄어 월 상환액 <b>${short(mort)}</b>, ${st.mortYears}년 이자 <b class="p">${short(c.savedMort)}</b> 감소.`;
}

function renderCases(o) {
  $('#dep-label').textContent = `${DEPOSIT}%`;
  document.querySelectorAll('.mort-years').forEach(e => { e.textContent = st.mortYears; });
  const steps = [...new Set([...CASE_STEPS, st.prepay].filter(v => v > 0))].sort((a, b) => a - b);
  $('#cases-body').innerHTML = steps.map(v => {
    const c = prepayCase(o, v, DEPOSIT), good = c.net > c.deposit;
    return `<tr data-v="${v}" class="${v === st.prepay ? 'on' : ''}"><td>${short(v)}</td><td>${short(c.paid)}</td><td>${minus(c.savedReloc)}</td><td>${short(c.fees)}</td>
      <td><b>${short(c.net)}</b></td><td>${short(c.deposit)}</td><td class="${good ? 'verdict-y' : 'verdict-n'}">${good ? `갚는 게 ${short(c.net - c.deposit)} 유리` : `예금이 ${short(c.deposit - c.net)} 유리`}</td>
      <td class="save">${minus(c.savedMort)}</td></tr>`;
  }).join('');
  document.querySelectorAll('#cases-body tr').forEach(tr => tr.addEventListener('click', () => {
    st.prepay = Number(tr.dataset.v); fillInputs(); run();
  }));
}

function renderDetail(o) {
  $('#detail-tabs').innerHTML = SCENARIOS.map(s => `<button type="button" data-s="${s.id}" aria-pressed="${s.id === detailS}">${s.name}</button>`).join('');
  document.querySelectorAll('#detail-tabs button').forEach(b => b.addEventListener('click', () => { detailS = b.dataset.s; renderDetail(o); }));
  const r = res[detailS], s = r.summary;
  $('#detail-sub').textContent = `${NAME[detailS]} · ${o.months}개월`;
  $('#fee-note').innerHTML = detailS === 'prepay'
    ? `수수료 = 갚은 원금 × ${st.feeRate.toFixed(2)}% × (36개월 중 남은 개월 ÷ 36). 예: 1회차 ${won(Math.min(st.prepay, st.amount) * st.feeRate / 100 * feeRatio(1))}, 36회차부터 0원. 합계 <b>${won(s.fees)}</b>`
    : detailS === 'deferred' ? `매달 내는 돈은 없고, 이자 <b>${won(s.relocInt)}</b>이 쌓여 입주 때 주담대로 넘어가요.`
    : detailS === 'monthly' ? `매달 이자 <b>${won(s.monthlyPay)}</b>을 내요. 원금은 입주 때 그대로 주담대로 넘어가요.` : '이주 기간 이자는 조합이 내요.';
  $('#detail-body').innerHTML = r.rows.map(x => `<tr class="${x.k === o.months ? 'movein' : ''}"><td>${x.k}</td><td>${dots(x.date)}</td><td>${won(x.cash)}</td><td>${won(x.prin)}</td><td>${won(x.fee)}</td>
    <td>${won(x.int)}</td><td>${won(x.accrued)}</td><td>${won(x.owe)}</td></tr>`).join('')
    + `<tr class="movein"><td colspan="7">입주 · ${st.mortRate.toFixed(2)}% ${st.mortYears}년 주담대로 전환 (월 ${won(s.mortPay)})</td><td>${won(s.transfer)}</td></tr>`;
}

/* ---------- 탭 ---------- */
document.querySelectorAll('#chart-tabs button').forEach(b => b.addEventListener('click', () => {
  chartKind = b.dataset.chart; document.querySelectorAll('#chart-tabs button').forEach(x => x.setAttribute('aria-pressed', x === b)); renderChart(opts());
}));
document.querySelectorAll('#range-tabs button').forEach(b => b.addEventListener('click', () => {
  range = b.dataset.range; document.querySelectorAll('#range-tabs button').forEach(x => x.setAttribute('aria-pressed', x === b)); renderChart(opts());
}));

fillInputs();
run();
