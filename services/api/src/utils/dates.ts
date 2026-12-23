const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDateStr(d: string): boolean {
  if (!DATE_RE.test(d)) return false;
  const parsed = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === d;
}

export function enumerateStayDates(checkIn: string, checkOut: string): string[] {
  if (!isValidDateStr(checkIn) || !isValidDateStr(checkOut)) {
    throw new Error('Dates must use YYYY-MM-DD format');
  }
  const start = new Date(`${checkIn}T00:00:00Z`);
  const end = new Date(`${checkOut}T00:00:00Z`);
  if (end <= start) {
    throw new Error('checkOut must be strictly after checkIn');
  }
  const dates: string[] = [];
  const cursor = new Date(start);
  while (cursor < end) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

export function addDays(baseDate: string, days: number): string {
  const dt = new Date(`${baseDate}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function hoursUntilCheckIn(checkIn: string, now = new Date()): number {
  // Assume standard 15:00 local-day check-in anchor (UTC simplified for local calc)
  const target = new Date(`${checkIn}T15:00:00Z`);
  return (target.getTime() - now.getTime()) / (1000 * 60 * 60);
}

export function roundMoney(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}
