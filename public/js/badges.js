import { showToastNext } from './shared.js';

export const BADGES = {
  first_entry: { icon: '👣', name: 'First step', how: 'Record your first spend' },
  streak_3: { icon: '🔥', name: '3-day streak', how: 'Stay on budget 3 days in a row' },
  streak_7: { icon: '⚡', name: '7-day streak', how: 'Stay on budget 7 days in a row' },
  streak_30: { icon: '👑', name: '30-day streak', how: 'Stay on budget 30 days in a row' },
  first_deposit: { icon: '💰', name: 'Jar starter', how: 'Make your first deposit' },
  goal_half: { icon: '⛰️', name: 'Halfway there', how: 'Save half of a goal' },
  goal_reached: { icon: '🏆', name: 'Goal reached', how: 'Fill a savings jar' },
};

/** Celebrates badges the server has just awarded. */
export function celebrate(newBadges) {
  if (!newBadges.length) return;
  const names = newBadges.map((type) => BADGES[type].name).join(', ');
  showToastNext(`🏅 New ${newBadges.length === 1 ? 'badge' : 'badges'}: ${names}`);
}
