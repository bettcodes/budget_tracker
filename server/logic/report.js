// Report rules. All amounts are whole cents. "spending" is a Map from date to cents.
import { sumBetween } from './budget.js';
import { addDays, addMonths, calendarRange, daysBetween } from './dates.js';

/** The full day, week, month or year before this one. */
export function previousRange(view, { start }) {
  return calendarRange(view, addDays(start, -1));
}

/**
 * The dates to compare with. A finished period is compared with the whole one before.
 * One still running is compared only up to the same point, so 2 days are not
 * measured against a full week.
 */
export function comparisonRange(view, range, today) {
  const previous = previousRange(view, range);
  if (today >= range.end) return previous;
  const samePoint = view === 'year'
    ? addMonths(today, -12)
    : addDays(previous.start, daysBetween(range.start, today));
  return { start: previous.start, end: samePoint < previous.end ? samePoint : previous.end };
}

/** Bars for the chart: days for a week or month, months for a year, none for a day. */
export function chartBuckets(view, { start, end }, spending) {
  const buckets = [];
  if (view === 'day') return buckets;
  if (view === 'year') {
    for (let month = start; month <= end; month = addMonths(month, 1)) {
      const { end: monthEnd } = calendarRange('month', month);
      buckets.push({ start: month, cents: sumBetween(spending, month, monthEnd) });
    }
    return buckets;
  }
  for (let day = start; day <= end; day = addDays(day, 1)) {
    buckets.push({ start: day, cents: spending.get(day) ?? 0 });
  }
  return buckets;
}

/** Puts a report together from category totals, biggest first. */
export function buildReport({ view, range, compared, categoryTotals, spending, today }) {
  const sum = (key) => categoryTotals.reduce((total, row) => total + row[key], 0);
  const totalCents = sum('cents');
  // Average from the first ever entry, so a new user's average is not diluted.
  let firstDay = range.end;
  for (const day of spending.keys()) if (day < firstDay) firstDay = day;
  if (!spending.size || firstDay < range.start) firstDay = range.start;
  const lastDay = today < range.end ? today : range.end;
  return {
    view,
    ...range,
    inProgress: today < range.end,
    totalCents,
    dailyAverageCents: Math.round(totalCents / Math.max(1, daysBetween(firstDay, lastDay) + 1)),
    previous: { ...compared, totalCents: sum('previousCents') },
    categories: categoryTotals
      .filter((row) => row.cents > 0)
      .sort((a, b) => b.cents - a.cents || a.category.localeCompare(b.category))
      .map((row) => ({ ...row, percent: Math.round((row.cents / totalCents) * 100) })),
    buckets: chartBuckets(view, range, spending),
  };
}
