// Money is handled as whole cents. Never use decimals in calculations.

export const MAX_CENTS = 100_000_000_000; // KSh 1 billion, same limit as the database

/** Turns typed text such as "150", "1,500" or "99.50" into cents, or null if invalid. */
export function parseKsh(text) {
  if (typeof text !== 'string') return null;
  const match = /^(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d{0,2}))?$/.exec(text.trim());
  if (!match) return null;
  const shillings = Number(match[1].replaceAll(',', ''));
  const cents = shillings * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return cents >= 1 && cents <= MAX_CENTS ? cents : null;
}
