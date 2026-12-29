import { Router } from 'express';
import { todayInNairobi } from '../logic/dates.js';
import { goalStatus } from '../logic/savings.js';
import { validateDeposit, validateGoal } from '../logic/validation.js';
import * as goals from '../queries/goals.js';
import { requireId } from './ids.js';

export const goalRoutes = Router();

const goalMissing = (res) => res.status(404).json({ error: 'Goal not found.' });
const invalid = (res, errors) =>
  res.status(400).json({ error: Object.values(errors)[0], fields: errors });

goalRoutes.param('id', requireId('Goal not found.'));
goalRoutes.param('depositId', requireId('Deposit not found.'));

goalRoutes.get('/', async (req, res) => {
  const today = todayInNairobi();
  const [list, deposits] = await Promise.all([
    goals.listGoals(req.userId),
    goals.listDeposits(req.userId),
  ]);
  res.json({
    today,
    goals: list.map((goal) => ({
      ...goal,
      ...goalStatus(goal, today),
      deposits: deposits.filter((deposit) => deposit.goalId === goal.id),
    })),
  });
});

goalRoutes.post('/', async (req, res) => {
  const today = todayInNairobi();
  const { value, errors } = validateGoal(req.body, today);
  if (errors) return invalid(res, errors);
  await goals.createGoal(req.userId, value, today);
  res.sendStatus(201);
});

goalRoutes.put('/:id', async (req, res) => {
  const currentDeadline = await goals.getDeadline(req.userId, req.params.id);
  if (!currentDeadline) return goalMissing(res);
  const { value, errors } = validateGoal(req.body, todayInNairobi(), currentDeadline);
  if (errors) return invalid(res, errors);
  if (!(await goals.updateGoal(req.userId, req.params.id, value))) return goalMissing(res);
  res.sendStatus(204);
});

goalRoutes.delete('/:id', async (req, res) => {
  if (!(await goals.deleteGoal(req.userId, req.params.id))) return goalMissing(res);
  res.sendStatus(204);
});

goalRoutes.post('/:id/deposits', async (req, res) => {
  const { value, errors } = validateDeposit(req.body, todayInNairobi());
  if (errors) return invalid(res, errors);
  const id = await goals.createDeposit(req.userId, req.params.id, value);
  if (!id) return goalMissing(res);
  res.status(201).json({ id });
});

goalRoutes.delete('/:id/deposits/:depositId', async (req, res) => {
  const { id, depositId } = req.params;
  if (!(await goals.deleteDeposit(req.userId, id, depositId))) {
    return res.status(404).json({ error: 'Deposit not found.' });
  }
  res.sendStatus(204);
});
