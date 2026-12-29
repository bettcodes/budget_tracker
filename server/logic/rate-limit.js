/**
 * Allows `max` tries per key in each window. Counts live in memory, so they
 * reset when the app restarts and are not shared between copies of the app.
 */
export function rateLimiter(max, windowMinutes) {
  const windowMs = windowMinutes * 60_000;
  const entries = new Map();

  return {
    /** Counts a try. Returns false if the key has had too many. */
    allow(key, now = Date.now()) {
      if (entries.size > 10_000) {
        for (const [old, { endsAt }] of entries) if (endsAt <= now) entries.delete(old);
      }
      let entry = entries.get(key);
      if (!entry || entry.endsAt <= now) {
        entry = { count: 0, endsAt: now + windowMs };
        entries.set(key, entry);
      }
      entry.count += 1;
      return entry.count <= max;
    },
    /** Takes a try back, for example after a correct password. */
    refund(key) {
      const entry = entries.get(key);
      if (entry) entry.count -= 1;
    },
  };
}
