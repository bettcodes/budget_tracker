import { networkInterfaces } from 'node:os';
import path from 'node:path';
import express from 'express';
import { config, rootDir } from './config.js';
import { pool, warmUp } from './db.js';
import { todayInNairobi } from './logic/dates.js';
import { accountRoutes } from './routes/account.js';
import { authRoutes } from './routes/auth.js';
import { budgetRoutes } from './routes/budget.js';
import { dayRoutes } from './routes/days.js';
import { goalRoutes } from './routes/goals.js';
import { homeRoutes } from './routes/home.js';
import { reportRoutes } from './routes/reports.js';
import { transactionRoutes } from './routes/transactions.js';
import { checkMail } from './mail.js';
import { currentUser, sessionToken } from './session.js';

const app = express();
app.disable('x-powered-by');
// Online, the host's proxy sits in front and passes on each visitor's address.
if (config.isProduction) app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.set({
    // Only our own scripts may run, and no other site may show the app in a frame.
    'Content-Security-Policy': [
      "default-src 'self'",
      "img-src 'self' data:",
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; '),
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
  });
  if (config.isProduction) res.set('Strict-Transport-Security', 'max-age=31536000');
  next();
});

app.use(express.json({ limit: '20kb' }));

app.get('/', (req, res, next) => (sessionToken(req) ? next() : res.redirect('/login')));
app.get('/login', (req, res) => res.sendFile(path.join(rootDir, 'public/login.html')));
app.use('/fonts', express.static(path.join(rootDir, 'public/fonts'), { maxAge: '30d' }));
app.use(express.static(path.join(rootDir, 'public')));
app.use('/shared', express.static(path.join(rootDir, 'shared')));

app.get('/vendor/chart.js', (req, res) => {
  res.sendFile(path.join(rootDir, 'node_modules/chart.js/dist/chart.umd.min.js'), { maxAge: '7d' });
});

app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store'); // personal data must not stay in a shared browser
  // A second guard, with the cookie's sameSite, against changes sent from other websites.
  const from = req.get('Sec-Fetch-Site');
  if (from && from !== 'same-origin' && !['GET', 'HEAD'].includes(req.method)) {
    return res.status(403).json({ error: 'Invalid request' });
  }
  next();
});

app.get('/api/health', async (req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT to_regclass('public.users') IS NOT NULL AS tables_ready",
    );
    res.json({ database: 'connected', tablesReady: rows[0].tables_ready, today: todayInNairobi() });
  } catch (error) {
    console.error('Health check failed:', error.message || error.code);
    res.status(503).json({ database: 'unavailable' });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/account', currentUser, accountRoutes);
app.use('/api/transactions', currentUser, transactionRoutes);
app.use('/api/days', currentUser, dayRoutes);
app.use('/api/budget', currentUser, budgetRoutes);
app.use('/api/goals', currentUser, goalRoutes);
app.use('/api/reports', currentUser, reportRoutes);
app.use('/api/home', currentUser, homeRoutes);

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// Details go to the server log only, never to the browser.
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = error.status >= 400 && error.status < 500 ? error.status : 500;
  if (status === 500) console.error(error);
  res.status(status).json({ error: status === 500 ? 'Something went wrong' : 'Invalid request' });
});

app.listen(config.port, config.host, (error) => {
  if (error) {
    console.error(`Could not start the app: ${error.message}`);
    process.exit(1);
  }
  console.log(`App running at http://localhost:${config.port}`);
  warmUp();
  checkMail();
  if (config.host === '0.0.0.0' && !config.isProduction) {
    const addresses = Object.values(networkInterfaces()).flat()
      .filter(({ family, internal }) => family === 'IPv4' && !internal);
    for (const { address } of addresses) {
      console.log(`On your phone, same Wi-Fi: http://${address}:${config.port}`);
    }
  }
});
