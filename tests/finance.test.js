import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate, annualize, monthAt, validDate, compareRelocation } from '../common/js/finance.js';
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
/* ===== 기존 주담대 유지 vs 이주비 갈아타기 ===== */
const loan = { amount: 300000000, years: 30, rate: 4, date: '2024-12-13' };
const move = { date: '2026-12-13', months: 36, rate: 3.8, mode: 'monthly', feeRate: 0.75 };
test('갈아타기: 독립 공식과 일치', () => {
  const x = compareRelocation(loan, move), r = .04 / 12, p = 3e8 * r / (1 - (1 + r) ** -360);
  const bal = k => 3e8 * (1 + r) ** k - p * ((1 + r) ** k - 1) / r;
  assert.equal(x.elapsed, 24);
  near(x.balance, bal(24));
  near(x.keepInterest, p * 36 - (bal(24) - bal(60)));
  near(x.fee, bal(24) * .0075 * 365 / 1095);
  near(x.changeTotal, x.fee + bal(24) * .038 * 3);
  near(x.keepEnd, bal(60));
  near(x.changeEnd, bal(24));
  assert.equal(x.keep.length, 37);
  assert.equal(x.change.at(-1).date, '2029-12-13');
});
test('갈아타기: 손익분기 금리에서 총 비용이 같다', () => {
  for (const months of [1, 24, 60]) {
    const x = compareRelocation(loan, { ...move, months });
    const y = compareRelocation(loan, { ...move, months, rate: x.breakEvenRate });
    near(y.keepTotal, y.changeTotal);
  }
});
test('갈아타기: 이자 방식별 비용과 내는 돈', () => {
  const a = compareRelocation(loan, move), b = compareRelocation(loan, { ...move, mode: 'deferred' }), z = compareRelocation(loan, { ...move, mode: 'free' });
  near(a.changeTotal, b.changeTotal);
  assert.equal(b.change[10].pay, 0);
  near(b.changeEnd, b.balance + b.changeInterest);
  near(z.changeTotal, z.fee);
});
test('갈아타기: 수수료 기간과 납부일 경계', () => {
  near(compareRelocation(loan, { ...move, date: loan.date }).fee, 3e8 * .0075);
  assert.equal(compareRelocation(loan, { ...move, date: loan.date }).elapsed, 0);
  assert.equal(compareRelocation(loan, { ...move, date: '2027-12-13' }).fee, 0);
  assert.equal(compareRelocation(loan, { ...move, date: '2025-01-12' }).elapsed, 0);
  assert.equal(compareRelocation(loan, { ...move, date: '2025-01-13' }).elapsed, 1);
});
test('갈아타기: 역전 시점과 재역전', () => {
  const x = compareRelocation(loan, { ...move, rate: 3.7 });
  assert.equal(x.flips[0].to, 'change');
  const m = x.flips[0].m;
  assert.ok(x.change[m].cost < x.keep[m].cost && x.change[m - 1].cost >= x.keep[m - 1].cost);
  // 이주비 원금은 줄지 않으므로 오래 쓰면 다시 유지가 싸질 수 있다
  const y = compareRelocation({ ...loan, years: 10 }, { ...move, rate: 3.2, months: 84 });
  assert.deepEqual(y.flips.map(f => f.to), ['change', 'keep']);
});
test('갈아타기: 이주 기간 중 완납과 잘못된 입력', () => {
  const short = { ...loan, years: 3 };
  const x = compareRelocation(short, move);
  assert.equal(x.keepEnd, 0);
  assert.equal(x.keep.at(-1).pay, 0);
  assert.throws(() => compareRelocation(loan, { ...move, date: '2024-12-12' }));
  assert.throws(() => compareRelocation(short, { ...move, date: '2027-12-13' }));
  assert.throws(() => compareRelocation(loan, { ...move, months: 0 }));
  assert.throws(() => compareRelocation(loan, { ...move, rate: NaN }));
});
test('갈아타기: 후불 중 매달 추가 상환 (단리·복리, 수수료)', () => {
  const d = { ...move, mode: 'deferred', feeRate: 0 };
  const a = compareRelocation(loan, d), b = compareRelocation(loan, { ...d, extra: 500000 });
  near(a.changeInterest - b.changeInterest, 500000 * .038 / 12 * (35 * 36 / 2), 1e-4); // 단리: 50만원마다 남은 개월 이자
  near(a.changeEnd - b.changeEnd, 18000000 + (a.changeInterest - b.changeInterest), 1e-4);
  assert.equal(b.change[5].pay, 500000);
  // 복리: 쌓인 이자에도 이자가 붙는다 (독립 계산)
  let bal = a.balance, acc = 0;
  for (let m = 0; m < 36; m++) { acc += (bal + acc) * .038 / 12; bal -= 500000; }
  const c = compareRelocation(loan, { ...d, extra: 500000, compound: true });
  near(c.changeEnd, bal + acc, 1e-4);
  // 이주비 수수료: 갈아탄 날부터 3년 동안 줄어든다
  const f = compareRelocation(loan, { ...d, extra: 500000, extraFeeRate: 1 });
  near(f.change[1].fee, 500000 * .01 * (1095 - 31) / 1095);
  near(f.changeTotal - b.changeTotal, f.changeFees);
  // 남은 원금보다 많이 갚지 않는다
  const z = compareRelocation(loan, { ...d, extra: 1e9 });
  assert.equal(z.change[1].principal, z.balance);
  assert.equal(z.change.at(-1).balance, 0);
});
test('갈아타기: 매월 납부는 이자 + 추가 상환을 낸다, 무이자는 추가 상환 없음', () => {
  const x = compareRelocation(loan, { ...move, extra: 100000 });
  near(x.change[1].pay, x.balance * .038 / 12 + 100000);
  const z = compareRelocation(loan, { ...move, mode: 'free', extra: 100000 });
  assert.equal(z.change[3].pay, 0);
  assert.equal(z.breakEvenRate, null);
});
