import { api } from './api.js';
import { BADGES, celebrate } from './badges.js';
import { bucketLabels, drawSpendingChart } from './spending-chart.js';
import {
  CATEGORIES, categoryIcon, dayName, element, formatKsh, shortDate, showBigNumber,
} from './shared.js';

const byId = (id) => document.getElementById(id);
const viewButtons = [...document.querySelectorAll('[data-report]')];

let view = 'week';
let date = null; // null means the current period
let latestLoad = 0;

function periodTitle(report) {
  const { start, end, later } = report;
  if (view === 'day') return dayName(start, report.today);
  if (view === 'week') return later ? `${shortDate(start)} to ${shortDate(end, true)}` : 'This week';
  if (view === 'year') return start.slice(0, 4);
  return new Date(`${start}T00:00:00Z`).toLocaleDateString('en-GB', {
    month: 'long', year: 'numeric', timeZone: 'UTC',
  });
}

function comparisonText({ totalCents, previous, inProgress }) {
  const before = `the ${view} before`;
  const point = inProgress ? ' by this point' : '';
  if (previous.totalCents === 0) return `Nothing was recorded${point} ${before}.`;
  const difference = totalCents - previous.totalCents;
  if (difference === 0) return `Same as ${before}${point}.`;
  const direction = difference > 0 ? '▲' : '▼';
  const word = difference > 0 ? 'more' : 'less';
  return `${direction} ${formatKsh(Math.abs(difference))} ${word} than ${before}${point}.`;
}

function categoryRow({ category, cents, percent, previousCents }, largest, hasPrevious) {
  const item = element('li', 'category-row');
  const head = element('div', 'category-head');
  head.append(
    categoryIcon(category),
    element('span', 'category-name', CATEGORIES[category].label),
    element('strong', '', formatKsh(cents)),
  );
  const track = element('div', 'category-track');
  const bar = element('div', 'category-bar');
  bar.style.width = `${(cents / largest) * 100}%`;
  track.append(bar);
  const share = percent < 1 ? 'Under 1%' : `${percent}%`;
  const before = hasPrevious ? `. The ${view} before: ${formatKsh(previousCents)}` : '';
  item.append(head, track, element('p', 'hint', `${share} of spending${before}`));
  return item;
}

function showTable({ buckets }) {
  const rows = buckets.map((bucket) => {
    const row = element('tr');
    const name = element('th', '', bucketLabels(view, bucket.start).full);
    name.scope = 'row';
    row.append(name, element('td', '', formatKsh(bucket.cents)));
    return row;
  });
  byId('chart-table').replaceChildren(...rows);
}

function showReport(report) {
  const empty = report.totalCents === 0;
  byId('report-title').textContent = periodTitle(report);
  byId('report-earlier').disabled = !report.earlier;
  byId('report-later').disabled = !report.later;
  byId('report-earlier').onclick = () => { date = report.earlier; load(); };
  byId('report-later').onclick = () => { date = report.later; load(); };

  showBigNumber(byId('report-total'), formatKsh(report.totalCents));
  byId('report-compare').textContent = report.earlier ? comparisonText(report) : '';
  const extras = [];
  if (view !== 'day' && !empty) extras.push(`${formatKsh(Math.round(report.dailyAverageCents / 100) * 100)} a day on average`);
  if (report.savedCents > 0) extras.push(`${formatKsh(report.savedCents)} put into savings`);
  byId('report-extras').textContent = extras.join(' · ');

  byId('chart-card').hidden = empty || view === 'day';
  byId('chart-title').textContent = view === 'year' ? 'Spending by month' : 'Spending by day';
  if (!byId('chart-card').hidden) {
    showTable(report);
    const request = latestLoad;
    byId('chart-box').hidden = false;
    byId('chart-error').hidden = true;
    drawSpendingChart(byId('chart'), report, () => request === latestLoad).catch((error) => {
      byId('chart-box').hidden = true;
      byId('chart-error').hidden = false;
      byId('chart-error').textContent = `${error.message} The table below has the same numbers.`;
    });
  }

  const top = report.categories.slice(0, 3).map((row) => CATEGORIES[row.category].label);
  byId('top-areas').textContent = empty
    ? 'Nothing recorded in this period.'
    : `Top spending: ${top.join(', ')}`;
  byId('category-list').replaceChildren(
    ...report.categories.map((row) => categoryRow(
      row, report.categories[0].cents, report.previous.totalCents > 0,
    )),
  );
}

async function load() {
  const request = ++latestLoad;
  for (const button of viewButtons) button.setAttribute('aria-pressed', button.dataset.report === view);
  try {
    const report = await api('GET', `/reports/${view}${date ? `?date=${date}` : ''}`);
    if (request !== latestLoad) return;
    byId('report').hidden = false;
    byId('report-error').hidden = true;
    showReport(report);
  } catch (error) {
    if (request !== latestLoad) return;
    byId('report').hidden = true;
    byId('report-error').hidden = false;
    byId('report-error').textContent = error.message;
  }
}

for (const button of viewButtons) {
  button.addEventListener('click', () => {
    view = button.dataset.report;
    date = null;
    load();
  });
}

// ---------- Weekly recap and badges ----------

function recapText(recap) {
  const sentences = [];
  if (recap.totalCents === 0) sentences.push('You recorded no spending.');
  else {
    const difference = recap.totalCents - recap.previousCents;
    let first = `You spent ${formatKsh(recap.totalCents)}`;
    if (recap.previousCents > 0 && difference !== 0) {
      first += `, ${formatKsh(Math.abs(difference))} ${difference < 0 ? 'less' : 'more'} than the week before`;
    }
    sentences.push(`${first}.`, `Most went on ${CATEGORIES[recap.topCategory].label}.`);
  }
  if (recap.savedCents > 0) sentences.push(`You put ${formatKsh(recap.savedCents)} into savings. Nice work!`);
  if (recap.noSpendCount > 0) {
    sentences.push(`${recap.noSpendCount} no-spend ${recap.noSpendCount === 1 ? 'day' : 'days'}!`);
  }
  return sentences.join(' ');
}

function badgeItem({ type, earnedOn }) {
  const { icon, name, how } = BADGES[type];
  const item = element('li', earnedOn ? 'badge earned' : 'badge');
  const picture = element('span', 'badge-icon', earnedOn ? icon : '🔒');
  picture.setAttribute('aria-hidden', 'true');
  item.append(picture, element('strong', '', name), element('span', 'hint', earnedOn ? `Earned ${shortDate(earnedOn, true)}` : how));
  return item;
}

async function loadProgress() {
  try {
    const { recap, badges, newBadges } = await api('GET', '/reports/progress');
    byId('recap').hidden = false;
    byId('recap-title').textContent = recap ? `Last week, ${shortDate(recap.start)} to ${shortDate(recap.end)}` : 'Weekly recap';
    byId('recap-text').textContent = recap
      ? recapText(recap)
      : 'Nothing was recorded last week. Your next recap comes on Monday.';
    byId('badges').hidden = false;
    byId('badge-list').replaceChildren(...badges.map(badgeItem));
    celebrate(newBadges);
  } catch {
    // The report above already explains connection problems.
    byId('recap').hidden = true;
    byId('badges').hidden = true;
  }
}

function refresh() {
  load();
  loadProgress();
}

export const reportsScreen = {
  refresh,
  show() {
    date = null;
    refresh();
  },
};
