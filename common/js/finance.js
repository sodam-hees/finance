/* 공통 금융 계산 엔진: 대출 비교·이주비·중도상환 계산기가 함께 사용 (v1.0에서 loan/js/calculator.js에서 이동) */
/* ===== 1. 순수 계산 엔진 ===== */
export function monthAt(date, offset) {
  const [y, m, d] = date.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + offset, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return `${target.getUTCFullYear()}-${String(target.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}
export function validDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
    return false;
  const d = new Date(date + 'T00:00:00Z');
  return Number.isFinite(+d) && d.toISOString().slice(0, 10) === date && Number(date.slice(0, 4)) >= 1900 && Number(date.slice(0, 4)) <= 2200;
}
export function calculate({ amount, years, rate, date }, method) {
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 999999999999 || !Number.isInteger(years) || years < 1 || years > 100 || !Number.isFinite(rate) || rate < 0 || rate > 100 || !validDate(date) || !['equal', 'principal'].includes(method))
    throw new Error('대출 조건을 확인해주세요.');
  const n = years * 12, r = rate / 1200;
  const payment = r === 0 ? amount / n : amount * r / (-Math.expm1(-n * Math.log1p(r)));
  let balance = amount, totalInterest = 0;
  const rows = [];
  for (let i = 1; i <= n; i++) {
    // 잔액의 폐쇄형 계산으로 높은 금리·장기 대출에서 누적 오차를 방지한다.
    const remaining = n - i + 1;
    const interest = balance * r;
    const next = i === n ? 0 : method === 'principal' || r === 0 ? amount * (n - i) / n : payment / r * (-Math.expm1(-(remaining - 1) * Math.log1p(r)));
    const principal = Math.max(0, balance - next);
    rows.push({
      i, date: monthAt(date, i), principal, interest, total: principal + interest, balance: next
    });
    totalInterest += interest;
    balance = next;
  }
  return {
    method, rows, amount, totalInterest, total: amount + totalInterest, payment: method === 'equal' ? payment : null, first: rows[0].total, last: rows.at(-1).total
  };
}
/* ===== 2. 연도별 집계 (달력 연도) ===== */
export function annualize(rows) {
  const groups = new Map();
  for (const row of rows) {
    const year = row.date.slice(0, 4);
    if (!groups.has(year))
      groups.set(year, {
        i: year, date: year, principal: 0, interest: 0, total: 0, balance: 0, start: row.date, end: row.date
      });
    const g = groups.get(year);
    g.principal += row.principal;
    g.interest += row.interest;
    g.total += row.total;
    g.balance = row.balance;
    g.end = row.date;
  }
  return [...groups.values()].map((g, i) => ({ ...g, i: i + 1, date: g.start.slice(0, 7) + ' ~ ' + g.end.slice(0, 7) }));
}
/* ===== 3. 두 상환 방식 비교 지표 (v1.0) ===== */
// a: 원리금균등, b: 원금균등 결과. 회차 번호(1부터)를 돌려주며, 해당 없으면 null.
export function compareInsights(a, b) {
  const n = a.rows.length;
  let crossover = null, breakeven = null, cumA = 0, cumB = 0, peakGap = 0, peakAt = null;
  const eps = 0.5; // 원 단위 반올림 이하 차이는 같은 금액으로 본다.
  const cumulative = [];
  for (let k = 0; k < n; k++) {
    const x = a.rows[k], y = b.rows[k];
    cumA += x.total;
    cumB += y.total;
    const gap = cumB - cumA;
    cumulative.push(gap);
    if (gap > peakGap + eps) { peakGap = gap; peakAt = k + 1; }
    if (crossover === null && y.total < x.total - eps) crossover = k + 1;
    if (breakeven === null && peakAt !== null && gap <= eps) breakeven = k + 1;
  }
  return {
    interestSaved: a.totalInterest - b.totalInterest,
    firstGap: b.first - a.first,
    lastGap: b.last - a.last,
    crossover,
    breakeven,
    peakGap,
    peakAt,
    cumulative
  };
}
