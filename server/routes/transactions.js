import { Router } from 'express';
import { addDays, todayInNairobi } from '../logic/dates.js';
import { validateTransaction } from '../logic/validation.js';
import * as transactions from '../queries/transactions.js';
import { requireId } from './ids.js';

const REPEAT_DAYS = 60;

export const transactionRoutes = Router();

transactionRoutes.param('id', requireId('Spend not found.'));

function readTransaction(req, res) {
  const { value, errors } = validateTransaction(req.body, todayInNairobi());
  if (errors) res.status(400).json({ error: Object.values(errors)[0], fields: errors });
  return value;
}

transactionRoutes.get('/repeats', async (req, res) => {
  const since = addDays(todayInNairobi(), -REPEAT_DAYS);
  res.json({ repeats: await transactions.listRepeats(req.userId, since) });
});

transactionRoutes.post('/', async (req, res) => {
  const value = readTransaction(req, res);
  if (!value) return;
  res.status(201).json(await transactions.createTransaction(req.userId, value));
});

transactionRoutes.put('/:id', async (req, res) => {
  const value = readTransaction(req, res);
  if (!value) return;
  const changed = await transactions.updateTransaction(req.userId, req.params.id, value);
  if (!changed) return res.status(404).json({ error: 'Spend not found.' });
  res.json(changed);
});

transactionRoutes.delete('/:id', async (req, res) => {
  const deleted = await transactions.deleteTransaction(req.userId, req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Spend not found.' });
  res.sendStatus(204);
});
