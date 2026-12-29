// Shows one screen at a time, based on the part of the address after "#".
import { addScreen } from './add-spend.js';
import { goalsScreen } from './goals.js';
import { homeScreen } from './home.js';
import { reportsScreen } from './reports.js';
import { settingsScreen } from './settings.js';

const screens = {
  home: homeScreen,
  reports: reportsScreen,
  add: addScreen,
  goals: goalsScreen,
  settings: settingsScreen,
};
let current;

function openScreen() {
  const name = location.hash.slice(1);
  const next = Object.hasOwn(screens, name) ? name : 'home';
  if (next === current) return;
  if (current) screens[current].hide?.();
  current = next;

  for (const id of Object.keys(screens)) document.getElementById(id).hidden = id !== next;
  for (const link of document.querySelectorAll('.bottom-nav a')) {
    if (link.hash === `#${next}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  window.scrollTo(0, 0);
  screens[next].show();
}

window.addEventListener('hashchange', openScreen);

// Coming back to the app may mean a new day, so load fresh numbers.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) screens[current].refresh?.();
});

window.addEventListener('online', () => screens[current].refresh?.());

document.addEventListener('datachanged', () => screens[current].refresh?.());

// After logging out, "Back" may bring this page out of the browser's memory. Load it again.
window.addEventListener('pageshow', (event) => {
  if (event.persisted) location.reload();
});

openScreen();
