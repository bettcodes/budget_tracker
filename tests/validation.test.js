import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isDate } from '../server/logic/dates.js';
import { validateTransaction } from '../server/logic/validation.js';

const today = '2026-03-10';
const spend = { amount: '150', category: 'food', note: 'Lunch', date: '2026-03-09' };

test('only real calendar dates are accepted', () => {
  assert.equal(isDate('2028-02-29'), true);
  for (const bad of ['2027-02-29', '2026-13-01', '2026-04-31', '10/03/2026', '', null, 20260310]) {
    assert.equal(isDate(bad), false, String(bad));
  }
});

test('a valid spend is cleaned and converted', () => {
  assert.deepEqual(validateTransaction(spend, today), {
    value: { amountCents: 15000, category: 'food', note: 'Lunch', spentOn: '2026-03-09' },
  });
});

test('the date defaults to today and an empty note is dropped', () => {
  const { value } = validateTransaction({ amount: '20', category: 'fun', note: ' \n ' }, today);
  assert.equal(value.spentOn, today);
  assert.equal(value.note, null);
});

test('future dates are refused, but today is fine', () => {
  assert.ok(validateTransaction({ ...spend, date: '2026-03-11' }, today).errors.date);
  assert.ok(validateTransaction({ ...spend, date: today }, today).value);
});

test('each wrong field gets its own message', () => {
  const { errors } = validateTransaction(
    { amount: '-1', category: 'beer', note: 'x'.repeat(201), date: 'soon' }, today,
  );
  assert.deepEqual(Object.keys(errors).sort(), ['amount', 'category', 'date', 'note']);
});

test('a missing body is refused without crashing', () => {
  assert.ok(validateTransaction(undefined, today).errors.amount);
});
