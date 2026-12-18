/* =========================================================
   이주비 이자 방식 비교 계산 엔진 (interest/ 페이지에서 사용)
   - 매월 / 후불 / 후불 + 매달 상환 / 무이자 4가지를 같은 조건으로 계산
   - 이주 기간: 이주비 받는 달(0) ~ 입주 달(N), 한 달 간격
   - 입주 때 남은 금액(후불이면 쌓인 이자 포함)을 주담대(원리금균등)로 전환
   ========================================================= */

export const SCENARIOS = [
  { id: 'monthly', name: '매월', desc: '이자를 매달 내요' },
  { id: 'deferred', name: '후불', desc: '이자가 쌓였다가 입주 때 정산' },
  { id: 'prepay', name: '후불 + 매달 상환', desc: '후불 중 매달 원금 일부 상환' },
  { id: 'free', name: '무이자', desc: '조합이 이자를 대신 내요' },
];

/** 개월 수: '2027-08' → '2031-12' = 52 */
export function monthsBetween(a, b) {
  const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
}

export function addMonths(ym, k) {
  const [y, m] = ym.split('-').map(Number), t = y * 12 + (m - 1) + k;
  return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}-01`;
}

/** 중도상환수수료 남은 비율: 받은 달부터 36개월 동안 매달 줄어듦 */
export const feeRatio = (k, slideMonths = 36) => Math.max(0, slideMonths - k) / slideMonths;

/** 원리금균등 주담대 */
export function mortgage(amount, ratePct, years) {
  const n = Math.round(years * 12), r = ratePct / 100 / 12;
  const pay = n <= 0 ? 0 : r === 0 ? amount / n : amount * r / (1 - (1 + r) ** -n);
  const bal = [amount], cumInt = [0];
  let b = amount, ci = 0;
  for (let k = 1; k <= n; k++) {
    const int = b * r, prin = Math.min(b, pay - int);
    b = Math.max(0, b - prin); ci += int;
    bal.push(b); cumInt.push(ci);
  }
  return { pay, n, bal, cumInt, interest: ci };
}

/**
 * @param o { amount, rate(%), months, prepay(원/월), feeRate(%), mortRate(%), mortYears }
 * @returns 시나리오별 { rows[], bal[], cost[], pay[], summary }
 */
export function compute(o) {
  const N = o.months, r = o.rate / 100 / 12;
  const out = {};
  for (const s of SCENARIOS) {
    let principal = o.amount, accrued = 0, cost = 0, fees = 0, paidPrin = 0, paidInt = 0;
    const rows = [], bal = [o.amount], costArr = [0], pay = [0];
    for (let k = 1; k <= N; k++) {
      const int = s.id === 'free' ? 0 : principal * r;
      let cash = 0, prin = 0, fee = 0;
      if (s.id === 'monthly') { cash = int; paidInt += int; }
      else if (s.id === 'deferred' || s.id === 'prepay') accrued += int;
      if (s.id === 'prepay' && o.prepay > 0 && principal > 0) {
        prin = Math.min(principal, o.prepay);
        fee = prin * (o.feeRate / 100) * feeRatio(k);
        principal -= prin; paidPrin += prin; fees += fee;
        cash = prin + fee;
      }
      cost += int + fee;
      rows.push({ k, date: addMonths(o.start, k), cash, prin, int, fee, accrued, principal, owe: principal + accrued });
      bal.push(principal + accrued); costArr.push(cost); pay.push(cash);
    }
    const transfer = principal + accrued;
    const m = mortgage(transfer, o.mortRate, o.mortYears);
    for (let k = 1; k <= m.n; k++) { bal.push(m.bal[k]); costArr.push(cost + m.cumInt[k]); pay.push(m.pay); }
    const relocInt = s.id === 'monthly' ? paidInt : accrued;
    out[s.id] = {
      rows, bal, cost: costArr, pay,
      summary: {
        monthlyPay: N ? rows.reduce((a, x) => a + x.cash, 0) / N : 0,
        relocInt, fees, paidPrin, transfer,
        mortPay: m.pay, mortInt: m.interest,
        total: relocInt + fees + m.interest,
      },
    };
  }
  return out;
}

/**
 * 매달 상환액별 손익 (이주 기간 기준 + 주담대 효과)
 * 예금 비교: 같은 돈을 매달 예금에 넣었다면 입주 때까지 받을 세후 이자(단리)
 */
export function prepayCase(o, prepay, depositPct) {
  const base = compute({ ...o, prepay: 0 }).deferred.summary;
  const p = compute({ ...o, prepay }).prepay.summary;
  const rd = depositPct / 100 / 12;
  let dep = 0;
  for (let k = 1; k <= o.months; k++) {
    const paidUpTo = Math.min(prepay * k, o.amount) - Math.min(prepay * (k - 1), o.amount);
    dep += paidUpTo * rd * (o.months - k);
  }
  const savedReloc = base.relocInt - p.relocInt;
  return {
    prepay, paid: p.paidPrin, savedReloc, fees: p.fees, net: savedReloc - p.fees, deposit: dep,
    transferDown: base.transfer - p.transfer, savedMort: base.mortInt - p.mortInt,
    savedTotal: base.total - p.total,
  };
}
