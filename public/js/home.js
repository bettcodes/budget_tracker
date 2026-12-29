import { openForEdit } from './add-spend.js';
import { api } from './api.js';
import { celebrate } from './badges.js';
import { showDay, showDayError } from './day-list.js';
import { goalMessage } from './goals.js';
import { savingsJar } from './jar.js';
import {
  element, formatKsh, formatKshUp, formatWholeKsh, PERIODS, shortDate, showBigNumber, showToast,
} from './shared.js';

const byId = (id) => document.getElementById(id);
const viewButtons = [...document.querySelectorAll('[data-view]')];

let home;
let view = 'day';
let latestLoad = 0;

const days = (count) => `${count} ${count === 1 ? 'day' : 'days'}`;

function setCard({ title, amount = '', note = '', over = false }) {
  byId('budget-title').textContent = title;
  showBigNumber(byId('budget-amount'), amount);
  byId('budget-amount').hidden = !amount;
  byId('budget-note').textContent = note;
  byId('budget-card').classList.toggle('over', over);
}

function showToday() {
  const { budget, upcoming } = home;
  if (!budget) {
    setCard({
      title: 'Spent today',
      amount: formatKsh(home.day.totalCents),
      note: upcoming ? '' : 'Set a budget to see how much you can spend each day.',
    });
  } else if (budget.overTodayCents > 0) {
    setCard({
      title: 'Over today\'s limit by',
      amount: formatKshUp(budget.overTodayCents),
      note: budget.allowanceCents > 0
        ? `Today's limit was ${formatWholeKsh(budget.allowanceCents)}. Tomorrow's limit will adjust.`
        : 'This budget is already used up. Spend only on what you really need.',
      over: true,
    });
  } else {
    setCard({
      title: 'Left to spend today',
      amount: formatWholeKsh(budget.leftTodayCents),
      note: budget.allowanceCents > 0
        ? `Today's limit is ${formatWholeKsh(budget.allowanceCents)}`
        : 'This budget is used up for now.',
      over: budget.overCents > 0,
    });
  }
}

/** Fills the progress bar, or hides it when there is nothing to show. */
function setProgress(progress) {
  byId('budget-progress').hidden = !progress;
  if (!progress) return;
  const { spentCents, limitCents, label } = progress;
  const percent = limitCents > 0
    ? Math.min(100, Math.floor((spentCents / limitCents) * 100))
    : 100;
  byId('progress-fill').style.width = `${percent}%`;
  byId('progress').setAttribute('aria-valuenow', percent);
  byId('progress-label').textContent = label;
}

function showBudgetProgress() {
  const { budget } = home;
  if (!budget) return setProgress(null);
  const name = `${PERIODS[budget.period]} budget`;
  setProgress({
    spentCents: budget.spentCents,
    limitCents: budget.amountCents,
    label: budget.overCents > 0
      ? `${name}: over by ${formatKsh(budget.overCents)}, ${days(budget.daysLeft)} to go`
      : `${name}: ${formatKsh(budget.spentCents)} of ${formatKsh(budget.amountCents)} spent, ${days(budget.daysLeft)} to go`,
  });
}

/** Week, Month and Year. */
function showRange() {
  const { start, end, spentCents, limit } = home.views[view];
  const dates = (from, to) => `${shortDate(from)} to ${shortDate(to)}`;

  if (!home.budget) {
    setCard({ title: `Spent this ${view}`, amount: formatKsh(spentCents), note: dates(start, end) });
    return setProgress(null);
  }
  if (!limit) {
    // The view is longer than the budget, so there is no limit to show.
    setCard({ title: `${PERIODS[home.budget.period]} budget` });
    return setProgress(null);
  }

  const over = limit.overCents > 0;
  setCard({
    title: over ? `Over this ${view}'s limit by` : `Left to spend this ${view}`,
    amount: over ? formatKshUp(limit.overCents) : formatWholeKsh(limit.leftCents),
    note: dates(limit.start, limit.end),
    over,
  });
  setProgress({
    ...limit,
    label: `${formatKsh(limit.spentCents)} of ${formatWholeKsh(limit.limitCents)} spent, ${days(limit.daysLeft)} to go`,
  });
}

function showJar() {
  const { goal } = home;
  const text = element('div', 'goal-text');
  if (goal) {
    text.append(
      element('h2', '', goal.name),
      element('p', 'goal-saved', `${formatKsh(goal.savedCents)} of ${formatKsh(goal.targetCents)}`),
      element('p', 'hint', goalMessage(goal)),
    );
  } else {
    text.append(
      element('h2', '', 'Start a savings jar'),
      element('p', 'hint', 'Pick something to save for and watch it fill up.'),
    );
  }
  byId('jar-card').replaceChildren(savingsJar(goal?.percent ?? 0), text);
  byId('jar-card').hidden = false;
}

/** Explains why a newly saved budget is not in the numbers yet. */
function showUpcoming() {
  const { budget, upcoming } = home;
  byId('upcoming').hidden = !upcoming;
  if (!upcoming) return;
  const next = `Your ${upcoming.period} budget of ${formatKsh(upcoming.amountCents)} starts on ${shortDate(upcoming.startDate)}.`;
  byId('upcoming').textContent = budget
    ? `📅 ${next} Until then, Home uses your ${budget.period} budget of ${formatKsh(budget.amountCents)}.`
    : `📅 ${next}`;
}

/** Says what to do next to start or keep a streak. */
function explainStreak() {
  const { budget, upcoming, streak, day } = home;
  const open = (label, hash) => ({ label, run: () => { location.hash = hash; } });
  const recorded = day.transactions.length > 0 || day.noSpend;

  if (!budget && upcoming) {
    showToast(`Your streak can start on ${shortDate(upcoming.startDate)}, when your budget begins.`);
  } else if (!budget) {
    showToast('Set a budget first. Each day you stay within it adds to your streak.', open('Set', '#settings'));
  } else if (budget.overTodayCents > 0) {
    showToast('You are over today\'s limit. Stay within tomorrow\'s to start a new streak.');
  } else if (recorded) {
    showToast(`${days(streak)} within your limit! Record tomorrow too to keep it going.`);
  } else {
    showToast(
      `Add a spend or tap "No spend today" to ${streak ? 'keep' : 'start'} your streak. Stay within today's limit.`,
      open('Add', '#add'),
    );
  }
}

byId('streak').addEventListener('click', () => {
  if (home) explainStreak();
});

function render() {
  for (const button of viewButtons) button.setAttribute('aria-pressed', button.dataset.view === view);
  if (!home) return;
  byId('greeting').textContent = `Hi, ${home.name.split(' ')[0]}!`;
  byId('streak').hidden = false;
  byId('streak').textContent = home.streak ? `🔥 ${home.streak}-day streak` : '🌱 Start a streak';
  byId('budget-setup').hidden = Boolean(home.budget || home.upcoming);
  showUpcoming();
  if (view === 'day') {
    showToday();
    showBudgetProgress();
  } else {
    showRange();
  }
  showJar();
  showDay(byId('home-day'), home.day, { onEdit: openForEdit, onChange: load });
}

async function load() {
  const request = ++latestLoad;
  try {
    const data = await api('GET', '/home');
    if (request !== latestLoad) return;
    home = data;
    render();
    celebrate(data.newBadges);
  } catch (error) {
    if (request !== latestLoad) return;
    // Hide old numbers, so nobody spends based on them.
    home = undefined;
    setCard({ title: 'Left to spend today', amount: '–', note: 'Your budget could not be loaded.' });
    setProgress(null);
    byId('upcoming').hidden = true;
    byId('jar-card').hidden = true;
    byId('budget-setup').hidden = true;
    byId('streak').hidden = true;
    showDayError(byId('home-day'), error.message);
  }
}

for (const button of viewButtons) {
  button.addEventListener('click', () => {
    view = button.dataset.view;
    render();
  });
}

export const homeScreen = { show: load, refresh: load };
