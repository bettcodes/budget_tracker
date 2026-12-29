// Savings goal rules. All amounts are whole cents. Savings never affect the budget.
import { daysBetween } from './dates.js';

/**
 * Everything the screens show about a goal.
 * status is "done", "overdue", "behind" or "on_track".
 */
export function goalStatus({ targetCents, savedCents, startDate, deadline }, today) {
  const remainingCents = Math.max(0, targetCents - savedCents);
  const daysLeft = Math.max(0, daysBetween(today, deadline) + 1); // includes today
  const percent = Math.min(100, Math.floor((savedCents / targetCents) * 100));
  const progress = { remainingCents, daysLeft, percent, behindCents: 0, needed: null };

  if (remainingCents === 0) return { ...progress, status: 'done' };
  if (daysLeft === 0) return { ...progress, status: 'overdue' };

  // What an even plan would have saved by the end of yesterday.
  const totalDays = daysBetween(startDate, deadline) + 1;
  const daysPassed = Math.max(0, daysBetween(startDate, today));
  const plannedCents = Math.floor((targetCents * daysPassed) / totalDays);
  const behindCents = Math.max(0, plannedCents - savedCents);

  return {
    ...progress,
    status: behindCents > 0 ? 'behind' : 'on_track',
    behindCents,
    needed: savingsNeeded(remainingCents, daysLeft),
  };
}

/** Rounded up, so saving these amounts always reaches the target. Never more than what is missing. */
export function savingsNeeded(remainingCents, daysLeft) {
  const amount = (days) => Math.min(remainingCents, Math.ceil((remainingCents * days) / daysLeft));
  return {
    dailyCents: amount(1),
    weeklyCents: amount(7),
    monthlyCents: Math.min(remainingCents, Math.ceil((remainingCents * 365) / (12 * daysLeft))),
  };
}

/** The goal for the Home jar: the nearest deadline still running, then overdue, then finished. */
export function mainGoal(goals) {
  const order = { on_track: 0, behind: 0, overdue: 1, done: 2 };
  return [...goals].sort((a, b) =>
    order[a.status] - order[b.status] || a.deadline.localeCompare(b.deadline))[0] ?? null;
}
