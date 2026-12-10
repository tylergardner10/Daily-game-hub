import type { Period } from './types';

/* All dates are the player's local calendar date as YYYY-MM-DD strings. */

export const pad = (n: number) => String(n).padStart(2, '0');

export const dstr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const parseD = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const today = (now: Date = new Date()) => dstr(now);

export const daysAgo = (n: number, now: Date = new Date()) => {
  const d = new Date(now);
  d.setDate(d.getDate() - n);
  return dstr(d);
};

export const nice = (s: string) =>
  parseD(s).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

export const PERIOD_LABEL: Record<Exclude<Period, 'today'>, string> = {
  week: 'last 7 days',
  month: 'last 30 days',
  all: 'all time',
};

export function inPeriod(period: Period, date: string, now: Date = new Date()): boolean {
  if (period === 'today') return date === today(now);
  if (period === 'week') return date >= daysAgo(6, now);
  if (period === 'month') return date >= daysAgo(29, now);
  return true;
}

/** Oldest date a player may still post or change their own score for: yesterday. */
export const oldestOpenDate = (now: Date = new Date()) => daysAgo(1, now);
