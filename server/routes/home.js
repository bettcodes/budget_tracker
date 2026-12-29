import { Router } from 'express';
import { awardBadges } from '../award-badges.js';
import { budgetOn, budgetStatus, streaks, sumBetween, viewLimit } from '../logic/budget.js';
import { calendarRange, todayInNairobi } from '../logic/dates.js';
import { goalStatus, mainGoal } from '../logic/savings.js';
import { listBadges } from '../queries/badges.js';
import { listBudgets } from '../queries/budgets.js';
import { listGoals, savedBetween } from '../queries/goals.js';
import { listMarkedDays } from '../queries/no-spend-days.js';
import { dailyTotals, listDay } from '../queries/transactions.js';
import { getName } from '../queries/users.js';

export const homeRoutes = Router();

homeRoutes.get('/', async (req, res) => {
  const today = todayInNairobi();
  const [
    name, budgets, spending, noSpendDays, transactions, goalRows, savedCents, ownedBadges,
  ] = await Promise.all([
    getName(req.userId),
    listBudgets(req.userId),
    dailyTotals(req.userId),
    listMarkedDays(req.userId),
    listDay(req.userId, today),
    listGoals(req.userId),
    savedBetween(req.userId, today, today),
    listBadges(req.userId),
  ]);

  const goals = goalRows.map((goal) => ({ ...goal, ...goalStatus(goal, today) }));
  const streak = streaks(budgets, spending, noSpendDays, today);
  const newBadges = await awardBadges(
    req.userId,
    { hasEntry: spending.size > 0, bestStreak: streak.best, goals },
    ownedBadges,
    today,
  );

  const budget = budgetOn(budgets, today);
  const views = {};
  for (const view of ['day', 'week', 'month', 'year']) {
    const range = calendarRange(view, today);
    views[view] = {
      ...range,
      spentCents: sumBetween(spending, range.start, range.end),
      limit: budget ? viewLimit(budget, spending, view, today) : null,
    };
  }

  res.json({
    today,
    name,
    streak: streak.current,
    newBadges,
    budget: budget ? budgetStatus(budget, spending, today) : null,
    upcoming: budgets.find((b) => b.startDate > today) ?? null,
    views,
    goal: mainGoal(goals),
    day: {
      date: today,
      today,
      transactions,
      totalCents: transactions.reduce((sum, item) => sum + item.amountCents, 0),
      savedCents,
      noSpend: noSpendDays.has(today) && transactions.length === 0,
    },
  });
});
