// Splits a budget into smaller periods. Used by the browser and tested in Node.
// Results are exact cents, possibly with decimals. Round them only for display.

const isLeapYear = (year) => new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1;

const daysInMonth = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** Returns the smaller periods only. A daily budget has none. */
export function breakdown(period, amountCents, startDate) {
  const [year, month] = startDate.split('-').map(Number);

  if (period === 'yearly') {
    // The February inside a budget year is next year's if it starts in March or later.
    const februaryYear = month <= 2 ? year : year + 1;
    return {
      monthly: amountCents / 12,
      weekly: amountCents / 52,
      daily: amountCents / (isLeapYear(februaryYear) ? 366 : 365),
    };
  }
  if (period === 'monthly') {
    return {
      weekly: (amountCents * 12) / 52,
      daily: amountCents / daysInMonth(year, month),
    };
  }
  if (period === 'weekly') return { daily: amountCents / 7 };
  return {};
}
