import { earnedBadges } from './logic/badges.js';
import { saveBadges } from './queries/badges.js';

/** Saves any badge earned since last time and returns the new ones. */
export async function awardBadges(userId, facts, owned, today) {
  const ownedTypes = new Set(owned.map((badge) => badge.type));
  const missing = earnedBadges(facts).filter((type) => !ownedTypes.has(type));
  return missing.length ? saveBadges(userId, missing, today) : [];
}
