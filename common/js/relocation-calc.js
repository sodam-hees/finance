/* 주담대 유지 vs 이주비 갈아타기: 순수 계산 (relocation/ 페이지에서 사용) */
import { calculate, monthAt } from './finance.js';

const DAY = 86400000;
const t = d => Date.parse(d + 'T00:00:00Z');

/** 갈아타는 날 기준 남은 원금: 그날까지 낸 회차를 뺀 잔액 (loan.method: 'equal' 원리금균등 | 'principal' 원금균등) */
export function balanceAt(loan, date) {
  const rows = calculate(loan, loan.method === 'principal' ? 'principal' : 'equal').rows;
  let bal = loan.amount, paid = 0;
  for (const r of rows) { if (r.date > date) break; bal = r.balance; paid = r.i; }
  return { balance: bal, paid, payment: rows[0].total, left: rows.length - paid, rows, end: rows.at(-1).date };
}

/** 누적 비용 차이(갈아타기 − 유지)의 부호가 바뀌는 개월들. 0.5원 안쪽 동률은 바뀐 걸로 보지 않음 */
export function crossings(keep, sw) {
  const out = []; let cheaper = false;
  for (let k = 1; k < keep.length; k++) {
    const d = sw[k].cum - keep[k].cum;
    if (!cheaper && d < -0.5) { cheaper = true; out.push(k); }
    else if (cheaper && d > 0.5) { cheaper = false; out.push(k); }
  }
  return out;
}

/** 중도상환수수료: 실행일부터 3년 동안 매일 줄어 0이 됨 */
export function prepayFee(balance, feeRate, loanDate, switchDate, years = 3) {
  const end = t(monthAt(loanDate, years * 12)), start = t(loanDate), now = t(switchDate);
  const ratio = Math.max(0, Math.min(1, (end - now) / (end - start)));
  return { fee: balance * feeRate / 100 * ratio, days: Math.max(0, Math.round((end - now) / DAY)), ratio };
}

/**
 * @param loan  { amount, years, rate, date } 기존 주담대(공통 대출 정보)
 * @param mv    { switchDate, months, rate, mode: 'monthly'|'deferred'|'free', feeRate }
 * 0번 = 갈아타는 날, 1~P번 = 그 뒤 매달
 */
export function compareRelocation(loan, mv) {
  const now = balanceAt(loan, mv.switchDate);
  // 비교 기간 = 이주 기간 전체. 주담대가 먼저 끝나면 그 뒤 유지 쪽은 0원
  const B = now.balance, P = B > 0.5 ? mv.months : 0;
  // 이주비를 받는 날 주담대를 전부 갚는 조건을 가정함.
  // 이주비 U가 남은 원금 B보다 적으면 모자란 cash는 갈아타는 날 내 돈으로 갚는다고 본다(원금이라 비용 아님).
  // 이주비가 더 많으면 남는 금액은 안 받는 걸로 본다.
  const amt = mv.amount > 0 ? mv.amount : B, U = B - amt < 1 ? B : amt, cash = B - U, R = 0;
  const r1 = loan.rate / 1200, r2 = mv.mode === 'free' ? 0 : mv.rate / 1200;
  const rPay = 0;
  const { fee, days } = prepayFee(B, mv.feeRate, loan.date, mv.switchDate);
  const keep = [{ i: 0, date: mv.switchDate, principal: 0, interest: 0, total: 0, balance: B, cum: 0 }];
  const sw = [{ i: 0, date: mv.switchDate, principal: cash, interest: 0, fee, total: fee + cash, balance: U, debt: U, cum: fee }];
  // 이주비 중간 상환(선택, 1번): pre = { k: 몇 개월째, amount, feeRate } — 수수료는 이주비 받은 날부터 3년간 매일 줄어듦
  const pre = mv.pre && mv.pre.k >= 1 && mv.pre.k < P && mv.pre.amount > 0 ? { ...mv.pre, amount: Math.min(mv.pre.amount, U) } : null;
  const preFee = pre ? prepayFee(pre.amount, pre.feeRate || 0, mv.switchDate, monthAt(mv.switchDate, pre.k)).fee : 0;
  let u = U, uMonths = 0;
  let bal = B, rb = R, kc = 0, sc = fee, accrued = 0, restInt = 0, uInt = 0;
  for (let k = 1; k <= P; k++) {
    const date = monthAt(mv.switchDate, k);
    // 유지: 내 상환방식(원리금균등/원금균등) 일정 그대로 이어서 갚음. 만기 뒤엔 0원
    const row = now.rows[now.paid + k - 1], ki = row ? row.interest : 0, kp = row ? row.principal : 0;
    bal = row ? row.balance : 0; kc += ki;
    keep.push({ i: k, date, principal: kp, interest: ki, total: kp + ki, balance: bal, cum: kc });
    // 갈아타기: 남은 주담대(R) 원리금 + 이주비(U) 이자, U 원금은 마지막에 한 번에
    const ri = rb * r1, rp = Math.min(rb, rPay - ri);
    rb -= rp; restInt += ri;
    const ui = u * r2; accrued += ui; uInt += ui; sc += ui + ri; uMonths += u;
    // 매달 정기 납부: 매월 방식만 이자를 냄. 후불 이자와 이주비 원금은 아래 '입주 정산'으로 따로
    const paidU = mv.mode === 'monthly' ? ui : 0;
    // 중간 상환 달: 그달 이자까지 낸 뒤 원금 일부 + 수수료
    const isPre = pre && k === pre.k, pp = isPre ? pre.amount : 0, pf = isPre ? preFee : 0;
    if (isPre) { u -= pp; sc += pf; }
    sw.push({ i: k, date, principal: rp + pp, interest: paidU + ri + pf, fee: pf, total: paidU + ri + rp + pp + pf, balance: u + rb, debt: u + rb, cum: sc, pre: isPre });
  }
  // 입주 정산 = 정산 대상 원금(이주비 잔액) + 미지급 후불 이자. 갚거나 대환할 대상 금액이지 모두 내 돈이라는 뜻은 아님
  const settleInterest = mv.mode === 'deferred' ? accrued : 0;
  const settle = { date: P ? sw[P].date : mv.switchDate, principal: u, interest: settleInterest, total: u + settleInterest };
  // 주담대가 이주 기간 안에 끝나면 그 개월(없으면 null)
  const keepPaidOff = P && now.left <= P ? now.left : null;
  const keepCost = kc, switchCost = sc;
  // 손익분기 이주비 금리(반올림 전 값): 수수료 + 남은 주담대 이자 + 이주비 이자 = 유지 이자. 이주비 원금×기간이 0이면 계산 불가(null)
  const breakEven = uMonths > 0 ? (keepCost - fee - preFee - restInt) / (uMonths / 12) * 100 : null;
  // 누적 비용 역전: 처음 갈아타기가 더 적어지는 달(crossover), 다시 유지가 더 적어지는 달(crossBack), 전체 목록(cross)
  const cross = crossings(keep, sw), crossover = cross[0] ?? null, crossBack = cross[1] ?? null;
  return { B, U, R, cash, pre, preFee, uEnd: u, settle, keepPaidOff, keepEnd: now.end, extra: Math.max(0, (mv.amount || 0) - B), P, fee, feeDays: days, payment: now.payment, paid: now.paid, keep, sw, keepCost, switchCost, uInt, restInt, saving: keepCost - switchCost, breakEven, crossover, crossBack, cross };
}
