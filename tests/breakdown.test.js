import assert from 'node:assert/strict';
import { test } from 'node:test';
import { breakdown } from '../public/shared/breakdown.js';

const ksh = (amount) => amount * 100;

/** Rounds to 2 decimals the way the screen does. */
function shown(period, amount, startDate) {
  return Object.fromEntries(
    Object.entries(breakdown(period, ksh(amount), startDate))
      .map(([name, cents]) => [name, (cents / 100).toFixed(2)]),
  );
}

test('yearly 120,000 in a normal year', () => {
  assert.deepEqual(shown('yearly', 120000, '2026-01-01'), {
    monthly: '10000.00', weekly: '2307.69', daily: '328.77',
  });
});

test('monthly 10,000 in a 30-day month', () => {
  assert.deepEqual(shown('monthly', 10000, '2026-04-01'), { weekly: '2307.69', daily: '333.33' });
});

test('weekly 2,100', () => {
  assert.deepEqual(shown('weekly', 2100, '2026-04-01'), { daily: '300.00' });
});

test('a yearly budget uses 366 days when its 12 months include 29 February', () => {
  const days = (startDate) => Math.round(ksh(120000) / breakdown('yearly', ksh(120000), startDate).daily);
  assert.equal(days('2028-01-01'), 366);
  assert.equal(days('2028-02-29'), 366);
  assert.equal(days('2027-09-01'), 366); // ends 31 August 2028
  assert.equal(days('2027-03-01'), 366); // ends 29 February 2028
  assert.equal(days('2027-02-28'), 365); // ends 27 February 2028
  assert.equal(days('2028-03-01'), 365);
});

test('a monthly budget uses the days in the month it starts', () => {
  const daily = (startDate) => shown('monthly', 10000, startDate).daily;
  assert.equal(daily('2026-02-01'), '357.14'); // 28 days
  assert.equal(daily('2028-02-01'), '344.83'); // 29 days
  assert.equal(daily('2026-01-15'), '322.58'); // 31 days
  assert.equal(daily('2026-12-31'), '322.58');
});

test('results are not rounded during the calculation', () => {
  assert.equal(breakdown('yearly', ksh(120000), '2026-01-01').weekly, 12000000 / 52);
});

test('a daily budget has nothing smaller to split into', () => {
  assert.deepEqual(breakdown('daily', ksh(500), '2026-01-01'), {});
});
