// The page for people who are not logged in. It shows one form at a time.
import { api } from './api.js';
import { showErrors, showToast, whileBusy } from './shared.js';

const byId = (id) => document.getElementById(id);
const forms = [...document.querySelectorAll('form')];
let resetToken = null;

function openForm() {
  let name = location.hash.slice(1);
  if (name.startsWith('reset=')) {
    resetToken = name.slice('reset='.length);
    name = 'reset';
    // Keep the secret link out of the address bar and history.
    history.replaceState(null, '', '/login.html');
  }
  const form = forms.find(({ id }) => id === name) ?? byId('login');
  for (const other of forms) other.hidden = other !== form;
  byId('forgot-done').hidden = true;
  showErrors(form);
  form.querySelector('input').focus();
}

/** Runs a form's work when it is sent, and shows any problems inside the form. */
function onSubmit(id, work) {
  const form = byId(id);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    whileBusy(form.querySelector('[type="submit"]'), async () => {
      showErrors(form);
      await work(Object.fromEntries(new FormData(form)));
    }, form);
  });
}

const openApp = () => location.replace('/');

onSubmit('login', async (values) => {
  await api('POST', '/auth/login', values);
  openApp();
});

onSubmit('signup', async (values) => {
  await api('POST', '/auth/signup', values);
  openApp();
});

onSubmit('forgot', async (values) => {
  byId('forgot-done').hidden = true;
  await api('POST', '/auth/forgot', values);
  byId('forgot-done').hidden = false;
});

onSubmit('reset', async ({ password }) => {
  await api('POST', '/auth/reset', { token: resetToken, password });
  byId('reset').reset();
  location.hash = '#login';
  showToast('Password changed. Log in with the new one.');
});

for (const button of document.querySelectorAll('[data-show]')) {
  button.addEventListener('click', () => {
    const input = byId(button.dataset.show);
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.textContent = show ? 'Hide' : 'Show';
    button.setAttribute('aria-pressed', show);
  });
}

window.addEventListener('hashchange', openForm);
openForm();
