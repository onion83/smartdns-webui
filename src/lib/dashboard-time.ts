/** Backend bucket labels are server calendar dates, not UTC instants. */
export function dayLabel(day: string): string {
  return day.slice(5, 10);
}

export function nextLocalMidnight(timestamp: number): number {
  const date = new Date(timestamp);
  date.setDate(date.getDate() + 1);
  return date.getTime();
}
