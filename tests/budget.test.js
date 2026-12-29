import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  budgetOn, budgetStatus, dailyAllowance, periodContaining, streaks, viewLimit,
} from '../server/logic/budget.js';
import { addMonths, calendarRange, daysBetween } from '../server/logic/dates.js';
import { validateBudget } from '../server/logic/validation.js';

const budget = (period, startDate, amountCents = 700_00, endDate = null) =>
  ({ period, startDate, amountCents, endDate });
const currentStreak = (...args) => streaks(...args).current;
const spending = (days) => new Map(Object.entries(days));

test('addMonths and daysBetween handle short months and leap years', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(addMonths('2028-02-29', 12), '2029-02-28');
  assert.equal(addMonths('2026-12-15', 1), '2027-01-15');
  assert.equal(daysBetween('2028-02-28', '2028-03-01'), 2);
});

test('calendar weeks run from Monday to Sunday', () => {
  const week = { start: '2026-03-09', end: '2026-03-15' };
  assert.deepEqual(calendarRange('week', '2026-03-09'), week); // Monday
  assert.deepEqual(calendarRange('week', '2026-03-15'), week); // Sunday
  assert.deepEqual(calendarRange('week', '2027-01-01'), { start: '2026-12-28', end: '2027-01-03' });
});

test('calendar months and years', () => {
  assert.deepEqual(calendarRange('month', '2028-02-10'), { start: '2028-02-01', end: '2028-02-29' });
  assert.deepEqual(calendarRange('month', '2026-12-31'), { start: '2026-12-01', end: '2026-12-31' });
  assert.deepEqual(calendarRange('year', '2026-06-01'), { start: '2026-01-01', end: '2026-12-31' });
});

test('budget periods repeat from the start date', () => {
  const cases = [
    ['daily', '2026-03-01', '2026-03-05', '2026-03-05', '2026-03-05'],
    ['weekly', '2026-03-04', '2026-03-10', '2026-03-04', '2026-03-10'],
    ['weekly', '2026-03-04', '2026-03-11', '2026-03-11', '2026-03-17'],
    ['monthly', '2026-01-15', '2026-02-14', '2026-01-15', '2026-02-14'],
    ['monthly', '2026-01-15', '2026-02-15', '2026-02-15', '2026-03-14'],
    ['monthly', '2026-12-15', '2027-01-03', '2026-12-15', '2027-01-14'],
    ['yearly', '2025-09-01', '2026-08-31', '2025-09-01', '2026-08-31'],
    ['yearly', '2025-09-01', '2026-09-01', '2026-09-01', '2027-08-31'],
  ];
  for (const [period, startDate, date, start, end] of cases) {
    assert.deepEqual(periodContaining(budget(period, startDate), date), { start, end }, `${period} ${date}`);
  }
});

test('a monthly budget from the 31st has no gaps or overlaps', () => {
  const monthly = budget('monthly', '2026-01-31');
  assert.deepEqual(periodContaining(monthly, '2026-02-27'), { start: '2026-01-31', end: '2026-02-27' });
  assert.deepEqual(periodContaining(monthly, '2026-02-28'), { start: '2026-02-28', end: '2026-03-30' });
  assert.deepEqual(periodContaining(monthly, '2026-03-31'), { start: '2026-03-31', end: '2026-04-29' });
});

test('the allowance shares what is left, rounds down and never goes below 0', () => {
  assert.equal(dailyAllowance(700_00, 0, 7), 100_00);
  assert.equal(dailyAllowance(100_00, 0, 3), 33_33);
  assert.equal(dailyAllowance(700_00, 900_00, 2), 0);
});

test('status uses spending before today for the allowance', () => {
  // 700 for 7 days, 200 spent on day 1. On day 2: 500 / 6 days = 83.33.
  const status = budgetStatus(
    budget('weekly', '2026-03-02'),
    spending({ '2026-03-01': 999_00, '2026-03-02': 200_00, '2026-03-03': 50_00 }),
    '2026-03-03',
  );
  assert.equal(status.daysLeft, 6);
  assert.equal(status.allowanceCents, 83_33);
  assert.equal(status.leftTodayCents, 33_33);
  assert.equal(status.overTodayCents, 0);
  assert.equal(status.spentCents, 250_00);
  assert.equal(status.leftCents, 450_00);
});

test('overspending is reported separately and nothing goes below 0', () => {
  const status = budgetStatus(
    budget('weekly', '2026-03-02'),
    spending({ '2026-03-02': 750_00, '2026-03-03': 20_00 }),
    '2026-03-03',
  );
  assert.equal(status.allowanceCents, 0);
  assert.equal(status.leftTodayCents, 0);
  assert.equal(status.overTodayCents, 20_00);
  assert.equal(status.leftCents, 0);
  assert.equal(status.overCents, 70_00);
});

test('on the last day the allowance is everything that is left', () => {
  const status = budgetStatus(budget('weekly', '2026-03-02'), spending({ '2026-03-02': 600_01 }), '2026-03-08');
  assert.equal(status.daysLeft, 1);
  assert.equal(status.allowanceCents, 99_99);
});

const daily = [budget('daily', '2026-03-01', 100_00)];

test('the streak counts entries within the allowance and no-spend days', () => {
  const spent = spending({ '2026-03-01': 100_00, '2026-03-03': 40_00 });
  assert.equal(currentStreak(daily, spent, new Set(['2026-03-02']), '2026-03-03'), 3);
});

test('an unrecorded today keeps the streak, an unrecorded past day ends it', () => {
  const spent = spending({ '2026-03-01': 10_00, '2026-03-02': 10_00 });
  assert.equal(currentStreak(daily, spent, new Set(), '2026-03-03'), 2);
  assert.equal(currentStreak(daily, spent, new Set(), '2026-03-04'), 0);
});

test('overspending ends the streak', () => {
  const spent = spending({ '2026-03-01': 10_00, '2026-03-02': 100_01, '2026-03-03': 10_00 });
  assert.equal(currentStreak(daily, spent, new Set(), '2026-03-02'), 0);
  assert.equal(currentStreak(daily, spent, new Set(), '2026-03-03'), 1);
});

test('the streak continues across a budget change, using each day\'s own budget', () => {
  const budgets = [
    budget('daily', '2026-03-01', 100_00, '2026-03-02'),
    budget('daily', '2026-03-03', 20_00),
  ];
  const spent = spending({ '2026-03-01': 90_00, '2026-03-02': 90_00, '2026-03-03': 20_00 });
  assert.equal(budgetOn(budgets, '2026-03-02').amountCents, 100_00);
  assert.equal(currentStreak(budgets, spent, new Set(), '2026-03-03'), 3);
});

test('a new budget period starts fresh for the streak', () => {
  // Day 1 uses the whole week's money, so days 2-7 allow 0. Day 8 is a new week.
  const spent = spending({ '2026-03-02': 700_00, '2026-03-08': 5_00, '2026-03-09': 100_00 });
  assert.equal(currentStreak([budget('weekly', '2026-03-02')], spent, new Set(), '2026-03-09'), 1);
});

test('no budget, or one that has not started, means no streak', () => {
  const spent = spending({ '2026-03-01': 10_00 });
  assert.equal(currentStreak([], spent, new Set(), '2026-03-01'), 0);
  assert.equal(currentStreak([budget('daily', '2026-03-05')], spent, new Set(), '2026-03-01'), 0);
});

test('budgets are checked before saving', () => {
  const today = '2026-03-10';
  const input = { period: 'monthly', amount: '15,000', startDate: '2026-04-01' };
  assert.deepEqual(validateBudget(input, today).value, {
    period: 'monthly', amountCents: 15000_00, startDate: '2026-04-01',
  });
  const { errors } = validateBudget({ period: 'hourly', amount: '0', startDate: '2028-01-01' }, today);
  assert.deepEqual(Object.keys(errors).sort(), ['amount', 'period', 'startDate']);
  assert.ok(validateBudget(undefined, today).errors);
});

test('a monthly budget is shared into the current week', () => {
  // 1 to 30 April. 90 spent before Monday 6 April leaves 2,910.
  // The plan is 2,910 * 12 / 52 = 671.54, times 30 / 25 because only 25 days are left.
  const limit = viewLimit(
    budget('monthly', '2026-04-01', 3000_00),
    spending({ '2026-04-05': 90_00, '2026-04-06': 100_00, '2026-04-08': 50_00 }),
    'week', '2026-04-08',
  );
  assert.deepEqual(limit, {
    start: '2026-04-06', end: '2026-04-12', daysLeft: 5,
    limitCents: 805_84, spentCents: 150_00, leftCents: 655_84, overCents: 0,
  });
});

test('a view longer than the budget has no limit', () => {
  const none = (period, view) => viewLimit(budget(period, '2026-04-01'), spending({}), view, '2026-04-08');
  for (const [period, view] of [
    ['daily', 'week'], ['daily', 'month'], ['daily', 'year'],
    ['weekly', 'month'], ['weekly', 'year'], ['monthly', 'year'],
  ]) assert.equal(none(period, view), null, `${period} in ${view}`);
});

test('a yearly budget fills every view', () => {
  const yearly = budget('yearly', '2026-01-01', 36500_00);
  const limits = ['day', 'week', 'month', 'year'].map(
    (view) => viewLimit(yearly, spending({}), view, '2026-01-01').limitCents,
  );
  assert.deepEqual(limits, [100_00, 701_92, 3041_66, 36500_00]);
});

test('a view the same length as the budget uses the budget\'s own dates', () => {
  const limit = viewLimit(budget('monthly', '2026-03-15'), spending({ '2026-03-20': 10_00 }), 'month', '2026-04-08');
  assert.equal(limit.start, '2026-03-15');
  assert.equal(limit.end, '2026-04-14');
  assert.equal(limit.limitCents, 700_00);
  assert.equal(limit.leftCents, 690_00);
});

test('the week stops where the budget period ends', () => {
  const limit = viewLimit(budget('monthly', '2026-04-01', 3000_00), spending({ '2026-04-10': 2800_00 }), 'week', '2026-04-29');
  assert.equal(limit.end, '2026-04-30'); // a Thursday
  assert.equal(limit.limitCents, 200_00);
});

test('the day view matches today\'s allowance, and overspending never goes below 0', () => {
  const monthly = budget('monthly', '2026-04-01', 3000_00);
  const spent = spending({ '2026-04-02': 1234_56, '2026-04-08': 900_00 });
  assert.equal(
    viewLimit(monthly, spent, 'day', '2026-04-08').limitCents,
    budgetStatus(monthly, spent, '2026-04-08').allowanceCents,
  );
  const week = viewLimit(monthly, spending({ '2026-04-02': 3100_00, '2026-04-08': 5_00 }), 'week', '2026-04-08');
  assert.equal(week.limitCents, 0);
  assert.equal(week.leftCents, 0);
  assert.equal(week.overCents, 5_00);
});

const yearly240k = budget('yearly', '2027-01-01', 240000_00);
const limitsOn = (spent, today) => Object.fromEntries(['day', 'week', 'month', 'year'].map(
  (view) => [view, viewLimit(yearly240k, spending(spent), view, today).limitCents],
));

test('yearly 240,000 with nothing spent starts as the planned split', () => {
  assert.deepEqual(limitsOn({}, '2027-01-01'), {
    day: 657_53, week: 4615_38, month: 20000_00, year: 240000_00,
  });
});

test('spending inside a view lowers what is left, not the limit', () => {
  const month = viewLimit(yearly240k, spending({ '2027-01-01': 500_00 }), 'month', '2027-01-02');
  assert.equal(month.limitCents, 20000_00);
  assert.equal(month.leftCents, 19500_00);
});

test('later limits shrink after overspending and grow after saving', () => {
  // The plan for January is about 20,384, so 60,000 is over and 5,000 is under.
  const planned = limitsOn({ '2027-01-10': 20383_56 }, '2027-02-01');
  const over = limitsOn({ '2027-01-10': 60000_00 }, '2027-02-01');
  const under = limitsOn({ '2027-01-10': 5000_00 }, '2027-02-01');
  assert.equal(planned.month, 20000_00);
  for (const view of ['day', 'week', 'month']) {
    assert.ok(over[view] < planned[view], view);
    assert.ok(under[view] > planned[view], view);
  }
  assert.equal(over.year, 240000_00);
});

test('the best streak is remembered after it ends', () => {
  const spent = spending({ '2026-03-01': 10_00, '2026-03-02': 10_00, '2026-03-03': 10_00, '2026-03-05': 10_00 });
  assert.deepEqual(streaks(daily, spent, new Set(), '2026-03-05'), { current: 1, best: 3 });
});
