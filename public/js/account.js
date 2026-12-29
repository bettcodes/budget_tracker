// The "Your account" part of Settings: log out, and delete everything.
import { api } from './api.js';
import { showErrors, whileBusy } from './shared.js';

const byId = (id) => document.getElementById(id);
const form = byId('delete-account');

// Loading a fresh page also clears this person's numbers from memory.
const leave = () => location.replace('/login.html');

export async function loadAccount() {
  form.reset();
  showErrors(form);
  byId('delete-section').open = false;
  try {
    const { name, email } = await api('GET', '/account');
    byId('account-name').textContent = name;
    byId('account-email').textContent = email;
    byId('delete-username').value = email;
  } catch (error) {
    byId('account-name').textContent = error.message;
  }
}

byId('log-out').addEventListener('click', () => {
  whileBusy(byId('log-out'), async () => {
    await api('POST', '/auth/logout');
    leave();
  });
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  whileBusy(byId('delete-account-button'), async () => {
    showErrors(form);
    await api('DELETE', '/account', { password: form.elements.password.value });
    leave();
  }, form);
});
