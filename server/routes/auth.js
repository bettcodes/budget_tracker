import { Router } from 'express';
import { config } from '../config.js';
import { hashPassword, hashToken, newToken, passwordMatches } from '../logic/passwords.js';
import { rateLimiter } from '../logic/rate-limit.js';
import { cleanEmail, validateNewPassword, validateSignup } from '../logic/validation.js';
import { sendResetLink } from '../mail.js';
import * as users from '../queries/users.js';
import { endSession, startSession } from '../session.js';
import { visitorAddress } from '../visitor.js';

export const authRoutes = Router();

// Limits per internet address are generous, because a whole campus can share one.
const loginsPerPerson = rateLimiter(10, 15);
const loginsPerEmail = rateLimiter(50, 15);
const loginsPerAddress = rateLimiter(100, 15);
const signupsPerAddress = rateLimiter(100, 60);
const resetsPerEmail = rateLimiter(3, 60);
const resetsPerAddress = rateLimiter(50, 60);

const fail = (res, status, fields) =>
  res.status(status).json({ error: Object.values(fields)[0], fields });
const tooMany = (res) =>
  fail(res, 429, { form: 'Too many tries. Wait a while, then try again.' });

authRoutes.post('/signup', async (req, res) => {
  const { value, errors } = validateSignup(req.body);
  if (errors) return fail(res, 400, errors);
  if (!signupsPerAddress.allow(visitorAddress(req))) return tooMany(res);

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
    [loginsPerPerson, `${visitorAddress(req)} ${email}`],
    [loginsPerEmail, email],
    [loginsPerAddress, visitorAddress(req)],
  ];
  if (tries.map(([limiter, key]) => limiter.allow(key)).includes(false)) return tooMany(res);

  const user = await users.findByEmail(email);
  if (!(await passwordMatches(password, user?.passwordHash))) return wrong();
  for (const [limiter, key] of tries) limiter.refund(key);

  await startSession(req, res, user.id);
  res.sendStatus(204);
});

authRoutes.post('/logout', async (req, res) => {
  await endSession(req, res);
  res.sendStatus(204);
});

authRoutes.post('/forgot', async (req, res) => {
  const email = cleanEmail(req.body?.email);
  if (!email) return fail(res, 400, { email: 'Enter a valid email address.' });
  if (!resetsPerAddress.allow(visitorAddress(req)) || !resetsPerEmail.allow(email)) return tooMany(res);

  // Answer first and always the same way, so nobody can find out who has an account.
  res.sendStatus(204);
  try {
    const user = await users.findByEmail(email);
    if (!user) return;
    const token = newToken();
    await users.saveReset(user.id, hashToken(token));
    // After "#", the token is never sent to a server or kept in its logs.
    await sendResetLink(email, `${config.appUrl}/login#reset=${token}`);
  } catch (error) {
    console.error('Could not send a reset link:', error.message || error.code);
  }
});

authRoutes.post('/reset', async (req, res) => {
  const { token, password } = req.body ?? {};
  const passwordError = validateNewPassword(password);
  if (passwordError) return fail(res, 400, { password: passwordError });
  if (!resetsPerAddress.allow(visitorAddress(req))) return tooMany(res);

  const done = typeof token === 'string'
    && await users.resetPassword(hashToken(token), await hashPassword(password));
  if (!done) {
    return fail(res, 400, { form: 'This link has expired or was already used. Ask for a new one.' });
  }
  res.sendStatus(204);
});
