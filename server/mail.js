import nodemailer from 'nodemailer';
import { config } from './config.js';

const transport = config.smtpUrl
  ? nodemailer.createTransport({ url: config.smtpUrl, requireTLS: true, connectionTimeout: 20_000 })
  : null;

/** Says in the log whether the email settings work, before anyone needs a reset link. */
export function checkMail() {
  transport?.verify().then(
    () => console.log('Email sending is ready.'),
    (error) => console.error('Email sending does NOT work:', error.message || error.code),
  );
}

export async function sendResetLink(email, link) {
  if (!transport) {
    // Only possible on a developer's computer: config.js requires SMTP_URL online.
    console.log(`\nPassword reset link for ${email} (email sending is not set up):\n${link}\n`);
    return;
  }
  await transport.sendMail({
    from: config.mailFrom,
    to: email,
    subject: 'Reset your Money Tracker password',
    text: `Hi,

Open this link to choose a new password:
${link}

It works once, for 1 hour. If you did not ask for this, ignore this email and your password stays the same.`,
  });
}
