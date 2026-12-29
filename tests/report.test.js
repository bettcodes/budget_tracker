import assert from 'node:assert/strict';
import { test } from 'node:test';
import { earnedBadges } from '../server/logic/badges.js';
import { calendarRange } from '../server/logic/dates.js';
import { buildReport, chartBuckets, comparisonRange, previousRange } from '../server/logic/report.js';

const compare = (view, date, today = date) => comparisonRange(view, calendarRange(view, date), today);

test('the previous period is the full one before', () => {
  const previous = (view, date) => previousRange(view, calendarRange(view, date));
  assert.deepEqual(previous('day', '2026-03-01'), { start: '2026-02-28', end: '2026-02-28' });
  assert.deepEqual(previous('week', '2026-03-11'), { start: '2026-03-02', end: '2026-03-08' });
  assert.deepEqual(previous('month', '2026-01-31'), { start: '2025-12-01', end: '2025-12-31' });
  assert.deepEqual(previous('year', '2026-06-01'), { start: '2025-01-01', end: '2025-12-31' });
});

test('a running period is compared only up to the same point', () => {
  // Wednesday 11 March: Monday to Wednesday of the week before.
  assert.deepEqual(compare('week', '2026-03-11'), { start: '2026-03-02', end: '2026-03-04' });
  assert.deepEqual(compare('month', '2026-03-10'), { start: '2026-02-01', end: '2026-02-10' });
  assert.deepEqual(compare('month', '2026-03-30'), { start: '2026-02-01', end: '2026-02-28' });
  assert.deepEqual(compare('year', '2028-03-01'), { start: '2027-01-01', end: '2027-03-01' });
});

test('a finished period is compared with the whole one before', () => {
  assert.deepEqual(compare('week', '2026-03-04', '2026-03-11'), { start: '2026-02-23', end: '2026-03-01' });
  assert.deepEqual(compare('week', '2026-03-08', '2026-03-08'), { start: '2026-02-23', end: '2026-03-01' });
});

test('chart bars cover every day or month, and add up to the total', () => {
  const spending = new Map([['2026-02-01', 5], ['2026-02-28', 7], ['2026-03-01', 11], ['2025-12-31', 99]]);
  const bars = (view, date) => chartBuckets(view, calendarRange(view, date), spending);
  const total = (list) => list.reduce((sum, bar) => sum + bar.cents, 0);
  assert.equal(bars('month', '2026-02-10').length, 28);
  assert.equal(total(bars('month', '2026-02-10')), 12);
  assert.equal(bars('year', '2026-02-10').length, 12);
  assert.equal(total(bars('year', '2026-02-10')), 23);
  assert.equal(bars('year', '2026-02-10')[1].cents, 12);
  assert.equal(bars('week', '2026-02-10').length, 7);
  assert.deepEqual(bars('day', '2026-02-10'), []);
});

test('a report ranks categories and averages over the days so far', () => {
  const report = buildReport({
    view: 'week',
    range: { start: '2026-03-09', end: '2026-03-15' },
    compared: { start: '2026-03-02', end: '2026-03-04' },
    categoryTotals: [
      { category: 'food', cents: 100_00, previousCents: 50_00 },
      { category: 'rent', cents: 300_00, previousCents: 0 },
      { category: 'fun', cents: 0, previousCents: 25_00 },
    ],
    spending: new Map(),
    today: '2026-03-11',
  });
  assert.equal(report.totalCents, 400_00);
  assert.equal(report.previous.totalCents, 75_00);
  assert.equal(report.inProgress, true);
  assert.equal(report.dailyAverageCents, 133_33); // 3 days so far
  assert.deepEqual(report.categories.map((c) => [c.category, c.percent]), [['rent', 75], ['food', 25]]);
});

test('an empty report does not divide by zero', () => {
  const range = { start: '2026-03-09', end: '2026-03-09' };
  const report = buildReport({
    view: 'day', range, compared: range, categoryTotals: [], spending: new Map(), today: '2026-03-09',
  });
  assert.equal(report.totalCents, 0);
  assert.deepEqual(report.categories, []);
});

test('badges are earned at the right moments', () => {
  assert.deepEqual(earnedBadges({ hasEntry: false, bestStreak: 0, goals: [] }), []);
  assert.deepEqual(earnedBadges({ hasEntry: true, bestStreak: 7, goals: [] }), ['first_entry', 'streak_3', 'streak_7']);
  const goals = (percent, status) => earnedBadges({ hasEntry: false, bestStreak: 2, goals: [{ savedCents: 1, percent, status }] });
  assert.deepEqual(goals(49, 'on_track'), ['first_deposit']);
  assert.deepEqual(goals(50, 'on_track'), ['first_deposit', 'goal_half']);
  assert.deepEqual(goals(100, 'done'), ['first_deposit', 'goal_half', 'goal_reached']);
});

test('the average starts at the first ever entry', () => {
  const average = (spending) => buildReport({
    view: 'year',
    range: { start: '2026-01-01', end: '2026-12-31' },
    compared: { start: '2025-01-01', end: '2025-03-10' },
    categoryTotals: [{ category: 'food', cents: 1000_00, previousCents: 0 }],
    spending: new Map(spending),
    today: '2026-03-10',
  }).dailyAverageCents;
  assert.equal(average([['2026-03-01', 1000_00]]), 100_00); // 1 to 10 March
  assert.equal(average([['2025-12-01', 5_00], ['2026-03-01', 1000_00]]), 14_49); // 69 days
});
