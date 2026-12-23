/** Civil date arithmetic; never use local Date setters or add 30 days for a month. */
export type Frequency = 'MONTHLY' | 'QUARTERLY' | 'YEARLY';
export type Timing = 'ADVANCE' | 'ARREARS';
const months: Record<Frequency, number> = { MONTHLY: 1, QUARTERLY: 3, YEARLY: 12 };
const iso = (value: Date) => value.toISOString().slice(0, 10);
const asDate = (value: string) => new Date(value + 'T00:00:00.000Z');
const monthEnd = (year: number, month: number) => new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

export function businessDate(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => parts.find(p => p.type === type)!.value;
  return part('year') + '-' + part('month') + '-' + part('day');
}

export function addDays(value: string, days: number): string {
  const d = asDate(value);
  d.setUTCDate(d.getUTCDate() + days);
  return iso(d);
}

export function boundary(anchor: string, frequency: Frequency, index: number): string {
  const d = asDate(anchor);
  const year = d.getUTCFullYear(), month = d.getUTCMonth(), day = d.getUTCDate();
  const target = new Date(Date.UTC(year, month + months[frequency] * index, 1));
  const end = monthEnd(target.getUTCFullYear(), target.getUTCMonth());
  target.setUTCDate(day === monthEnd(year, month) ? end : Math.min(day, end));
  if (target.getUTCFullYear() > 9999) throw new RangeError('Schedule exceeds supported dates.');
  return iso(target);
}

export type Schedule = { anchorDate: string; frequency: Frequency; billingTiming: Timing; endDate: string | null };
export type Period = { periodStart: string; periodEnd: string; scheduledDate: string; nextPeriodStart: string | null; partial: boolean };

export function periodAt(schedule: Schedule, start: string): Period {
  const anchor = asDate(schedule.anchorDate), current = asDate(start);
  const diff = (current.getUTCFullYear() - anchor.getUTCFullYear()) * 12 + current.getUTCMonth() - anchor.getUTCMonth();
  const index = diff / months[schedule.frequency];
  if (!Number.isInteger(index) || index < 0 || boundary(schedule.anchorDate, schedule.frequency, index) !== start ||
      (schedule.endDate !== null && start > schedule.endDate)) throw new RangeError('Invalid billing period boundary.');
  const next = boundary(schedule.anchorDate, schedule.frequency, index + 1);
  const regularEnd = addDays(next, -1);
  const periodEnd = schedule.endDate && schedule.endDate < regularEnd ? schedule.endDate : regularEnd;
  return {
    periodStart: start, periodEnd,
    scheduledDate: schedule.billingTiming === 'ADVANCE' ? start : periodEnd,
    nextPeriodStart: schedule.endDate && next > schedule.endDate ? null : next,
    partial: periodEnd !== regularEnd,
  };
}
