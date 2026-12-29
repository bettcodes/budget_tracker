import { Router } from 'express';
import { passwordMatches } from '../logic/passwords.js';
import { rateLimiter } from '../queries/rate-limits.js';
import { deleteUser, getUser } from '../queries/users.js';
import { endSession } from '../session.js';

export const accountRoutes = Router();

const passwordTries = rateLimiter('delete account', 10, 15);

accountRoutes.get('/', async (req, res) => {
  const { name, email } = await getUser(req.userId);
  res.json({ name, email });
});

/** Asks for the password again, in case someone else picks up an unlocked phone. */
accountRoutes.delete('/', async (req, res) => {
  const password = req.body?.password;
  const fail = (status, error) => res.status(status).json({ error, fields: { password: error } });
  if (typeof password !== 'string' || !password) return fail(400, 'Enter your password.');
  if (!await passwordTries.allow(req.userId)) {
    return fail(429, 'Too many tries. Wait a while, then try again.');
  }

  const user = await getUser(req.userId);
  if (!(await passwordMatches(password, user.passwordHash))) {
    return fail(400, 'That password is not right.');
  }
  await deleteUser(req.userId);
  await endSession(req, res);
  res.sendStatus(204);
});
