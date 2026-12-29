import { parseKsh } from '/shared/money.js';
import { api } from './api.js';
import { showDay, showDayError } from './day-list.js';
import {
  amountText, CATEGORIES, categoryIcon, element, formatKsh, previousDay, showErrors, showToast, whileBusy,
} from './shared.js';

const byId = (id) => document.getElementById(id);
const form = byId('spend-form');
const dateInput = byId('date');

let today; // always the server's Nairobi date, not the phone's
let editingId = null;
let latestLoad = 0;

// ---------- Form ----------

for (const [value, { label }] of Object.entries(CATEGORIES)) {
  const option = element('label', 'category');
  const radio = element('input');
  radio.type = 'radio';
  radio.name = 'category';
  radio.value = value;
  option.append(radio, categoryIcon(value), element('span', '', label));
  byId('savings-option').before(option);
}

const isSavings = () => form.elements.category.value === 'savings';

/** Savings need a goal instead of a note. */
function showFields() {
  const savings = isSavings();
  const hasGoals = byId('goal').options.length > 0;
  byId('goal-field').hidden = !savings;
  byId('note-field').hidden = savings;
  byId('goal').hidden = !hasGoals;
  byId('goal-empty').hidden = hasGoals;
  if (savings) byId('save').textContent = 'Add savings';
  else byId('save').textContent = editingId ? 'Save changes' : 'Save spend';
}

for (const radio of form.elements.category) radio.addEventListener('change', showFields);

function showEditing(id) {
  editingId = id;
  byId('form-title').textContent = id ? 'Edit spend' : 'Add a spend';
  byId('savings-option').hidden = Boolean(id); // a saved spend cannot become savings
  showFields();
  byId('edit-actions').hidden = !id;
  byId('repeats-section').hidden = Boolean(id) || !byId('repeats').childElementCount;
}

function clearForm() {
  const date = dateInput.value;
  form.reset();
  dateInput.value = date;
  showErrors(form);
  showEditing(null);
}

function startEdit(spend) {
  showErrors(form);
  form.elements.amount.value = amountText(spend.amountCents);
  form.elements.category.value = spend.category;
  form.elements.note.value = spend.note ?? '';
  dateInput.value = spend.date;
  showEditing(spend.id);
  updateDateButtons();
  focusEdit();
}

function focusEdit() {
  window.scrollTo({ top: 0 });
  form.elements.amount.focus({ preventScroll: true });
}

function updateDateButtons() {
  if (!today) return; // not loaded yet
  byId('pick-today').setAttribute('aria-pressed', dateInput.value === today);
  byId('pick-yesterday').setAttribute('aria-pressed', dateInput.value === previousDay(today));
}

function pickDate(date) {
  if (!date) return;
  dateInput.value = date;
  updateDateButtons();
  loadDay();
}

async function addSavings() {
  const goal = byId('goal').selectedOptions[0];
  if (!goal) throw new Error('Create a goal first, then add savings.');
  const cents = parseKsh(form.elements.amount.value);
  const saved = await api('POST', `/goals/${goal.value}/deposits`, {
    amount: form.elements.amount.value,
    date: dateInput.value || undefined,
  });
  clearForm();
  showToast(`${formatKsh(cents)} saved for ${goal.textContent}`, {
    label: 'Undo',
    run: () => undo(`/goals/${goal.value}/deposits/${saved.id}`),
  });
  refresh();
}

async function undo(path) {
  try {
    await api('DELETE', path);
    showToast('Removed');
  } catch (error) {
    showToast(error.message);
  }
  // The user may have moved to another screen, so app.js refreshes whichever is open.
  document.dispatchEvent(new Event('datachanged'));
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  whileBusy(byId('save'), async () => {
    showErrors(form);
    if (isSavings()) return addSavings();
    const id = editingId;
    const spend = {
      amount: form.elements.amount.value,
      category: form.elements.category.value,
      note: form.elements.note.value,
      date: dateInput.value || undefined, // the server then uses today
    };
    const saved = await api(id ? 'PUT' : 'POST', id ? `/transactions/${id}` : '/transactions', spend);
    clearForm();
    showToast(id ? 'Changes saved' : `${formatKsh(saved.amountCents)} saved`);
    refresh();
  }, form);
});

byId('cancel-edit').addEventListener('click', clearForm);

byId('delete').addEventListener('click', () => {
  if (!confirm('Delete this spend?')) return;
  whileBusy(byId('delete'), async () => {
    await api('DELETE', `/transactions/${editingId}`);
    clearForm();
    showToast('Spend deleted');
    refresh();
  });
});

dateInput.addEventListener('change', () => pickDate(dateInput.value));
byId('pick-today').addEventListener('click', () => pickDate(today));
byId('pick-yesterday').addEventListener('click', () => today && pickDate(previousDay(today)));

// ---------- One-tap repeats ----------

async function loadRepeats() {
  const { repeats } = await api('GET', '/transactions/repeats');
  byId('repeats').replaceChildren(...repeats.map(repeatButton));
  byId('repeats-section').hidden = !repeats.length || editingId !== null;
}

function repeatButton({ amountCents, category, note }) {
  const button = element('button', 'repeat');
  button.type = 'button';
  const text = element('span', 'repeat-text');
  text.append(
    element('strong', '', formatKsh(amountCents)),
    element('span', '', note ?? CATEGORIES[category].label),
  );
  button.append(categoryIcon(category), text);

  button.addEventListener('click', () => whileBusy(button, async () => {
    // No date is sent, so the server uses today.
    const saved = await api('POST', '/transactions', {
      amount: amountText(amountCents), category, note,
    });
    showToast(`${formatKsh(amountCents)} added to today`, {
      label: 'Undo',
      run: () => {
        if (editingId === saved.id) clearForm();
        return undo(`/transactions/${saved.id}`);
      },
    });
    refresh();
  }));
  return button;
}

// ---------- Goals to save for ----------

async function loadGoals() {
  const { goals } = await api('GET', '/goals');
  const chosen = byId('goal').value;
  byId('goal').replaceChildren(...goals.filter((goal) => goal.status !== 'done').map((goal) => {
    const option = element('option', '', goal.name);
    option.value = goal.id;
    option.selected = String(goal.id) === chosen;
    return option;
  }));
  showFields();
}

// ---------- Spending on the chosen day ----------

async function loadDay() {
  const load = ++latestLoad;
  try {
    const day = await api('GET', `/days/${dateInput.value || 'today'}`);
    if (load !== latestLoad) return; // a newer date was chosen meanwhile
    today = day.today;
    dateInput.max = today;
    dateInput.value = day.date;
    updateDateButtons();
    showDay(byId('add-day'), day, { onEdit: startEdit, onChange: loadDay });
  } catch (error) {
    if (load !== latestLoad) return;
    showDayError(byId('add-day'), error.message);
  }
}

function refresh() {
  // If the app stayed open past midnight, move a form still set to "today" to the new day.
  if (editingId === null && dateInput.value === today) dateInput.value = '';
  loadDay();
  // The spend form still works if these two fail to load.
  loadRepeats().catch(() => {});
  loadGoals().catch(() => {});
}

export const addScreen = {
  refresh,
  show() {
    refresh();
    if (editingId !== null) focusEdit();
  },
  hide() {
    latestLoad += 1; // ignore any answer still on its way
    if (editingId !== null) clearForm();
    dateInput.value = '';
  },
};

/** Opens this screen to edit a spend chosen on another screen. */
export function openForEdit(spend) {
  startEdit(spend);
  location.hash = '#add';
}
