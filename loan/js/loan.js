/* =========================================================
   대출 상환방식 비교 계산기 v1.0
   계산: common/js/finance.js · 입력: common/js/inputs.js
   표시 형식: common/js/format.js · 그래프: common/js/charts.js
   ========================================================= */
import { calculate, annualize, compareInsights } from '../../common/js/finance.js';
import { read, valid, load, resetInputs, armReset, markCommon } from '../../common/js/inputs.js';
import { won, short, ym, dots, monthText } from '../../common/js/format.js';
import { createChart } from '../../common/js/charts.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const workspace = $('.workspace');
const mobile = matchMedia('(max-width: 900px)');
const pageSize = 10;
let result = null, ins = null, series = null;
let selectedIndex = 0, chartTab = 'payment', charts = [];
let detailMethod = 'equal', unit = 'month', page = 0;

/* ===== 1. 입력 패널 접기 (모바일) ===== */
function view(v) {
  workspace.dataset.view = v;
  const open = v === 'input';
  $('#input-toggle').setAttribute('aria-expanded', String(open));
  $('#loan-form').hidden = !open;
  $('#input-summary').hidden = open;
}
// 계산 후에는 입력을 한 줄 요약으로 접고, 요약이나 버튼을 누르면 다시 펼친다 (PC·모바일 공통)
$('#input-toggle').onclick = () => view(workspace.dataset.view === 'input' && result ? 'analysis' : 'input');
$('#input-summary').onclick = () => view('input');
$('#input-summary').title = '눌러서 대출 정보 수정';

function showEmpty() {
  result = null;
  charts.forEach(c => c.destroy()); charts = [];
  $('#results').hidden = true;
  $('#stale').hidden = true;
  $('#empty').hidden = false;
  view('input');
}
armReset(() => { resetInputs(); showEmpty(); });

$('#loan-form').onsubmit = e => {
  e.preventDefault();
  const c = read();
  if (!valid(c)) {
    view('input');
    const err = $('#error');
    err.textContent = `다음 항목을 확인해 주세요: ${markCommon(true).join(', ')}`;
    err.hidden = false;
    return;
  }
  result = { ...c, equal: calculate(c, 'equal'), principal: calculate(c, 'principal') };
  ins = compareInsights(result.equal, result.principal);
  series = buildSeries();
  selectedIndex = 0; detailMethod = 'equal'; unit = 'month'; page = 0;
  $('#detail-section').open = false;
  render();
  view('analysis');
  if (mobile.matches) $('#analysis-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
};
$('#recalc').onclick = () => $('#loan-form').requestSubmit();

/* ===== 2. 그래프용 시리즈 ===== */
function buildSeries() {
  const out = {};
  for (const m of ['equal', 'principal']) {
    const rows = result[m].rows;
    let cum = 0;
    out[m] = {
      total: rows.map(r => r.total),
      principal: rows.map(r => r.principal),
      balance: rows.map(r => r.balance),
      cumInterest: rows.map(r => (cum += r.interest))
    };
  }
  out.dates = result.equal.rows.map(r => r.date);
  return out;
}

/* ===== 3. 결과 렌더링 ===== */
// 차이 = 원금균등 − 원리금균등. 내는 돈 행만 색(+ 빨강 / − 초록), 원금·잔액(neutral)은 회색
const gapCell = (a, b, neutral) => {
  const d = b - a;
  if (Math.abs(d) < 0.5) return '<td class="diff">0원</td>';
  return `<td class="diff ${neutral ? '' : d < 0 ? 'less' : 'more'}">${d < 0 ? '−' : '+'}${short(Math.abs(d))}</td>`;
};

function render() {
  const c = result, a = c.equal, b = c.principal, n = a.rows.length;
  $('#results').hidden = false;
  $('#empty').hidden = true;
  $('#stale').hidden = true;

  // 전체 요약
  $('#summary-principal').textContent = `대출 원금 ${won(c.amount)}`;
  const sums = [['첫 회차 상환액', a.first, b.first], ['마지막 회차 상환액', a.last, b.last], ['총 대출 이자', a.totalInterest, b.totalInterest, 1], ['총 상환 금액', a.total, b.total, 1]];
  $('#summary-body').innerHTML = sums.map(([k, x, y, strong]) => `<tr class="${strong ? 'strong' : ''}"><th scope="row">${k}</th><td>${won(x)}</td><td>${won(y)}</td>${gapCell(x, y)}</tr>`).join('');

  // 슬라이더
  const slider = $('#repayment-slider');
  slider.max = n;
  $('#slider-first').textContent = `1회차 (${dots(a.rows[0].date)})`;
  $('#slider-last').textContent = `${n}회차 (${dots(a.rows.at(-1).date)})`;

  drawCharts();
  updateSelection(0);
  syncTabs();
  renderDetails();
}

/* ===== 4. 그래프 ===== */
const tipRow = (cls, label, v) => `<div><span><i style="background:var(--${cls})"></i>${label}</span><span>${won(v)}</span></div>`;
function drawCharts() {
  charts.forEach(c => c.destroy()); charts = [];
  const area = $('#chart-area'), A = series.equal, B = series.principal, n = A.total.length, a = result.equal, b = result.principal;
  const dates = series.dates, onSelect = i => updateSelection(i);
  const legendLines = '<span class="k-eq"><i></i><em>원리금균등</em></span><span class="k-pr"><i></i><em>원금균등</em></span>';
  const head = i => `<b>${i + 1}회차 · ${dots(dates[i])}</b>`;
  let finding = '', legend = legendLines;
  area.innerHTML = '';
  const host = (cls = '') => { const d = document.createElement('div'); d.className = 'chart ' + cls; area.append(d); return d; };

  if (chartTab === 'payment') {
    finding = Math.abs(ins.interestSaved) < 0.5 ? '두 방식의 월 상환액이 같아요.'
      : `원리금균등은 매달 <b class="c-eq">${short(a.payment)}</b>으로 같고, 원금균등은 <b class="c-pr">${short(b.first)}에서 ${short(b.last)}</b>까지 줄어요.`;
    charts.push(createChart(host(), {
      n, dates, onSelect,
      layers: [{ type: 'line', values: A.total, cls: 'l-eq' }, { type: 'line', values: B.total, cls: 'l-pr' }],
      dots: [{ values: A.total, cls: 'dot-eq' }, { values: B.total, cls: 'dot-pr' }],
      marks: ins.crossover ? [{ i: ins.crossover - 1, label: `${ins.crossover}회차부터 원금균등이 더 적어요`, short: `${ins.crossover}회차 역전` }] : [],
      ends: [{ values: A.total, cls: 'end-eq', text: short(a.last) }, { values: B.total, cls: 'end-pr', text: short(b.last) }],
      tip: i => head(i) + tipRow('equal', '원리금균등', A.total[i]) + tipRow('principal', '원금균등', B.total[i])
    }));
  } else if (chartTab === 'interest') {
    const at = Math.min(n, 120) - 1;
    finding = `만기까지 쌓이는 이자 차이는 <b class="c-diff">${short(ins.interestSaved)}</b>${n > 120 ? `, 10년 시점에도 이미 <b class="c-diff">${short(A.cumInterest[at] - B.cumInterest[at])}</b> 차이가 나요.` : '이에요.'} 보라색 부분이 원금균등으로 아끼는 이자예요.`;
    legend += '<span class="k-diff"><i class="box"></i><em>아끼는 이자</em></span>';
    charts.push(createChart(host(), {
      n, dates, onSelect,
      layers: [{ type: 'area', lower: B.cumInterest, upper: A.cumInterest, cls: 'gap' }, { type: 'line', values: A.cumInterest, cls: 'l-eq' }, { type: 'line', values: B.cumInterest, cls: 'l-pr' }],
      dots: [{ values: A.cumInterest, cls: 'dot-eq' }, { values: B.cumInterest, cls: 'dot-pr' }],
      ends: [{ values: A.cumInterest, cls: 'end-eq', text: short(a.totalInterest) }, { values: B.cumInterest, cls: 'end-pr', text: short(b.totalInterest) }],
      tip: i => head(i) + '<div><span>누적 이자</span><span></span></div>' + tipRow('equal', '원리금균등', A.cumInterest[i]) + tipRow('principal', '원금균등', B.cumInterest[i])
    }));
  } else if (chartTab === 'balance') {
    let gi = 0;
    for (let i = 0; i < n; i++) if (A.balance[i] - B.balance[i] > A.balance[gi] - B.balance[gi]) gi = i;
    const g = A.balance[gi] - B.balance[gi];
    finding = g < 0.5 ? '두 방식의 대출 잔액이 같아요.'
      : `원금균등은 원금을 더 빨리 줄여요. 잔액 차이는 <b>${gi + 1}회차(${monthText(dates[gi])})</b>에 <b class="c-diff">${short(g)}</b>으로 가장 커요.`;
    if (g >= 0.5) legend += '<span class="k-diff"><i class="box"></i><em>잔액 차이</em></span>';
    charts.push(createChart(host(), {
      n, dates, onSelect,
      layers: [{ type: 'area', lower: B.balance, upper: A.balance, cls: 'gap' }, { type: 'line', values: A.balance, cls: 'l-eq' }, { type: 'line', values: B.balance, cls: 'l-pr' }],
      dots: [{ values: A.balance, cls: 'dot-eq' }, { values: B.balance, cls: 'dot-pr' }],
      marks: g >= 0.5 ? [{ i: gi, label: `잔액 차이 최대 ${short(g)}`, short: `최대 ${short(g)}` }] : [],
      tip: i => head(i) + '<div><span>남은 잔액</span><span></span></div>' + tipRow('equal', '원리금균등', A.balance[i]) + tipRow('principal', '원금균등', B.balance[i])
    }));
  } else {
    const r0 = a.rows[0], p0 = b.rows[0];
    finding = `첫 달 상환액 중 이자 비중은 원리금균등 <b>${Math.round(r0.interest / r0.total * 100)}%</b>, 원금균등 <b>${Math.round(p0.interest / p0.total * 100)}%</b>예요. 두 그래프는 같은 눈금이에요.`;
    legend = '<span class="k-rp"><i class="box"></i><em>상환 원금</em></span><span class="k-eq"><i class="box"></i><em>원리금균등 이자</em></span><span class="k-pr"><i class="box"></i><em>원금균등 이자</em></span>';
    const max = Math.max(...A.total, ...B.total);
    const grid = document.createElement('div'); grid.className = 'stack-grid'; area.append(grid);
    for (const [m, S, cls, name] of [['equal', A, 'f-eq', '원리금균등'], ['principal', B, 'f-pr', '원금균등']]) {
      const col = document.createElement('div'), wrap = document.createElement('div'), h = document.createElement('div');
      col.innerHTML = `<h4 class="${m === 'principal' ? 'pr' : ''}"><i></i>${name}</h4>`;
      wrap.className = 'chart-wrap'; h.className = 'chart small';
      wrap.append(h); col.append(wrap); grid.append(col);
      const rows = result[m].rows;
      charts.push(createChart(h, {
        n, dates, onSelect, max,
        layers: [{ type: 'area', upper: S.principal, cls: 'f-rp' }, { type: 'area', lower: S.principal, upper: S.total, cls: cls }],
        dots: [{ values: S.total, cls: m === 'equal' ? 'dot-eq' : 'dot-pr' }, { values: S.principal, cls: 'dot-rp' }],
        tip: i => head(i) + tipRow('repaid', '원금', rows[i].principal) + tipRow(m, '이자', rows[i].interest)
      }));
    }
  }
  $('#chart-finding').innerHTML = finding;
  $('#chart-legend').innerHTML = legend;
  charts.forEach(c => c.set(selectedIndex));
}
$$('#chart-tabs button').forEach(btn => btn.onclick = () => {
  chartTab = btn.dataset.chart;
  $$('#chart-tabs button').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
  if (result) drawCharts();
});

/* ===== 5. 회차 선택: 슬라이더 · 그래프 · 표 연동 ===== */
function updateSelection(index) {
  if (!result) return;
  const a = result.equal.rows, b = result.principal.rows;
  selectedIndex = Math.max(0, Math.min(a.length - 1, index));
  const x = a[selectedIndex], y = b[selectedIndex], slider = $('#repayment-slider');
  slider.value = selectedIndex + 1;
  slider.setAttribute('aria-valuetext', `${x.i}회차 ${dots(x.date)}`);
  $('#selected-period').textContent = `${x.i}회차 / ${a.length}회차`;
  $('#selected-date').textContent = monthText(x.date);
  const ci = [series.equal.cumInterest[selectedIndex], series.principal.cumInterest[selectedIndex]];
  // 다섯 번째 값: 색상 없이 표시(원금·잔액은 많고 적음이 곧 유불리가 아님)
  const rows = [['월 상환 금액', x.total, y.total, 1], ['상환 원금', x.principal, y.principal, 0, 1], ['상환 이자', x.interest, y.interest], ['남은 대출 잔액', x.balance, y.balance, 0, 1], ['지금까지 낸 이자', ci[0], ci[1]]];
  $('#hover-body').innerHTML = rows.map(([k, p, q, strong, neutral]) => `<tr class="${strong ? 'strong' : ''}"><th scope="row">${k}</th><td>${won(p)}</td><td>${won(q)}</td>${gapCell(p, q, neutral)}</tr>`).join('');
  charts.forEach(c => c.set(selectedIndex));
}
$('#repayment-slider').addEventListener('input', e => updateSelection(Number(e.target.value) - 1));

/* ===== 6. 상세 상환 일정 (월별/연도별, 페이지) ===== */
function syncTabs() {
  $$('[data-group=detail] button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.method === detailMethod)));
  $$('[data-unit]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.unit === unit)));
}
$$('[data-group=detail] button').forEach(b => b.onclick = () => { detailMethod = b.dataset.method; page = 0; syncTabs(); renderDetails(); });
$$('[data-unit]').forEach(b => b.onclick = () => { unit = b.dataset.unit; page = 0; syncTabs(); renderDetails(); });
function renderDetails() {
  if (!result) return;
  const rows = unit === 'month' ? result[detailMethod].rows : annualize(result[detailMethod].rows), pages = Math.ceil(rows.length / pageSize);
  page = Math.min(page, pages - 1);
  $('#detail-body').innerHTML = rows.slice(page * pageSize, (page + 1) * pageSize).map(r => `<tr><td>${r.i}${unit === 'year' ? '년' : '회'}</td><td>${unit === 'month' ? ym(r.date) : r.date}</td><td>${won(r.principal)}</td><td>${won(r.interest)}</td><td>${won(r.total)}</td><td>${won(r.balance)}</td></tr>`).join('');
  $('#page-no').textContent = `${page + 1} / ${pages}`;
  $('#prev').disabled = page === 0;
  $('#next').disabled = page + 1 >= pages;
}
$('#prev').onclick = () => { page = Math.max(0, page - 1); renderDetails(); };
$('#next').onclick = () => { page++; renderDetails(); };

/* ===== 6-1. 결론 · 그래프 카드 접기/펼치기 (기본 펼침) ===== */
$$('.fold-toggle').forEach(btn => btn.onclick = () => {
  const card = btn.closest('.card'), open = card.classList.toggle('is-collapsed') === false;
  btn.setAttribute('aria-expanded', String(open));
});

/* ===== 7. 시작 / 복원 / 입력 변경 ===== */
load();
if (valid(read())) $('#loan-form').requestSubmit();
document.addEventListener('loan-restored', () => { if (valid(read())) $('#loan-form').requestSubmit(); else showEmpty(); });
document.addEventListener('loan-input-changed', () => {
  if (!result) return;
  const c = read();
  $('#stale').hidden = !['amount', 'years', 'rate', 'date'].some(k => c[k] !== result[k]);
});
