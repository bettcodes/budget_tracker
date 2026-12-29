import { waitUntil } from '@vercel/functions';
import { Router } from 'express';
import { config } from '../config.js';
import { hashPassword, hashToken, newToken, passwordMatches } from '../logic/passwords.js';
import { cleanEmail, validateNewPassword, validateSignup } from '../logic/validation.js';
import { sendResetLink } from '../mail.js';
import { deleteOldLimits, rateLimiter } from '../queries/rate-limits.js';
import * as users from '../queries/users.js';
import { endSession, startSession } from '../session.js';

export const authRoutes = Router();

// Limits per internet address are generous, because a whole campus can share one.
const loginsPerPerson = rateLimiter('login person', 10, 15);
const loginsPerEmail = rateLimiter('login email', 50, 15);
const loginsPerAddress = rateLimiter('login address', 100, 15);
const signupsPerAddress = rateLimiter('signup address', 100, 60);
const resetsPerEmail = rateLimiter('reset email', 3, 60);
const resetsPerAddress = rateLimiter('reset address', 50, 60);

const fail = (res, status, fields) =>
  res.status(status).json({ error: Object.values(fields)[0], fields });
const tooMany = (res) =>
  fail(res, 429, { form: 'Too many tries. Wait a while, then try again.' });

authRoutes.post('/signup', async (req, res) => {
  const { value, errors } = validateSignup(req.body);
  if (errors) return fail(res, 400, errors);
  if (!await signupsPerAddress.allow(req.ip)) return tooMany(res);

  const userId = await users.createUser(value, await hashPassword(value.password));
  if (!userId) {
    return fail(res, 409, { email: 'This email already has an account. Log in instead.' });
  }
  await startSession(req, res, userId);
  res.sendStatus(204);
});

authRoutes.post('/login', async (req, res) => {
  const email = cleanEmail(req.body?.email);
  const password = req.body?.password;
  const wrong = () => fail(res, 401, { form: 'That email and password do not match.' });
  if (!email || typeof password !== 'string' || !password) return wrong();

  // Every try is counted first, so many at once cannot slip past the limit.
  const tries = [
    [loginsPerPerson, `${req.ip} ${email}`],
    [loginsPerEmail, email],
    [loginsPerAddress, req.ip],
  ];
  const allowed = await Promise.all(tries.map(([limiter, key]) => limiter.allow(key)));
  if (allowed.includes(false)) return tooMany(res);

  const user = await users.findByEmail(email);
  if (!(await passwordMatches(password, user?.passwordHash))) return wrong();

  await Promise.all([
    startSession(req, res, user.id),
    deleteOldLimits(),
    ...tries.map(([limiter, key]) => limiter.refund(key)),
  ]);
  res.sendStatus(204);
});

authRoutes.post('/logout', async (req, res) => {
  await endSession(req, res);
  res.sendStatus(204);
});

async function emailResetLink(email) {
  try {
    const user = await users.findByEmail(email);
    if (!user) return;
    const token = newToken();
    await users.saveReset(user.id, hashToken(token));
    // After "#", the token is never sent to a server or kept in its logs.
    await sendResetLink(email, `${config.appUrl}/login.html#reset=${token}`);
  } catch (error) {
    console.error('Could not send a reset link:', error.message || error.code);
  }
}

authRoutes.post('/forgot', async (req, res) => {
  const email = cleanEmail(req.body?.email);
  if (!email) return fail(res, 400, { email: 'Enter a valid email address.' });
  if (!await resetsPerAddress.allow(req.ip) || !await resetsPerEmail.allow(email)) {
    return tooMany(res);
  }

  // Answer first and always the same way, so nobody can find out who has an account.
  // waitUntil keeps Vercel from pausing the app before the email has gone.
  res.sendStatus(204);
  waitUntil(emailResetLink(email));
});

authRoutes.post('/reset', async (req, res) => {
  const { token, password } = req.body ?? {};
  const passwordError = validateNewPassword(password);
  if (passwordError) return fail(res, 400, { password: passwordError });
  if (!await resetsPerAddress.allow(req.ip)) return tooMany(res);

  const done = typeof token === 'string'
    && await users.resetPassword(hashToken(token), await hashPassword(password));
  if (!done) {
    return fail(res, 400, { form: 'This link has expired or was already used. Ask for a new one.' });
  }
  res.sendStatus(204);
});
