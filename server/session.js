// The login cookie. JavaScript in the page cannot read it (httpOnly), and other
// websites cannot use it to change anything (sameSite).
import { config } from './config.js';
import { hashToken, newToken } from './logic/passwords.js';
import { createSession, deleteSession, sessionUser } from './queries/sessions.js';

const SESSION_DAYS = 30;

// Online, the cookie travels only over HTTPS. "__Host-" makes browsers insist on that.
const COOKIE = config.isProduction ? '__Host-session' : 'session';
const options = { httpOnly: true, secure: config.isProduction, sameSite: 'lax', path: '/' };

export function sessionToken(req) {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [name, value] = part.trim().split('=');
    if (name === COOKIE && value) return value;
  }
  return null;
}

export async function startSession(req, res, userId) {
  const old = sessionToken(req);
  if (old) await deleteSession(hashToken(old));
  const token = newToken();
  await createSession(hashToken(token), userId, SESSION_DAYS);
  res.cookie(COOKIE, token, { ...options, maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000 });
}

export async function endSession(req, res) {
  const token = sessionToken(req);
  if (token) await deleteSession(hashToken(token));
  res.clearCookie(COOKIE, options);
}

/** Lets only logged-in users through. Routes read req.userId and nothing else. */
export async function currentUser(req, res, next) {
  const token = sessionToken(req);
  const userId = token ? await sessionUser(hashToken(token)) : undefined;
  if (!userId) return res.status(401).json({ error: 'Please log in.' });
  req.userId = userId;
  next();
}
