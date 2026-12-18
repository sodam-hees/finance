import test from 'node:test';
import assert from 'node:assert/strict';
import { compareRelocation, balanceAt, prepayFee } from '../common/js/relocation-calc.js';
import { compute, prepayCase, monthsBetween, addMonths, feeRatio, mortgage } from '../common/js/relocation-modes.js';
const near = (a, b, t = .01) => assert.ok(Math.abs(a - b) <= t, `${a} != ${b}`);

/* ===== 주담대 유지 vs 이주비 갈아타기 (relocation/) ===== */
const loan = { amount: 300000000, years: 30, rate: 4, date: '2024-12-13' };
const r = .04 / 12, P = 3e8 * r / (1 - (1 + r) ** -360);
const bal = k => 3e8 * (1 + r) ** k - P * ((1 + r) ** k - 1) / r;
const mv = { switchDate: '2026-12-13', months: 36, rate: 3.8, mode: 'monthly', feeRate: 0.75, amount: 0 };

test('갈아타기: 남은 원금과 유지 이자 (독립 공식)', () => {
  const b = balanceAt(loan, '2026-12-13');
  assert.equal(b.paid, 24);
  near(b.balance, bal(24));
  const x = compareRelocation(loan, mv);
  near(x.keepCost, P * 36 - (bal(24) - bal(60)), 1e-3);
  near(x.keep.at(-1).balance, bal(60), 1e-3);
});
test('갈아타기: 이주비 이자 + 수수료, 손익분기 금리', () => {
  const x = compareRelocation(loan, mv);
  near(x.uInt, bal(24) * .038 / 12 * 36, 1e-3);
  near(x.switchCost, x.fee + x.uInt, 1e-3);
  const y = compareRelocation(loan, { ...mv, rate: x.breakEven });
  near(y.switchCost, y.keepCost, 1e-3);
});
test('갈아타기: 중도상환수수료는 3년 동안 줄어 0', () => {
  near(prepayFee(1e8, 1, '2024-01-01', '2024-01-01').fee, 1e6);
  near(prepayFee(1e8, 1, '2024-01-01', '2025-07-02').fee, 1e6 * 1095 / 2 / 1096, 1e3);
  assert.equal(prepayFee(1e8, 1, '2024-01-01', '2027-06-01').fee, 0);
});
test('갈아타기: 이주비가 남은 원금보다 적으면 차액은 내 돈으로 갚음, 무이자는 이자 0', () => {
  const x = compareRelocation(loan, { ...mv, amount: 2e8 });
  assert.equal(x.U, 2e8);
  near(x.cash, bal(24) - 2e8);
  near(x.uInt, 2e8 * .038 / 12 * 36, 1e-3);
  assert.equal(compareRelocation(loan, { ...mv, mode: 'free' }).uInt, 0);
});

/* ===== 이주비 이자방식 비교 (interest/) ===== */
const o = { amount: 3e8, rate: 4.5, months: 52, start: '2027-08', prepay: 500000, feeRate: 1.2, mortRate: 4, mortYears: 30 };
test('이자방식: 기간·날짜·수수료 비율', () => {
  assert.equal(monthsBetween('2027-08', '2031-12'), 52);
  assert.equal(addMonths('2027-11', 3), '2028-02-01');
  assert.equal(feeRatio(0), 1); assert.equal(feeRatio(36), 0); assert.equal(feeRatio(40), 0);
  const m = mortgage(1e8, 4, 30);
  near(m.pay, 1e8 * r / (1 - (1 + r) ** -360));
  near(m.bal.at(-1), 0, 1e-3);
});
test('이자방식: 매월 = 후불 단리, 무이자는 이자 0', () => {
  const x = compute(o);
  near(x.monthly.summary.relocInt, 3e8 * .045 / 12 * 52, 1e-3);
  near(x.deferred.summary.relocInt, x.monthly.summary.relocInt, 1e-3);
  near(x.deferred.summary.transfer, 3e8 + x.deferred.summary.relocInt, 1e-3);
  near(x.monthly.summary.transfer, 3e8, 1e-3);
  assert.equal(x.free.summary.relocInt, 0);
  near(x.monthly.summary.mortInt, mortgage(3e8, 4, 30).interest, 1e-3);
});
test('이자방식: 후불 중 매달 상환 (독립 계산)', () => {
  const x = compute(o).prepay.summary;
  let p = 3e8, int = 0, fee = 0;
  for (let k = 1; k <= 52; k++) { int += p * .045 / 12; fee += 500000 * .012 * Math.max(0, 36 - k) / 36; p -= 500000; }
  near(x.relocInt, int, 1e-3);
  near(x.fees, fee, 1e-3);
  near(x.paidPrin, 2.6e7);
  near(x.transfer, p + int, 1e-3);
  const c = prepayCase(o, 500000, 3);
  near(c.net, c.savedReloc - c.fees);
  near(c.savedReloc, 500000 * .045 / 12 * (51 * 52 / 2), 1e-3);
});
test('갈아타기: 역전 후 다시 유지가 싸지는 개월', () => {
  const x = compareRelocation(loan, { ...mv, switchDate: '2027-05-01', months: 55, rate: 3.8, mode: 'deferred' });
  if (x.crossBack) {
    assert.ok(x.sw[x.crossBack].cum > x.keep[x.crossBack].cum && x.sw[x.crossBack - 1].cum <= x.keep[x.crossBack - 1].cum);
    assert.ok(x.crossBack > x.crossover);
  }
  const y = compareRelocation({ ...loan, years: 10 }, { ...mv, rate: 3.2, months: 84 });
  assert.ok(y.crossover && y.crossBack, '10년 대출을 3.2%로 84개월 쓰면 역전 후 재역전');
});
