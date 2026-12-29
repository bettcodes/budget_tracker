import { Router } from 'express';
import { budgetOn, periodContaining } from '../logic/budget.js';
import { todayInNairobi } from '../logic/dates.js';
import { validateBudget } from '../logic/validation.js';
import { listBudgets, saveBudget } from '../queries/budgets.js';

export const budgetRoutes = Router();

budgetRoutes.get('/', async (req, res) => {
  const today = todayInNairobi();
  const budgets = await listBudgets(req.userId);
  const current = budgetOn(budgets, today);
  const upcoming = budgets.find((budget) => budget.startDate > today);
  res.json({
    today,
    current: current ? { ...current, ...periodDates(current, today) } : null,
    upcoming: upcoming ?? null,
  });
});

function periodDates(budget, today) {
  const { start, end } = periodContaining(budget, today);
  return { periodStart: start, periodEnd: end };
}

budgetRoutes.put('/', async (req, res) => {
  const { value, errors } = validateBudget(req.body, todayInNairobi());
  if (errors) return res.status(400).json({ error: Object.values(errors)[0], fields: errors });
  await saveBudget(req.userId, value);
  res.sendStatus(204);
});
