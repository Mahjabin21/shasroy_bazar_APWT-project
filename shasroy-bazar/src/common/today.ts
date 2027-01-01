// Today in Bangladesh, as 2026-12-30 (also right on a server in another country)
export function todayInDhaka(daysAgo = 0): string {
  const date = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
  return date.toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
}
