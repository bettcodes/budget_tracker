import { api } from './api.js';
import { savingsJar } from './jar.js';
import {
  amountText, element, formatKsh, formatKshUp, shortDate, showErrors, showToast, whileBusy,
} from './shared.js';

const byId = (id) => document.getElementById(id);
const form = byId('goal-form');

let today;
let editingId = null;
let latestLoad = 0;

/** Friendly words for how a goal is going. Also used on Home. */
export function goalMessage(goal) {
  if (goal.status === 'done') return 'You did it! Goal reached. 🎉';
  if (goal.status === 'overdue') {
    return `The date has passed, but your ${formatKsh(goal.savedCents)} still counts. Pick a new date and keep going.`;
  }
  const daily = formatKshUp(goal.needed.dailyCents);
  if (goal.status === 'behind') return `A little behind, and that's okay. ${daily} a day still gets you there.`;
  return `You're on track. ${daily} a day gets you there.`;
}

function button(className, text, onClick) {
  const node = element('button', className, text);
  node.type = 'button';
  node.addEventListener('click', () => onClick(node));
  return node;
}

// ---------- New goal and edit goal form ----------

function openForm(goal) {
  editingId = goal?.id ?? null;
  form.reset();
  showErrors(form);
  form.elements.name.value = goal?.name ?? '';
  form.elements.target.value = goal ? amountText(goal.targetCents) : '';
  form.elements.deadline.value = goal?.deadline ?? '';
  form.elements.deadline.min = goal && goal.deadline < today ? goal.deadline : today;
  byId('goal-form-title').textContent = goal ? 'Edit goal' : 'New goal';
  byId('save-goal').textContent = goal ? 'Save changes' : 'Save goal';
  byId('delete-goal').hidden = !goal;
  form.hidden = false;
  byId('new-goal').hidden = true;
  form.scrollIntoView({ block: 'start' });
  form.elements.name.focus({ preventScroll: true });
}

function closeForm() {
  editingId = null;
  form.hidden = true;
  byId('new-goal').hidden = false;
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  whileBusy(byId('save-goal'), async () => {
    showErrors(form);
    await api(editingId ? 'PUT' : 'POST', editingId ? `/goals/${editingId}` : '/goals', {
      name: form.elements.name.value,
      target: form.elements.target.value,
      deadline: form.elements.deadline.value,
    });
    closeForm();
    showToast('Goal saved');
    await load();
  }, form);
});

byId('new-goal').addEventListener('click', () => openForm());
byId('cancel-goal').addEventListener('click', closeForm);
byId('delete-goal').addEventListener('click', () => {
  if (!confirm('Delete this goal and its deposits?')) return;
  whileBusy(byId('delete-goal'), async () => {
    await api('DELETE', `/goals/${editingId}`);
    closeForm();
    showToast('Goal deleted');
    await load();
  });
});

// ---------- Goal cards ----------

function neededRow({ needed }) {
  const list = element('dl', 'needed');
  for (const [label, cents] of [
    ['a day', needed.dailyCents], ['a week', needed.weeklyCents], ['a month', needed.monthlyCents],
  ]) {
    const item = element('div');
    item.append(element('dt', '', label), element('dd', '', formatKshUp(cents)));
    list.append(item);
  }
  return list;
}

async function removeDeposit(goalId, id) {
  try {
    await api('DELETE', `/goals/${goalId}/deposits/${id}`);
    showToast('Deposit removed');
  } catch (error) {
    showToast(error.message);
  }
  await load();
}

function depositHistory(goal) {
  const details = element('details', 'history');
  details.append(element('summary', '', `Deposits (${goal.deposits.length})`));
  const list = element('ul');
  for (const { id, amountCents, date } of goal.deposits) {
    const item = element('li');
    const remove = button('text-button', 'Remove', () => {
      if (confirm(`Remove the ${formatKsh(amountCents)} deposit?`)) {
        whileBusy(remove, () => removeDeposit(goal.id, id));
      }
    });
    remove.setAttribute('aria-label', `Remove ${formatKsh(amountCents)} from ${shortDate(date)}`);
    item.append(element('span', '', shortDate(date)), element('strong', '', formatKsh(amountCents)), remove);
    list.append(item);
  }
  details.append(list);
  return details;
}

function goalCard(goal) {
  const card = element('section', 'card goal');
  const top = element('div', 'goal-top');
  const text = element('div', 'goal-text');
  const days = goal.daysLeft === 1 ? '1 day left' : `${goal.daysLeft} days left`;
  text.append(
    element('h2', '', goal.name),
    element('p', 'goal-saved', `${formatKsh(goal.savedCents)} of ${formatKsh(goal.targetCents)}`),
    element('p', 'hint', goal.needed ? `By ${shortDate(goal.deadline, true)}, ${days}` : `Date: ${shortDate(goal.deadline, true)}`),
  );
  top.append(savingsJar(goal.percent), text);
  card.append(top, element('p', `goal-message ${goal.status}`, goalMessage(goal)));
  if (goal.needed) card.append(neededRow(goal));
  if (goal.deposits.length) card.append(depositHistory(goal));
  card.append(button('button quiet', 'Edit goal', () => openForm(goal)));
  return card;
}

async function load() {
  const request = ++latestLoad;
  try {
    const data = await api('GET', '/goals');
    if (request !== latestLoad) return;
    today = data.today;
    byId('goal-list').replaceChildren(...data.goals.map(goalCard));
    byId('goals-message').textContent = 'What are you saving for? Add your first goal.';
    byId('goals-message').hidden = data.goals.length > 0;
    byId('new-goal').disabled = false;
  } catch (error) {
    if (request !== latestLoad) return;
    byId('goal-list').replaceChildren();
    byId('goals-message').textContent = error.message;
    byId('goals-message').hidden = false;
  }
}

export const goalsScreen = {
  show: load,
  hide: closeForm,
  refresh() {
    if (form.hidden) load(); // never replace a form that is being filled in
  },
};
