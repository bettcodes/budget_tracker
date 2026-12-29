# Money Tracker

A budgeting and savings web app for students in Kenya. It answers one question
quickly: **how much can I spend today?**

Built for phones first. Amounts are in Kenyan shillings (KSh), dates follow
Nairobi time, and weeks start on Monday.

## Features

- **Budgets:** daily, weekly, monthly or yearly, repeating from the day your money arrives
- **Today's limit:** adjusts to what you have already spent and the days left
- **Quick entry:** categories, one-tap repeats, past dates and "No spend today"
- **Savings goals:** a jar that fills up, and how much to save each day, week or month
- **Reports:** totals, categories, charts and a comparison with the period before
- **Motivation:** streaks, badges and a weekly recap
- **Accounts:** sign up, log in, reset a password, or delete the account and all its data

The app does not connect to M-PESA or read SMS messages. Spending is entered by hand.

## Built with

HTML, CSS and plain JavaScript with Chart.js, Node.js with Express, and PostgreSQL.

## Set up

You need [Node.js](https://nodejs.org) 22 or newer and a PostgreSQL database that
uses SSL. The app was built with [Aiven](https://aiven.io)'s free plan.

1. Install the packages:

   ```
   npm install
   ```

2. Copy `.env.example` to a new file called `.env`. Set `DATABASE_URL` to your
   database's address (Aiven calls it the Service URI).
3. Download your database's CA certificate and save it as `certs/ca.pem`.
4. Create the tables:

   ```
   npm run migrate
   ```

5. Start the app, then open http://localhost:3000 and create an account:

   ```
   npm run dev
   ```

Never commit `.env` or `certs/ca.pem`. Git is already set to ignore both.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app and restarts it when the server code changes |
| `npm run phone` | The same, but devices on your Wi-Fi can open it too. Not encrypted, so use trusted Wi-Fi only |
| `npm start` | Starts the app without watching for changes |
| `npm run migrate` | Creates or updates the database tables, and keeps existing data |
| `npm run seed` | Adds a test user with sample data. **Erases that user's earlier entries** |
| `npm test` | Runs the automated tests |

To log in as the test user, choose "Forgot password?" and enter `test@example.com`.
Until email is set up, the reset link is printed in the terminal.

## How the numbers work

- **Today's limit** = (budget − spent earlier in this budget period) ÷ days left, including today. It is never below zero.
- **Savings are separate.** Money put into a goal does not use up the budget.
- **Daily savings needed** = (target − saved) ÷ days left, rounded up.
- **A streak day** needs spending within that day's limit, and either an entry or a "No spend today" mark.
- Money is stored in whole cents, so amounts do not pick up rounding errors.

## Folders

| Folder | Contents |
|---|---|
| `public/` | The pages, styles and browser code |
| `server/routes/` | The API |
| `server/logic/` | Money, date and password rules, separate from the database |
| `server/queries/` | All the SQL |
| `shared/` | Code used by both the browser and the server |
| `db/` | Database tables and test data |
| `tests/` | Automated tests |

## Putting it online

The app is ready for [Render](https://render.com). Create a **Web Service** from this
repository, in the region closest to the database, with these settings:

- Build command: `npm ci`
- Start command: `npm run migrate && npm start`
- Health check path: `/login`
- A secret file called `ca.pem`, holding the database's CA certificate

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `HOST` | `0.0.0.0` |
| `DB_CA_CERT` | `/etc/secrets/ca.pem` |
| `DATABASE_URL` | The database's address |
| `SMTP_URL` | The email service, for password resets. Render's free plan blocks ports 25, 465 and 587, so use 2525 |
| `MAIL_FROM` | The sender, such as `Money Tracker <hello@example.com>` |

On other hosts, also set `APP_URL` to the app's `https://` address. The app expects
one proxy in front of it that handles HTTPS.

## Status

Not online yet. Before real students use it, it needs an HTTPS address, an email
service and a privacy notice. Use made-up data until then.
