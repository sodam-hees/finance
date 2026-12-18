import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate, annualize, monthAt, validDate } from '../common/js/finance.js';
const c = {
  amount: 300000000, years: 30, rate: 4, date: '2026-12-12'
};
const near = (a, b, t = .01) => assert.ok(Math.abs(a - b) <= t, `${a} != ${b}`);
test('원리금균등 독립 공식', () => {
  const a = calculate(c, 'equal'), r = .04 / 12, p = c.amount * r / (1 - (1 + r) ** -360);
  near(a.payment, p);
  near(a.totalInterest, p * 360 - c.amount);
  near(a.rows[0].total, p);
  near(a.rows.at(-1).total, p);
  assert.equal(a.rows.length, 360);
});
test('원금균등 독립 공식', () => {
  const a = calculate(c, 'principal');
  near(a.first, 1833333.3333333);
  near(a.last, 836111.111111);
  near(a.totalInterest, 180500000);
});
test('무이자', () => {
  for (const m of ['equal', 'principal']) {
    const a = calculate({
      ...c, amount: 12000000, years: 1, rate: 0
    }, m);
    near(a.first, 1000000);
    near(a.totalInterest, 0);
  }
});
test('12% 기준', () => {
  const a = calculate({
    ...c, amount: 12000000, years: 1, rate: 12
  }, 'principal');
  near(a.first, 1120000);
  near(a.last, 1010000);
  near(a.totalInterest, 780000);
});
test('월말·윤년', () => {
  assert.equal(monthAt('2028-01-31', 1), '2028-02-29');
  assert.equal(monthAt('2028-01-31', 2), '2028-03-31');
  assert.equal(validDate('2026-02-30'), false);
  assert.equal(monthAt(c.date, 360), '2056-12-12');
});
test('장기·고금리·낮은 금리 불변조건', () => {
  for (const rate of [0, .01, 4, 12, 100])
    for (const years of [1, 30, 100])
      for (const m of ['equal', 'principal']) {
        const a = calculate({ ...c, rate, years }, m);
        near(a.rows.reduce((s, x) => s + x.principal, 0), c.amount, .05);
        assert.equal(a.rows.at(-1).balance, 0);
        for (const x of a.rows) {
          assert.ok(x.balance >= 0 && x.interest >= 0 && x.principal >= 0);
          near(x.total, x.interest + x.principal);
        }
      }
});
test('연도별 합계', () => {
  const a = calculate({ ...c, date: '2026-06-12' }, 'equal'), y = annualize(a.rows);
  assert.equal(y[0].date, '2026-07 ~ 2026-12');
  near(y.reduce((s, x) => s + x.principal, 0), c.amount);
  near(y.reduce((s, x) => s + x.interest, 0), a.totalInterest);
});
test('잘못된 입력 차단', () => {
  for (const patch of [{ amount: 0 }, { amount: -1 }, { years: 0 }, { years: 1.5 }, { rate: -1 }, { rate: NaN }, { date: '2026-02-30' }])
    assert.throws(() => calculate({ ...c, ...patch }, 'equal'));
});
import { compareInsights } from '../common/js/finance.js';
test('비교 지표: 역전 회차와 누적 손익분기', () => {
  const a = calculate(c, 'equal'), b = calculate(c, 'principal'), s = compareInsights(a, b);
  near(s.interestSaved, a.totalInterest - b.totalInterest);
  near(s.firstGap, b.first - a.first);
  // 원금균등 월 상환액이 원리금균등보다 처음 작아지는 회차
  assert.ok(b.rows[s.crossover - 1].total < a.rows[s.crossover - 1].total);
  assert.ok(b.rows[s.crossover - 2].total >= a.rows[s.crossover - 2].total);
  // 누적 납입액 차이는 최대점(=crossover 직전) 이후 줄어 손익분기에서 0 이하
  assert.equal(s.peakAt, s.crossover - 1);
  assert.ok(s.cumulative[s.breakeven - 1] <= .5 && s.cumulative[s.breakeven - 2] > .5);
  near(s.cumulative.at(-1), b.total - a.total, .05);
});
test('비교 지표: 무이자는 차이 없음', () => {
  const z = { ...c, rate: 0 }, s = compareInsights(calculate(z, 'equal'), calculate(z, 'principal'));
  assert.equal(s.crossover, null);
  assert.equal(s.breakeven, null);
  near(s.interestSaved, 0);
});
