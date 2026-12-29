import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_CENTS, parseKsh } from '../public/shared/money.js';

test('typed amounts become exact cents', () => {
  const examples = {
    '150': 15000, '1,500': 150000, '1,234,567': 123456700, '99.5': 9950,
    '99.50': 9950, '0.01': 1, '19.99': 1999, '1.15': 115, '150.': 15000, ' 20 ': 2000,
  };
  for (const [text, cents] of Object.entries(examples)) assert.equal(parseKsh(text), cents, text);
});

test('unclear, zero, negative and non-text amounts are refused', () => {
  const bad = ['', '0', '0.00', '-5', 'abc', '1,50', '1.234', '1e5', '1 500', '.', 150, null, undefined, {}];
  for (const value of bad) assert.equal(parseKsh(value), null, String(value));
});

test('the largest amount matches the database limit', () => {
  assert.equal(parseKsh('1000000000'), MAX_CENTS);
  assert.equal(parseKsh('1000000000.01'), null);
  assert.equal(parseKsh('9'.repeat(400)), null);
});
