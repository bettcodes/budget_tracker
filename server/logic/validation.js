import { parseKsh } from '../../public/shared/money.js';
import { addDays, isDate } from './dates.js';

export const CATEGORIES = [
  'food', 'transport', 'data_airtime', 'rent', 'school', 'fun', 'mpesa_charges', 'other',
];

export const PERIODS = ['daily', 'weekly', 'monthly', 'yearly'];

const EARLIEST_DATE = '2000-01-01';
const MAX_NOTE_LENGTH = 200;
const MAX_NAME_LENGTH = 80; // for people and goals
const MIN_PASSWORD_LENGTH = 10;
const MAX_PASSWORD_LENGTH = 128;

// Long enough, but the first ones anybody would guess.
const COMMON_PASSWORDS = new Set([
  '1234567890', '0123456789', '12345678910', '0987654321', '1234512345', '1122334455',
  'qwertyuiop', '1q2w3e4r5t', 'password12', 'password123', 'password1234', 'passwordpassword',
  'iloveyou123', 'qwerty12345', 'moneytracker',
]);

/** One line of text without extra spaces, or '' if it is not text. */
const cleanLine = (text) =>
  (typeof text === 'string' ? text.replace(/[\s\p{Cc}]+/gu, ' ').trim() : '');

/** Returns an error message for an entry date, or null if it is fine. */
export function entryDateError(date, today) {
  if (!isDate(date) || date < EARLIEST_DATE) return 'Choose a valid date.';
  if (date > today) return 'The date cannot be in the future.';
  return null;
}

/** Checks a spend sent by the browser. Returns { value } or { errors }. */
export function validateTransaction(body, today) {
  const input = body ?? {};
  const errors = {};

  const amountCents = parseKsh(input.amount);
  if (amountCents === null) errors.amount = 'Enter an amount, for example 150 or 99.50.';

  if (!CATEGORIES.includes(input.category)) errors.category = 'Choose a category.';

  let note = null;
  if (input.note !== undefined && input.note !== null) {
    if (typeof input.note !== 'string') {
      errors.note = 'The note must be text.';
    } else {
      note = input.note.replace(/[\s\p{Cc}]+/gu, ' ').trim() || null;
      if (note && [...note].length > MAX_NOTE_LENGTH) {
        errors.note = `Keep the note under ${MAX_NOTE_LENGTH} characters.`;
      }
    }
  }

  const spentOn = input.date ?? today;
  const dateError = entryDateError(spentOn, today);
  if (dateError) errors.date = dateError;

  if (Object.keys(errors).length) return { errors };
  return { value: { amountCents, category: input.category, note, spentOn } };
}

/** Checks a budget. The start may be up to a year away, for money that is still coming. */
export function validateBudget(body, today) {
  const input = body ?? {};
  const errors = {};

  if (!PERIODS.includes(input.period)) errors.period = 'Choose how often the budget repeats.';

  const amountCents = parseKsh(input.amount);
  if (amountCents === null) errors.amount = 'Enter an amount, for example 5000.';

  const startDate = input.startDate;
  if (!isDate(startDate)) errors.startDate = 'Choose a valid date.';
  else if (startDate < addDays(today, -366) || startDate > addDays(today, 366)) {
    errors.startDate = 'Choose a date within a year of today.';
  }

  if (Object.keys(errors).length) return { errors };
  return { value: { period: input.period, amountCents, startDate } };
}

/** Checks a savings goal. A passed deadline is only allowed if it is being left unchanged. */
export function validateGoal(body, today, currentDeadline) {
  const input = body ?? {};
  const errors = {};

  const name = cleanLine(input.name);
  if (!name) errors.name = 'Give your goal a name.';
  else if ([...name].length > MAX_NAME_LENGTH) {
    errors.name = `Keep the name under ${MAX_NAME_LENGTH} characters.`;
  }

  const targetCents = parseKsh(input.target);
  if (targetCents === null) errors.target = 'Enter an amount, for example 5000.';

  const { deadline } = input;
  if (!isDate(deadline)) errors.deadline = 'Choose a valid date.';
  else if (deadline !== currentDeadline) {
    if (deadline < today) errors.deadline = 'Choose today or a later date.';
    else if (deadline > addDays(today, 3653)) errors.deadline = 'Choose a date within 10 years.';
  }

  if (Object.keys(errors).length) return { errors };
  return { value: { name, targetCents, deadline } };
}

export function validateDeposit(body, today) {
  const input = body ?? {};
  const errors = {};

  const amountCents = parseKsh(input.amount);
  if (amountCents === null) errors.amount = 'Enter an amount, for example 200.';

  const date = input.date ?? today;
  const dateError = entryDateError(date, today);
  if (dateError) errors.date = dateError;

  if (Object.keys(errors).length) return { errors };
  return { value: { amountCents, date } };
}

/** Returns the email in lower case, or null if it is not one. */
export function cleanEmail(text) {
  if (typeof text !== 'string') return null;
  const email = text.trim().toLowerCase();
  const looksRight = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email);
  return looksRight && email.length <= 254 ? email : null;
}

/** Returns an error message for a new password, or null if it is fine. */
export function validateNewPassword(password, email) {
  if (typeof password !== 'string' || [...password].length < MIN_PASSWORD_LENGTH) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters. A few words together work well.`;
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return `Keep the password under ${MAX_PASSWORD_LENGTH} characters.`;
  }
  const lower = password.toLowerCase();
  if (COMMON_PASSWORDS.has(lower) || new Set(lower).size < 4 || lower === email) {
    return 'That password is too easy to guess. Try a few words together.';
  }
  return null;
}

export function validateSignup(body) {
  const input = body ?? {};
  const errors = {};

  const name = cleanLine(input.name);
  if (!name) errors.name = 'Enter your name.';
  else if ([...name].length > MAX_NAME_LENGTH) {
    errors.name = `Keep the name under ${MAX_NAME_LENGTH} characters.`;
  }

  const email = cleanEmail(input.email);
  if (!email) errors.email = 'Enter a valid email address.';

  const passwordError = validateNewPassword(input.password, email);
  if (passwordError) errors.password = passwordError;

  if (Object.keys(errors).length) return { errors };
  return { value: { name, email, password: input.password } };
}
