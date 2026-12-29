import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);

// Slow on purpose, so a stolen table is hard to crack. Uses about 32 MB per check.
const COST = { N: 2 ** 15, r: 8, p: 3 };
const KEY_LENGTH = 32;

// The same password can be typed as different characters on different phones.
const derive = (password, salt, length, { N, r, p }) =>
  scryptAsync(password.normalize('NFKC'), salt, length, { N, r, p, maxmem: 256 * N * r });

/** Returns text holding the settings, a random salt and the hash. */
export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await derive(password, salt, KEY_LENGTH, COST);
  return ['scrypt', COST.N, COST.r, COST.p, salt.toString('base64'), key.toString('base64')].join('$');
}

/**
 * Checks a password. With no usable hash it still does the slow work and says no,
 * so the time taken does not reveal which emails have accounts.
 */
export async function passwordMatches(password, stored) {
  const [type, N, r, p, salt, hash] = (stored ?? '').split('$');
  if (type !== 'scrypt' || !hash) {
    await derive(password, 'no account', KEY_LENGTH, COST);
    return false;
  }
  const expected = Buffer.from(hash, 'base64');
  const cost = { N: Number(N), r: Number(r), p: Number(p) };
  const actual = await derive(password, Buffer.from(salt, 'base64'), expected.length, cost);
  return timingSafeEqual(actual, expected);
}

/** A secret for a cookie or reset link. It cannot be guessed. */
export const newToken = () => randomBytes(32).toString('base64url');

/** What is stored instead of the token. Tokens are random, so a fast hash is enough. */
export const hashToken = (token) => createHash('sha256').update(token).digest('hex');
