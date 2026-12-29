import assert from 'node:assert/strict';
import { test } from 'node:test';
import { goalStatus, mainGoal, savingsNeeded } from '../server/logic/savings.js';
import { validateDeposit, validateGoal } from '../server/logic/validation.js';

// 100 days, 1 January to 10 April, KSh 10,000: the plan is KSh 100 a day.
const goal = { targetCents: 10000_00, savedCents: 0, startDate: '2026-01-01', deadline: '2026-04-10' };

test('a new goal shows the daily, weekly and monthly amounts', () => {
  const status = goalStatus(goal, '2026-01-01');
  assert.equal(status.status, 'on_track');
  assert.equal(status.daysLeft, 100);
  assert.deepEqual(status.needed, { dailyCents: 100_00, weeklyCents: 700_00, monthlyCents: 3041_67 });
});

test('amounts are rounded up, so the target is always reached', () => {
  assert.equal(savingsNeeded(100_00, 3).dailyCents, 33_34);
  for (const [remaining, days] of [[1, 7], [99_99, 13], [45000_01, 181]]) {
    assert.ok(savingsNeeded(remaining, days).dailyCents * days >= remaining);
  }
});

test('near the deadline, no amount is more than what is missing', () => {
  assert.deepEqual(savingsNeeded(500_00, 2), {
    dailyCents: 250_00, weeklyCents: 500_00, monthlyCents: 500_00,
  });
});

test('saving to plan is on track, and falling behind raises the daily amount', () => {
  // On 11 January, 10 days have passed, so the plan is KSh 1,000.
  assert.equal(goalStatus({ ...goal, savedCents: 1000_00 }, '2026-01-11').status, 'on_track');

  const behind = goalStatus({ ...goal, savedCents: 550_00 }, '2026-01-11');
  assert.equal(behind.status, 'behind');
  assert.equal(behind.behindCents, 450_00);
  assert.equal(behind.needed.dailyCents, 105_00); // 9,450 over 90 days
});

test('the deadline day itself still counts', () => {
  const status = goalStatus({ ...goal, savedCents: 9900_00 }, '2026-04-10');
  assert.equal(status.daysLeft, 1);
  assert.equal(status.needed.dailyCents, 100_00);
});

test('after the deadline a goal is overdue, unless it was reached', () => {
  const overdue = goalStatus({ ...goal, savedCents: 9900_00 }, '2026-04-11');
  assert.equal(overdue.status, 'overdue');
  assert.equal(overdue.needed, null);
  assert.equal(overdue.percent, 99);
  assert.equal(goalStatus({ ...goal, savedCents: 10000_00 }, '2026-04-11').status, 'done');
});

test('saving more than the target stays at 100 percent', () => {
  const done = goalStatus({ ...goal, savedCents: 12000_00 }, '2026-02-01');
  assert.equal(done.status, 'done');
  assert.equal(done.percent, 100);
  assert.equal(done.remainingCents, 0);
});

test('the jar never looks full before the target is reached', () => {
  assert.equal(goalStatus({ ...goal, savedCents: 9999_99 }, '2026-01-11').percent, 99);
});

test('Home shows the nearest running goal first', () => {
  const goals = [
    { id: 1, status: 'done', deadline: '2026-01-01' },
    { id: 2, status: 'overdue', deadline: '2026-01-02' },
    { id: 3, status: 'on_track', deadline: '2026-06-01' },
    { id: 4, status: 'behind', deadline: '2026-05-01' },
  ];
  assert.equal(mainGoal(goals).id, 4);
  assert.equal(mainGoal(goals.slice(0, 2)).id, 2);
  assert.equal(mainGoal([]), null);
});

test('goals and deposits are checked before saving', () => {
  const today = '2026-03-10';
  const input = { name: ' New  phone ', target: '12,000', deadline: '2026-06-01' };
  assert.deepEqual(validateGoal(input, today).value, {
    name: 'New phone', targetCents: 12000_00, deadline: '2026-06-01',
  });
  assert.deepEqual(Object.keys(validateGoal({}, today).errors).sort(), ['deadline', 'name', 'target']);
  assert.ok(validateGoal({ ...input, deadline: '2026-03-09' }, today).errors.deadline);
  assert.ok(validateGoal({ ...input, deadline: '2026-03-09' }, today, '2026-03-09').value);
  assert.ok(validateGoal({ ...input, name: 'x'.repeat(81) }, today).errors.name);

  assert.deepEqual(validateDeposit({ amount: '50' }, today).value, { amountCents: 50_00, date: today });
  assert.ok(validateDeposit({ amount: '50', date: '2026-03-11' }, today).errors.date);
  assert.ok(validateDeposit({ amount: '0' }, today).errors.amount);
});
