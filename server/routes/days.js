import { Router } from 'express';
import { todayInNairobi } from '../logic/dates.js';
import { entryDateError } from '../logic/validation.js';
import { savedBetween } from '../queries/goals.js';
import { isMarked, markDay, unmarkDay } from '../queries/no-spend-days.js';
import { listDay } from '../queries/transactions.js';

export const dayRoutes = Router();

// The address uses a date, or the word "today" for the current day in Nairobi.
dayRoutes.param('date', (req, res, next, date) => {
  const today = todayInNairobi();
  const day = date === 'today' ? today : date;
  const error = entryDateError(day, today);
  if (error) return res.status(400).json({ error });
  req.day = day;
  req.today = today;
  next();
});

dayRoutes.get('/:date', async (req, res) => {
  const [transactions, marked, savedCents] = await Promise.all([
    listDay(req.userId, req.day),
    isMarked(req.userId, req.day),
    savedBetween(req.userId, req.day, req.day),
  ]);
  res.json({
    date: req.day,
    today: req.today,
    transactions,
    totalCents: transactions.reduce((sum, item) => sum + item.amountCents, 0),
    savedCents,
    noSpend: marked && transactions.length === 0,
  });
});

dayRoutes.put('/:date/no-spend', async (req, res) => {
  if (!(await markDay(req.userId, req.day))) {
    return res.status(409).json({ error: 'This day already has spending.' });
  }
  res.sendStatus(204);
});

dayRoutes.delete('/:date/no-spend', async (req, res) => {
  await unmarkDay(req.userId, req.day);
  res.sendStatus(204);
});
