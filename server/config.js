import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const envFile = path.join(rootDir, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

function stop(message) {
  console.error(`\nSetup problem: ${message}\n`);
  process.exit(1);
}

function required(name) {
  const value = process.env[name];
  if (!value) stop(`${name} is missing. Copy .env.example to .env and fill it in.`);
  return value;
}

function databaseUrl() {
  let url;
  try {
    url = new URL(required('DATABASE_URL'));
  } catch {
    stop('DATABASE_URL is not a valid address. Copy the whole Service URI from Aiven.');
  }
  // An sslmode in the address would override the certificate check in db.js.
  for (const name of [...url.searchParams.keys()]) {
    if (name.startsWith('ssl')) url.searchParams.delete(name);
  }
  return url.toString();
}

function caCertificate() {
  const file = path.resolve(rootDir, required('DB_CA_CERT'));
  if (!existsSync(file)) stop(`No certificate found at ${file}. Download it from Aiven.`);
  return readFileSync(file, 'utf8');
}

const isProduction = process.env.NODE_ENV === 'production';
const port = Number(process.env.PORT) || 3000;

/** The app's own address, for links in emails. */
function appUrl() {
  // Render sets RENDER_EXTERNAL_URL by itself. APP_URL replaces it for a custom address.
  const text = process.env.APP_URL || process.env.RENDER_EXTERNAL_URL
    || (isProduction ? required('APP_URL') : `http://localhost:${port}`);
  if (!URL.canParse(text)) stop('APP_URL is not a valid address, for example https://example.com');
  const { protocol, origin } = new URL(text);
  if (isProduction && protocol !== 'https:') stop('APP_URL must start with https://');
  return origin;
}

const smtpUrl = isProduction ? required('SMTP_URL') : process.env.SMTP_URL;

export const config = {
  databaseUrl: databaseUrl(),
  caCertificate: caCertificate(),
  port,
  // "npm run phone" lets other devices on the same Wi-Fi open the app.
  host: process.argv.includes('--phone') ? '0.0.0.0' : process.env.HOST || '127.0.0.1',
  isProduction,
  isOnRender: process.env.RENDER === 'true',
  appUrl: appUrl(),
  smtpUrl,
  mailFrom: smtpUrl ? required('MAIL_FROM') : null,
};
