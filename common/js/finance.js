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
/* ===== 4. 기존 주담대 유지 vs 이주비로 갈아타기 (v1.7) ===== */
export const FEE_DAYS = 1095; // 중도상환수수료 부과 기간: 3년
const dayCount = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
const slide = (from, at, days = FEE_DAYS) => Math.max(0, days - dayCount(from, at)) / days; // 남은 부과 기간 비율
/**
 * loan: 기존 주담대(원리금균등) { amount, years, rate, date }
 * move: { date 갈아타는 날, months 이주 기간, rate 이주비 금리, mode 'monthly'|'deferred'|'free',
 *         compound 후불 복리 여부, feeRate 주담대 중도상환수수료율,
 *         extra 매달 추가로 갚을 이주비 원금, extraFeeRate 이주비 중도상환수수료율 }
 * 결과 배열은 0번이 갈아타는 날, m번이 m개월 뒤. cost = 수수료 + 이자(원금 제외).
 */
export function compareRelocation(loan, move) {
  const base = calculate(loan, 'equal');
  const o = { compound: false, extra: 0, extraFeeRate: 0, ...move };
  if (!validDate(o.date) || o.date < loan.date) throw new Error('갈아타는 날은 대출 실행일 이후로 입력해주세요.');
  if (!Number.isInteger(o.months) || o.months < 1 || o.months > 120) throw new Error('이주 기간은 1~120개월로 입력해주세요.');
  if (!Number.isFinite(o.rate) || o.rate < 0 || o.rate > 100) throw new Error('이주비 금리는 0~100%로 입력해주세요.');
  if (!Number.isFinite(o.feeRate) || o.feeRate < 0 || o.feeRate > 10 || !Number.isFinite(o.extraFeeRate) || o.extraFeeRate < 0 || o.extraFeeRate > 10) throw new Error('중도상환수수료율은 0~10%로 입력해주세요.');
  if (!Number.isSafeInteger(o.extra) || o.extra < 0) throw new Error('매달 추가 상환 금액을 확인해주세요.');
  if (!['monthly', 'deferred', 'free'].includes(o.mode)) throw new Error('이주비 이자 방식을 선택해주세요.');
  // 갈아타는 날까지 납부일이 지난 회차는 모두 갚은 것으로 본다.
  const elapsed = base.rows.filter(r => r.date <= o.date).length;
  if (elapsed >= base.rows.length) throw new Error('갈아타는 날에는 이미 주담대를 다 갚은 상태예요. 날짜를 확인해주세요.');
  const balance = elapsed ? base.rows[elapsed - 1].balance : loan.amount;
  const fee = balance * o.feeRate / 100 * slide(loan.date, o.date, Math.min(FEE_DAYS, dayCount(loan.date, monthAt(loan.date, loan.years * 12))));

  const keep = [{ m: 0, date: o.date, principal: 0, interest: 0, fee: 0, pay: 0, balance, unpaid: 0, cost: 0 }];
  for (let m = 1; m <= o.months; m++) {
    const r = base.rows[elapsed + m - 1] || { principal: 0, interest: 0, total: 0, balance: 0 }; // 이주 기간 중 완납
    keep.push({ m, date: monthAt(o.date, m), principal: r.principal, interest: r.interest, fee: 0, pay: r.total, balance: r.balance, unpaid: 0, cost: keep[m - 1].cost + r.interest });
  }
  const change = switchSchedule(o, balance, fee);
  const last = change.at(-1);
  const res = {
    elapsed, balance, fee, keep, change, flips: flips(keep, change),
    keepInterest: keep.at(-1).cost, keepTotal: keep.at(-1).cost, keepEnd: keep.at(-1).balance,
    changeInterest: change.reduce((s, r) => s + r.interest, 0), changeFees: change.reduce((s, r) => s + r.fee, 0),
    changeTotal: last.cost, changeEnd: last.balance + last.unpaid, changeUnpaid: last.unpaid,
    breakEvenRate: null
  };
  // 총 비용이 같아지는 이주비 금리(연 %): 비용은 금리에 대해 증가하므로 이분법. 0%에서도 비싸면 null.
  if (o.mode !== 'free') {
    const costAt = rate => switchSchedule({ ...o, rate }, balance, fee).at(-1).cost;
    if (costAt(0) <= res.keepTotal) {
      let lo = 0, hi = 100;
      for (let k = 0; k < 60; k++) { const mid = (lo + hi) / 2; if (costAt(mid) <= res.keepTotal) lo = mid; else hi = mid; }
      res.breakEvenRate = lo;
    }
  }
  return res;
}
// 이주비 일정: 매달 말 이자 발생 → 추가 상환(원금, 수수료 부과). 후불은 이자가 쌓였다가 끝에 한 번에.
function switchSchedule(o, balance, fee) {
  const r = (o.mode === 'free' ? 0 : o.rate) / 1200, extra = o.mode === 'free' ? 0 : o.extra;
  const rows = [{ m: 0, date: o.date, principal: 0, interest: 0, fee, pay: fee, balance, unpaid: 0, cost: fee }];
  let bal = balance, unpaid = 0, cost = fee;
  for (let m = 1; m <= o.months; m++) {
    const date = monthAt(o.date, m);
    const interest = (bal + (o.mode === 'deferred' && o.compound ? unpaid : 0)) * r;
    const principal = Math.min(extra, bal);
    const pfee = principal * o.extraFeeRate / 100 * slide(o.date, date);
    if (o.mode === 'deferred') unpaid += interest;
    bal -= principal;
    cost += interest + pfee;
    rows.push({ m, date, principal, interest, fee: pfee, pay: principal + pfee + (o.mode === 'monthly' ? interest : 0), balance: bal, unpaid, cost });
  }
  return rows;
}
// 더 싼 쪽이 바뀌는 개월 (원 단위 이하 차이는 무시)
function flips(keep, change) {
  const out = [];
  let cheaper = null;
  for (let m = 0; m < keep.length; m++) {
    const d = change[m].cost - keep[m].cost;
    if (Math.abs(d) < 0.5) continue;
    const now = d < 0 ? 'change' : 'keep';
    if (cheaper && now !== cheaper) out.push({ m, to: now });
    cheaper = now;
  }
  return out;
}
