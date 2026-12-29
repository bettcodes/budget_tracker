/** Every badge, in display order, with the rule for earning it. */
const RULES = {
  first_entry: ({ hasEntry }) => hasEntry,
  streak_3: ({ bestStreak }) => bestStreak >= 3,
  streak_7: ({ bestStreak }) => bestStreak >= 7,
  streak_30: ({ bestStreak }) => bestStreak >= 30,
  first_deposit: ({ goals }) => goals.some((goal) => goal.savedCents > 0),
  goal_half: ({ goals }) => goals.some((goal) => goal.percent >= 50),
  goal_reached: ({ goals }) => goals.some((goal) => goal.status === 'done'),
};

export const BADGE_TYPES = Object.keys(RULES);

/** The badges these facts have earned: { hasEntry, bestStreak, goals }. */
export function earnedBadges(facts) {
  return BADGE_TYPES.filter((type) => RULES[type](facts));
}
