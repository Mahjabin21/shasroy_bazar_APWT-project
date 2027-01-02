// Today in Bangladesh, as 2026-12-30 (also right on a server in another country)
export function todayInDhaka(daysAgo = 0): string {
  const date = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
  return date.toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
}

// Whole days from today in Bangladesh until a date, 0 when it is today
export function daysUntil(date: string): number {
  const day = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00Z`).getTime();
  return Math.round((day(date) - day(todayInDhaka())) / (24 * 60 * 60 * 1000));
}
