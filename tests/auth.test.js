import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashPassword, hashToken, newToken, passwordMatches } from '../server/logic/passwords.js';
import { rateLimiter } from '../server/logic/rate-limit.js';
import { cleanEmail, validateNewPassword, validateSignup } from '../server/logic/validation.js';

test('only the right password matches, and equal passwords get different hashes', async () => {
  const hash = await hashPassword('matatu to campus');
  assert.equal(await passwordMatches('matatu to campus', hash), true);
  assert.equal(await passwordMatches('Matatu to campus', hash), false);
  assert.ok(!hash.includes('matatu'));
  assert.notEqual(hash, await hashPassword('matatu to campus'));
});

test('nobody can log in without a usable hash', async () => {
  for (const stored of ['!', '', undefined, 'scrypt$1$2']) {
    assert.equal(await passwordMatches('!', stored), false);
  }
});

test('tokens are unique and only their hash needs storing', () => {
  const token = newToken();
  assert.notEqual(token, newToken());
  assert.ok(token.length >= 43);
  assert.equal(hashToken(token), hashToken(token));
  assert.notEqual(hashToken(token), token);
});

test('emails are tidied, and anything else is refused', () => {
  assert.equal(cleanEmail('  Amina.W+uni@Example.co.KE '), 'amina.w+uni@example.co.ke');
  for (const bad of ['', 'amina', 'a@b', 'a@b@c.com', 'a b@c.com', 'a@c.com,d@e.com',
    'A <a@c.com>', 'a@c.com\nBcc: x@y.com', null, {}, ['a@c.com'], `${'a'.repeat(250)}@c.com`]) {
    assert.equal(cleanEmail(bad), null, String(bad));
  }
});

test('weak passwords are refused', () => {
  assert.equal(validateNewPassword('chapati na beans'), null);
  for (const bad of ['short', '123456789', '1234567890', 'Password123', 'aaaaaaaaaaaa',
    'x1'.repeat(80), undefined, 1234567890, 'amina@uni.ac.ke']) {
    assert.ok(validateNewPassword(bad, 'amina@uni.ac.ke'), String(bad));
  }
});

test('sign up reports every problem at once', () => {
  assert.deepEqual(Object.keys(validateSignup({}).errors), ['name', 'email', 'password']);
  assert.deepEqual(Object.keys(validateSignup(undefined).errors), ['name', 'email', 'password']);
  assert.deepEqual(
    validateSignup({ name: ' Amina \n W ', email: 'A@b.com', password: 'chapati na beans' }).value,
    { name: 'Amina W', email: 'a@b.com', password: 'chapati na beans' },
  );
});

test('tries are limited per key, given back, and allowed again later', () => {
  const limiter = rateLimiter(2, 15);
  assert.equal(limiter.allow('a', 0), true);
  assert.equal(limiter.allow('a', 0), true);
  assert.equal(limiter.allow('a', 0), false);
  assert.equal(limiter.allow('b', 0), true);
  limiter.refund('a');
  limiter.refund('a');
  assert.equal(limiter.allow('a', 0), true);
  assert.equal(limiter.allow('a', 0), false);
  assert.equal(limiter.allow('a', 15 * 60_000), true);
});
