const months = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
];

function startsAfter(date: string, now: number) {
  const [match, day, month, year] = date.match(/^(\d{1,2}) ([a-z]+) (\d{4})(?:$|[ –—-])/i) ?? [];
  const monthIndex = months.indexOf(month?.toLowerCase());
  return Boolean(match && monthIndex >= 0 && Date.UTC(Number(year), monthIndex, Number(day)) > now);
}

// The wiki marks which events have ended. A start date alone cannot tell us when an event ends.
export function splitEvents<T extends { date: string }>(current: T[], recent: T[], now: number) {
  const live: T[] = [];
  const upcoming: T[] = [];
  const past: T[] = [];
  for (const event of current) (startsAfter(event.date, now) ? upcoming : live).push(event);
  for (const event of recent) (startsAfter(event.date, now) ? upcoming : past).push(event);
  return { live, upcoming, past };
}
