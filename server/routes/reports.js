import { Router } from 'express';
import { awardBadges } from '../award-badges.js';
import { streaks } from '../logic/budget.js';
import { BADGE_TYPES } from '../logic/badges.js';
import { addDays, calendarRange, todayInNairobi } from '../logic/dates.js';
import { buildReport, comparisonRange, previousRange } from '../logic/report.js';
import { goalStatus } from '../logic/savings.js';
import { entryDateError } from '../logic/validation.js';
import { listBadges } from '../queries/badges.js';
import { listBudgets } from '../queries/budgets.js';
import { listGoals, savedBetween } from '../queries/goals.js';
import { listMarkedDays } from '../queries/no-spend-days.js';
import { categoryTotals, dailyTotals } from '../queries/transactions.js';

export const reportRoutes = Router();

const VIEWS = ['day', 'week', 'month', 'year'];

// These run together, because each trip to the database takes time.
async function loadReport(userId, view, date, today, spendingQuery) {
  const range = calendarRange(view, date);
  const compared = comparisonRange(view, range, today);
  const [spending, totals, savedCents] = await Promise.all([
    spendingQuery,
    categoryTotals(userId, range, compared),
    savedBetween(userId, range.start, range.end),
  ]);
  return {
    ...buildReport({ view, range, compared, categoryTotals: totals, spending, today }),
    savedCents,
  };
}

// Last week's recap and all badges.
reportRoutes.get('/progress', async (req, res) => {
  const today = todayInNairobi();
  const lastWeek = previousRange('week', calendarRange('week', today));
  const spendingQuery = dailyTotals(req.userId);
  const [budgets, spending, noSpendDays, goals, owned, report] = await Promise.all([
    listBudgets(req.userId),
    spendingQuery,
    listMarkedDays(req.userId),
    listGoals(req.userId),
    listBadges(req.userId),
    loadReport(req.userId, 'week', lastWeek.start, today, spendingQuery),
  ]);
  const newBadges = await awardBadges(req.userId, {
    hasEntry: spending.size > 0,
    bestStreak: streaks(budgets, spending, noSpendDays, today).best,
    goals: goals.map((goal) => ({ ...goal, ...goalStatus(goal, today) })),
  }, owned, today);

  const noSpendCount = [...noSpendDays].filter(
    (day) => day >= lastWeek.start && day <= lastWeek.end && !spending.has(day),
  ).length;
  const hasRecap = report.totalCents > 0 || report.savedCents > 0 || noSpendCount > 0;

  const earned = new Map(owned.map((badge) => [badge.type, badge.earnedOn]));
  for (const type of newBadges) earned.set(type, today);
  res.json({
    recap: hasRecap ? {
      start: report.start,
      end: report.end,
      totalCents: report.totalCents,
      previousCents: report.previous.totalCents,
      topCategory: report.categories[0]?.category ?? null,
      savedCents: report.savedCents,
      noSpendCount,
    } : null,
    badges: BADGE_TYPES.map((type) => ({ type, earnedOn: earned.get(type) ?? null })),
    newBadges,
  });
});

reportRoutes.get('/:view', async (req, res) => {
  const { view } = req.params;
  if (!VIEWS.includes(view)) return res.status(404).json({ error: 'Report not found.' });
  const today = todayInNairobi();
  const date = req.query.date ?? today;
  const error = entryDateError(date, today);
  if (error) return res.status(400).json({ error });

  const spendingQuery = dailyTotals(req.userId);
  const [spending, report] = await Promise.all([
    spendingQuery,
    loadReport(req.userId, view, date, today, spendingQuery),
  ]);
  let first = today;
  for (const day of spending.keys()) if (day < first) first = day;
  res.json({
    ...report,
    today,
    // Dates for the arrows, or null when there is nothing further that way.
    earlier: first < report.start ? previousRange(view, report).start : null,
    later: report.end < today ? addDays(report.end, 1) : null,
  });
});
