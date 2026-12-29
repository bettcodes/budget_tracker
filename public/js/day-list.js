// The list of spends on one day, used on Home and on Add a spend.
import { api } from './api.js';
import { CATEGORIES, categoryIcon, dayName, element, formatKsh, whileBusy } from './shared.js';

function spendRow(spend, onEdit) {
  const { label } = CATEGORIES[spend.category];
  const button = element('button', 'spend');
  button.type = 'button';
  button.setAttribute('aria-label', `Edit ${spend.note ?? label}, ${formatKsh(spend.amountCents)}`);
  const text = element('span', 'spend-text');
  text.append(element('strong', '', spend.note ?? label));
  if (spend.note) text.append(element('span', '', label));
  button.append(categoryIcon(spend.category), text, element('strong', 'spend-amount', formatKsh(spend.amountCents)));
  button.addEventListener('click', () => onEdit(spend));
  const item = element('li');
  item.append(button);
  return item;
}

function noSpendButton(day, onChange) {
  const label = day.date === day.today ? 'No spend today' : 'No spend on this day';
  const button = element('button', 'button quiet no-spend', day.noSpend ? 'Undo no spend' : label);
  button.type = 'button';
  button.addEventListener('click', () => whileBusy(button, async () => {
    await api(day.noSpend ? 'DELETE' : 'PUT', `/days/${day.date}/no-spend`);
    await onChange();
  }));
  return button;
}

/** Fills a card with a day's spending. */
export function showDay(card, day, { onEdit, onChange }) {
  const header = element('div', 'day-header');
  header.append(
    element('h2', 'day-title', dayName(day.date, day.today)),
    element('strong', 'day-total', formatKsh(day.totalCents)),
  );
  if (day.transactions.length) {
    const list = element('ul', 'spend-list');
    list.append(...day.transactions.map((spend) => spendRow(spend, onEdit)));
    card.replaceChildren(header, list);
  } else {
    const message = day.noSpend ? 'No spend day. Nice one! 🎉' : 'Nothing recorded yet.';
    card.replaceChildren(header, element('p', 'day-message', message), noSpendButton(day, onChange));
  }
  if (day.savedCents > 0) {
    card.append(element('p', 'day-saved', `Plus ${formatKsh(day.savedCents)} put into savings`));
  }
}

export function showDayError(card, message) {
  card.replaceChildren(element('h2', '', 'Spending'), element('p', 'day-message', message));
}
