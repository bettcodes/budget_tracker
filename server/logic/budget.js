// Budget rules. All amounts are whole cents and all dates are "YYYY-MM-DD".
// "spending" is a Map from date to the total spent on that date.
import { breakdown } from '../../public/shared/breakdown.js';
import { addDays, addMonths, calendarRange, daysBetween } from './dates.js';

/** The budget that applied on a date, or undefined. */
export function budgetOn(budgets, date) {
  return budgets.find((b) => b.startDate <= date && (b.endDate === null || b.endDate >= date));
}

/** The repeating period, counted from the budget's start date, that contains a date. */
export function periodContaining({ period, startDate }, date) {
  if (period === 'daily') return { start: date, end: date };
  if (period === 'weekly') {
    const start = addDays(startDate, Math.floor(daysBetween(startDate, date) / 7) * 7);
    return { start, end: addDays(start, 6) };
  }

  // Always count from the original start date, so 31 Jan goes to 28 Feb, then 31 Mar.
  const step = period === 'yearly' ? 12 : 1;
  const [startYear, startMonth] = startDate.split('-').map(Number);
  const [year, month] = date.split('-').map(Number);
  let count = Math.floor(((year - startYear) * 12 + month - startMonth) / step);
  if (addMonths(startDate, count * step) > date) count -= 1;
  return {
    start: addMonths(startDate, count * step),
    end: addDays(addMonths(startDate, (count + 1) * step), -1),
  };
}

/** Today's allowance: what is left of the budget, shared over the days left. Never below 0. */
export function dailyAllowance(budgetCents, spentBeforeCents, daysLeft) {
  return Math.max(0, Math.floor((budgetCents - spentBeforeCents) / daysLeft));
}

export function sumBetween(spending, start, end) {
  let total = 0;
  for (const [date, cents] of spending) if (date >= start && date <= end) total += cents;
  return total;
}

/** Everything the Home screen shows about a budget on one day. */
export function budgetStatus(budget, spending, today) {
  const { start, end } = periodContaining(budget, today);
  const daysLeft = daysBetween(today, end) + 1;
  const spentTodayCents = spending.get(today) ?? 0;
  const spentBeforeCents = sumBetween(spending, start, addDays(today, -1));
  const allowanceCents = dailyAllowance(budget.amountCents, spentBeforeCents, daysLeft);
  const leftToday = allowanceCents - spentTodayCents;
  const leftInPeriod = budget.amountCents - spentBeforeCents - spentTodayCents;
  return {
    period: budget.period,
    amountCents: budget.amountCents,
    periodStart: start,
    periodEnd: end,
    daysLeft,
    spentCents: spentBeforeCents + spentTodayCents,
    allowanceCents,
    leftTodayCents: Math.max(0, leftToday),
    overTodayCents: Math.max(0, -leftToday),
    leftCents: Math.max(0, leftInPeriod),
    overCents: Math.max(0, -leftInPeriod),
  };
}

const PERIOD_SIZE = { daily: 1, weekly: 2, monthly: 3, yearly: 4 };
const VIEW_SIZE = { day: 1, week: 2, month: 3, year: 4 };

/**
 * The limit for the current day, week, month or year.
 *
 * It starts as the planned split (yearly / 12, yearly / 52 and so on). It then moves
 * with spending: overspending earlier lowers it and saving earlier raises it, in the
 * same proportion as today's allowance. It is never more than the money left.
 *
 * Returns null if the view is longer than the budget: a monthly budget has no yearly limit.
 */
export function viewLimit(budget, spending, view, today) {
  if (VIEW_SIZE[view] > PERIOD_SIZE[budget.period]) return null;

  const period = periodContaining(budget, today);
  let { start, end } = period;
  if (VIEW_SIZE[view] < PERIOD_SIZE[budget.period]) {
    // Keep only the days that belong to the current budget period.
    const range = calendarRange(view, today);
    if (range.start > start) start = range.start;
    if (range.end < end) end = range.end;
  }

  const spentBefore = sumBetween(spending, period.start, addDays(start, -1));
  const available = Math.max(0, budget.amountCents - spentBefore);
  const daysToPeriodEnd = daysBetween(start, period.end) + 1;

  let limitCents;
  if (VIEW_SIZE[view] === PERIOD_SIZE[budget.period]) {
    limitCents = budget.amountCents;
  } else if (view === 'day') {
    limitCents = dailyAllowance(budget.amountCents, spentBefore, daysToPeriodEnd);
  } else {
    const split = breakdown(budget.period, available, period.start);
    const planned = view === 'week' ? split.weekly : split.monthly;
    const periodDays = daysBetween(period.start, period.end) + 1;
    // The tiny addition stops 20000.00 from becoming 19999.99 through decimal error.
    const adjusted = Math.floor((planned * periodDays) / daysToPeriodEnd + 1e-6);
    limitCents = Math.min(adjusted, available);
  }

  const spentCents = sumBetween(spending, start, end);
  return {
    start,
    end,
    daysLeft: daysBetween(today, end) + 1,
    limitCents,
    spentCents,
    leftCents: Math.max(0, limitCents - spentCents),
    overCents: Math.max(0, spentCents - limitCents),
  };
}

/**
 * Days in a row with spending inside that day's allowance, and an entry or a
 * "No spend" mark. If nothing is recorded yet today, today does not break it.
 * Returns the current streak and the best one ever.
 */
export function streaks(budgets, spending, noSpendDays, today) {
  if (!budgets.length) return { current: 0, best: 0 };
  let day = budgets.reduce((first, b) => (b.startDate < first ? b.startDate : first), today);
  let streak = 0;
  let best = 0;
  let budget;
  let period;
  let spentBefore = 0;

  for (; day <= today; day = addDays(day, 1)) {
    const active = budgetOn(budgets, day);
    if (!active) {
      budget = undefined;
      streak = 0;
      continue;
    }
    if (active !== budget || day > period.end) {
      budget = active;
      period = periodContaining(active, day);
      spentBefore = 0;
    }
    const spent = spending.get(day) ?? 0;
    const recorded = spending.has(day) || noSpendDays.has(day);
    const allowance = dailyAllowance(active.amountCents, spentBefore, daysBetween(day, period.end) + 1);
    if (recorded) streak = spent <= allowance ? streak + 1 : 0;
    else if (day !== today) streak = 0;
    best = Math.max(best, streak);
    spentBefore += spent;
  }
  return { current: streak, best };
}
