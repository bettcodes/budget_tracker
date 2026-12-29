import { breakdown } from '/shared/breakdown.js';
import { parseKsh } from '/shared/money.js';
import { loadAccount } from './account.js';
import { api } from './api.js';
import {
  amountText, element, formatKsh, PERIODS, shortDate, showErrors, showToast, whileBusy,
} from './shared.js';

const byId = (id) => document.getElementById(id);
const form = byId('budget-form');

for (const [value, label] of Object.entries(PERIODS)) {
  const option = element('label', 'period');
  const radio = element('input');
  radio.type = 'radio';
  radio.name = 'period';
  radio.value = value;
  option.append(radio, element('span', '', label));
  byId('periods').append(option);
}

/** Always 2 decimals. This is the only place the split is rounded. */
const splitText = (cents) => `KSh\u00A0${(cents / 100).toLocaleString('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})}`;

/** Shows the split for what is typed now, or hides it if the form is incomplete. */
function showBreakdown() {
  const amountCents = parseKsh(form.elements.amount.value);
  const startDate = form.elements.startDate.value;
  const parts = amountCents !== null && startDate
    ? Object.entries(breakdown(form.elements.period.value, amountCents, startDate))
    : [];

  byId('breakdown').hidden = parts.length === 0;
  byId('breakdown-list').replaceChildren(...parts.map(([period, cents]) => {
    const row = element('div');
    row.append(element('dt', '', PERIODS[period]), element('dd', '', splitText(cents)));
    return row;
  }));
}

form.addEventListener('input', showBreakdown);

function summary({ current, upcoming }) {
  const parts = [];
  if (current) {
    parts.push(`Now: ${PERIODS[current.period]}, ${formatKsh(current.amountCents)} (${shortDate(current.periodStart)} to ${shortDate(current.periodEnd)}).`);
  }
  if (upcoming) {
    parts.push(`Next: ${PERIODS[upcoming.period]}, ${formatKsh(upcoming.amountCents)} from ${shortDate(upcoming.startDate)}.`);
  }
  return parts.join(' ') || 'You have not set a budget yet.';
}

async function load() {
  showErrors(form);
  form.inert = true; // until the current budget has loaded, or it would replace what was typed
  try {
    const data = await api('GET', '/budget');
    byId('budget-summary').textContent = summary(data);
    const budget = data.upcoming ?? data.current;
    form.elements.period.value = budget?.period ?? 'monthly';
    form.elements.amount.value = budget ? amountText(budget.amountCents) : '';
    // Changes begin with the current period, so earlier periods stay as they were.
    form.elements.startDate.value = data.upcoming?.startDate ?? data.current?.periodStart ?? data.today;
    showBreakdown();
  } catch (error) {
    byId('budget-summary').textContent = error.message;
  } finally {
    form.inert = false;
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  whileBusy(byId('save-budget'), async () => {
    showErrors(form);
    await api('PUT', '/budget', {
      period: form.elements.period.value,
      amount: form.elements.amount.value,
      startDate: form.elements.startDate.value,
    });
    showToast('Budget saved');
    location.hash = '#home';
  }, form);
});

export const settingsScreen = {
  show() {
    load();
    loadAccount();
  },
};
