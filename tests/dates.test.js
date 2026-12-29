import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, todayInNairobi } from '../server/logic/dates.js';

test('the day changes at midnight in Nairobi, not in UTC', () => {
  assert.equal(todayInNairobi(new Date('2026-03-10T20:59:59Z')), '2026-03-10');
  assert.equal(todayInNairobi(new Date('2026-03-10T21:00:00Z')), '2026-03-11');
});

test('the Nairobi date rolls into a new year', () => {
  assert.equal(todayInNairobi(new Date('2026-12-31T21:30:00Z')), '2027-01-01');
});

test('addDays crosses months, years and leap days', () => {
  assert.equal(addDays('2026-01-31', 1), '2026-02-01');
  assert.equal(addDays('2026-01-01', -1), '2025-12-31');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2027-02-28', 1), '2027-03-01');
  assert.equal(addDays('2026-05-05', 0), '2026-05-05');
});
