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

/* ===== v1.7.2: 검토 요청서 기준 시나리오와 예외 (T01~T21) ===== */
const ref = { amount: 300000000, years: 40, rate: 5.25, date: '2026-11-05' };
const refMv = { amount: 300000000, switchDate: '2027-11-05', months: 44, rate: 4, mode: 'monthly', feeRate: 0 };
const R0 = v => Math.round(v);
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);

test('T01 기준 시나리오: 잔액·유지 이자·손익분기, 금리별 절약액', () => {
  const b = balanceAt(ref, '2027-11-05'), x = compareRelocation(ref, refMv);
  assert.equal(R0(b.payment), 1496611); assert.equal(b.paid, 12);
  assert.equal(R0(x.B), 297736723); assert.equal(R0(x.keepCost), 56459882);
  assert.equal(R0(sum(x.keep.slice(1), k => k.total)), 65850885);
  assert.equal(R0(x.keep[44].balance), 288345720);
  near(x.breakEven, 5.171733, 1e-6);
  for (const [rate, int, save] of [[0, 0, 56459882], [3, 32751040, 23708842], [4, 43668053, 12791829], [5.25, 57314319, -854438], [6, 65502079, -9042197]]) {
    const y = compareRelocation(ref, { ...refMv, rate });
    assert.equal(R0(y.uInt), int); assert.equal(R0(y.saving), save);
  }
});
test('T02 매월·후불·무이자: 총 이자 같고 지급 시점만 다름, 입주 정산 분리', () => {
  const m = compareRelocation(ref, refMv), d = compareRelocation(ref, { ...refMv, mode: 'deferred' }), f = compareRelocation(ref, { ...refMv, mode: 'free' });
  near(m.uInt, d.uInt, 1e-6);
  assert.equal(R0(m.sw[1].interest), 992456);
  assert.equal(sum(d.sw.slice(1), s => s.interest), 0);
  assert.equal(R0(d.settle.interest), 43668053); assert.equal(R0(d.settle.total), 341404776);
  assert.equal(m.settle.interest, 0); assert.equal(R0(m.settle.total), 297736723);
  assert.equal(f.uInt, 0); assert.equal(R0(f.settle.total), 297736723);
});
test('T03 이주비 금액별: 이용액 제한과 내 돈으로 갚는 금액', () => {
  for (const [amount, U, cash, int, save] of [[230000000, 230000000, 67736723, 33733333, 22726548], [300000000, 297736723, 0, 43668053, 12791829], [400000000, 297736723, 0, 43668053, 12791829]]) {
    const x = compareRelocation(ref, { ...refMv, amount });
    assert.equal(R0(x.U), U); assert.equal(R0(x.cash), cash); assert.equal(R0(x.uInt), int); assert.equal(R0(x.saving), save);
  }
});
test('T04 12개월째 5천만원 중간 상환: 다음 달부터 이자 감소', () => {
  const x = compareRelocation(ref, { ...refMv, pre: { k: 12, amount: 50000000, feeRate: 0 } });
  assert.equal(R0(x.uInt), 38334719);
  assert.equal(R0(x.sw[12].interest), 992456); assert.equal(R0(x.sw[13].interest), 825789);
});
test('T05 56개월로 연장: 전체 기간 계산', () => {
  const x = compareRelocation(ref, { ...refMv, months: 56 });
  assert.equal(x.P, 56);
  assert.equal(R0(x.keepCost), 71529147); assert.equal(R0(x.uInt), 55577522); assert.equal(R0(x.saving), 15951626);
});
test('T06 수수료 1%, 3년 일수 비례', () => {
  const x = compareRelocation(ref, { ...refMv, feeRate: 1 });
  assert.equal(R0(x.fee), 1985817); assert.equal(x.feeDays, 731);
  assert.equal(R0(x.saving), 10806012); near(x.breakEven, 4.989832, 1e-6);
});
test('T10 주담대 만기가 이주 기간 중: 이주 기간 전체 비교, 만기 뒤 유지 0원', () => {
  const l = { amount: 100000000, years: 5, rate: 4, date: '2026-01-01' };
  const x = compareRelocation(l, { amount: 100000000, switchDate: '2030-01-01', months: 36, rate: 4, mode: 'monthly', feeRate: 0 });
  const q = .04 / 12, pay = 1e8 * q / (1 - (1 + q) ** -60), b = k => 1e8 * (1 + q) ** k - pay * ((1 + q) ** k - 1) / q;
  assert.equal(x.P, 36); assert.equal(x.keepPaidOff, 12); assert.equal(x.keepEnd, '2031-01-01');
  near(x.B, b(48), 1e-3);
  near(x.keepCost, pay * 12 - b(48), 1e-3);
  for (let k = 13; k <= 36; k++) { assert.equal(x.keep[k].total, 0); assert.equal(x.keep[k].balance, 0); }
  near(x.uInt, b(48) * .04 / 12 * 36, 1e-3);
  assert.ok(Number.isFinite(x.breakEven));
});
test('T11 이미 다 갚은 주담대: 오류 없이 비교 0개월', () => {
  const l = { amount: 100000000, years: 5, rate: 4, date: '2020-01-01' };
  for (const d of ['2025-01-01', '2025-06-15']) {
    const x = compareRelocation(l, { amount: 1e8, switchDate: d, months: 24, rate: 4, mode: 'deferred', feeRate: 1 });
    assert.equal(x.B, 0); assert.equal(x.P, 0); assert.equal(x.breakEven, null); assert.deepEqual(x.cross, []);
    assert.equal(x.fee, 0);
  }
});
test('T12 양쪽 0%, 수수료 0: 비용 같음, NaN 없음, 역전 없음', () => {
  const x = compareRelocation({ ...ref, rate: 0 }, { ...refMv, rate: 0 });
  assert.equal(x.saving, 0); assert.equal(x.breakEven, 0); assert.deepEqual(x.cross, []);
});
test('T13 중간 상환액이 이주비 잔액과 같거나 많으면 잔액까지만', () => {
  for (const amount of [297736723, 400000000]) {
    const x = compareRelocation(ref, { ...refMv, pre: { k: 12, amount, feeRate: 0 } });
    assert.ok(x.pre.amount <= x.U + 1e-6); assert.ok(x.uEnd < 1e-6 && x.uEnd > -1e-6);
    assert.equal(x.sw[20].interest, 0); assert.ok(Math.abs(x.settle.total) < 1e-6);
  }
});
test('T18 원금·이자 불변식: 매월·후불·무이자, 중간 상환 포함', () => {
  for (const mode of ['monthly', 'deferred', 'free']) {
    const x = compareRelocation(ref, { ...refMv, amount: 2.3e8, mode, pre: { k: 10, amount: 3e7, feeRate: 1 } });
    near(sum(x.sw.slice(1), s => s.principal) + x.settle.principal, x.U, 1e-3);
    near(sum(x.sw.slice(1), s => s.interest - (s.fee || 0)) + x.settle.interest, x.uInt, 1e-3);
    near(sum(x.keep.slice(1), k => k.principal) + x.keep[x.P].balance, x.B, 1e-3);
    near(x.sw[x.P].cum, x.switchCost, 1e-6); near(x.saving, x.keepCost - x.switchCost, 1e-9);
  }
});
test('T19 수수료가 유지 이자보다 크면 손익분기 금리는 음수(갈아타기 불가)', () => {
  const x = compareRelocation({ amount: 3e8, years: 30, rate: 1, date: '2026-06-01' }, { ...refMv, switchDate: '2026-07-01', months: 3, feeRate: 2 });
  assert.ok(x.fee > x.keepCost && x.breakEven < 0 && x.saving < 0);
});
test('T20 역전 세 번: 모두 찾고 부호가 실제로 바뀜', () => {
  const l = { amount: 300000000, years: 30, rate: 4, date: '2024-12-13' };
  const x = compareRelocation(l, { amount: 3e8, switchDate: '2027-05-13', months: 55, rate: 3.85, mode: 'monthly', feeRate: 0, pre: { k: 50, amount: 2e8, feeRate: 0 } });
  assert.deepEqual(x.cross, [1, 45, 51]); assert.equal(x.crossover, 1); assert.equal(x.crossBack, 45);
  x.cross.forEach((k, j) => assert.ok(j % 2 ? x.sw[k].cum > x.keep[k].cum : x.sw[k].cum < x.keep[k].cum));
  assert.ok(x.saving > 0);
});
test('T21 원금균등: 남은 원금, 매달 같은 원금, 마지막 회차 0', () => {
  const l = { amount: 300000000, years: 30, rate: 4, date: '2024-12-13', method: 'principal' }, q = .04 / 12, p = 3e8 / 360;
  const b = balanceAt(l, '2027-05-13');
  assert.equal(b.paid, 29); near(b.balance, 3e8 - p * 29, 1e-3);
  const x = compareRelocation(l, { amount: 3e8, switchDate: '2027-05-13', months: 55, rate: 3.8, mode: 'monthly', feeRate: 0 });
  near(x.keep[1].principal, p, 1e-3); near(x.keep[1].interest, (3e8 - p * 29) * q, 1e-3);
  near(x.keepCost, sum(Array.from({ length: 55 }, (_, k) => k), k => (3e8 - p * (29 + k)) * q), 1e-3);
  assert.ok(x.keep[55].total < x.keep[1].total);
  // 만기가 기간 중이면 마지막 회차에 0
  const y = compareRelocation({ ...l, years: 3, date: '2024-12-13' }, { amount: 3e8, switchDate: '2026-12-13', months: 24, rate: 3, mode: 'monthly', feeRate: 0 });
  assert.equal(y.keepPaidOff, 12); near(y.keep[12].balance, 0, 1e-6); near(sum(y.keep.slice(1), k => k.principal), y.B, 1e-3);
});
