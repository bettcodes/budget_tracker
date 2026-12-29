// Helpers used by more than one screen.

export const CATEGORIES = {
  food: { label: 'Food', icon: '🍛' },
  transport: { label: 'Transport', icon: '🚌' },
  data_airtime: { label: 'Data & Airtime', icon: '📱' },
  rent: { label: 'Rent', icon: '🏠' },
  school: { label: 'School', icon: '📚' },
  fun: { label: 'Fun', icon: '🎉' },
  mpesa_charges: { label: 'M\u2011PESA charges', icon: '💸' },
  other: { label: 'Other', icon: '✨' },
};

/** 150000 becomes "1,500" and 9950 becomes "99.50". */
export function amountText(cents) {
  const digits = cents % 100 === 0 ? 0 : 2;
  return (cents / 100).toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export const formatKsh = (cents) => `KSh\u00A0${amountText(cents)}`; // \u00A0 keeps both on one line

export const PERIODS = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly', yearly: 'Yearly' };

/** For limits and money left: hides cents by rounding down, so it never promises too much. */
export const formatWholeKsh = (cents) =>
  formatKsh(cents >= 100 ? Math.floor(cents / 100) * 100 : cents);

/** For amounts to save or already overspent: rounds up to whole shillings. */
export const formatKshUp = (cents) => formatKsh(Math.ceil(cents / 100) * 100);

/** "2026-03-09" becomes "9 Mar". */
export function shortDate(date, withYear = false) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: withYear ? 'numeric' : undefined, timeZone: 'UTC',
  });
}

/** Shows a big number. The style sheet uses its length to keep it on one line. */
export function showBigNumber(node, text) {
  node.textContent = text;
  node.style.setProperty('--length', text.length);
}

/** Creates an element. Text is never treated as HTML, so notes cannot inject code. */
export function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function categoryIcon(category) {
  const icon = element('span', 'icon', CATEGORIES[category].icon);
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}

export function previousDay(date) {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}

export function dayName(date, today) {
  if (date === today) return 'Today';
  if (date === previousDay(today)) return 'Yesterday';
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  });
}

/** Shows a message under each wrong field and moves to the first one. */
export function showErrors(form, fields = {}) {
  for (const node of form.querySelectorAll('[data-error]')) {
    node.textContent = fields[node.dataset.error] ?? '';
  }
  const first = Object.keys(fields)[0];
  if (first) form.querySelector(`[name="${first}"]`)?.focus();
}

/** Disables a button while its request runs, so a double tap cannot save twice. */
export async function whileBusy(button, work, form) {
  if (button.disabled) return;
  button.disabled = true;
  try {
    await work();
  } catch (error) {
    if (form && error.fields && Object.keys(error.fields).length) showErrors(form, error.fields);
    else showToast(error.message);
  } finally {
    button.disabled = false;
  }
}

const toast = document.getElementById('toast');
const toastText = document.getElementById('toast-text');
const toastAction = document.getElementById('toast-action');
let toastTimer;
let waitingToast = null;

/** Shows a short message, with an optional button such as { label: 'Undo', run }. */
export function showToast(text, action) {
  clearTimeout(toastTimer);
  toastText.textContent = text;
  toastAction.hidden = !action;
  toastAction.textContent = action?.label ?? '';
  toastAction.onclick = () => {
    toast.classList.remove('visible');
    action.run();
  };
  toast.classList.add('visible');
  toastTimer = setTimeout(hideToast, Math.max(action ? 7000 : 3500, text.length * 70));
}

function hideToast() {
  toast.classList.remove('visible');
  if (!waitingToast) return;
  const text = waitingToast;
  waitingToast = null;
  toastTimer = setTimeout(() => showToast(text), 300);
}

/** Shows a message after the current one, so it never covers an Undo button. */
export function showToastNext(text) {
  if (toast.classList.contains('visible')) waitingToast = text;
  else showToast(text);
}
