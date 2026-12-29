// Dates are plain "YYYY-MM-DD" text, so they never shift between timezones.

const nairobiDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Nairobi',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The calendar date in Nairobi at a given moment (default: now). */
export function todayInNairobi(now = new Date()) {
  const parts = Object.fromEntries(
    nairobiDate.formatToParts(now).map(({ type, value }) => [type, value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** Moves a date forward, or backward with a negative number of days. */
export function addDays(date, days) {
  const moved = new Date(`${date}T00:00:00Z`);
  moved.setUTCDate(moved.getUTCDate() + days);
  return moved.toISOString().slice(0, 10);
}

/** True only for real calendar dates written as "YYYY-MM-DD". */
export function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** Whole days from one date to another. Tomorrow is 1 day after today. */
export function daysBetween(from, to) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** Moves by months. If the day does not exist, uses the month's last day (31 Jan -> 28 Feb). */
export function addMonths(date, months) {
  const [year, month, day] = date.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

/** The calendar day, week (from Monday), month or year that contains a date. */
export function calendarRange(view, date) {
  if (view === 'day') return { start: date, end: date };
  if (view === 'week') {
    const daysSinceMonday = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
    const start = addDays(date, -daysSinceMonday);
    return { start, end: addDays(start, 6) };
  }
  if (view === 'month') {
    const start = `${date.slice(0, 7)}-01`;
    return { start, end: addDays(addMonths(start, 1), -1) };
  }
  if (view === 'year') return { start: `${date.slice(0, 4)}-01-01`, end: `${date.slice(0, 4)}-12-31` };
  throw new Error(`Unknown view: ${view}`);
}
