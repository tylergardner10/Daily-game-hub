import { oldestOpenDate, today } from './dates';
import type { Game } from './types';

export interface ScoreInput {
  id: string;
  g: Game | undefined;
  /** YYYY-MM-DD, or empty for today. */
  date: string;
  /** What was typed in the score box. */
  raw: string;
  /** "Didn't solve it" is ticked. */
  missed: boolean;
  /** The admin may fix scores on any date. */
  admin?: boolean;
}

export type ScoreResult = { id: string; date: string; v: number } | { err: string };

/** Check a score from the form and turn it into a stored value. */
export function validateScore(inp: ScoreInput, now: Date = new Date()): ScoreResult {
  const { id, g } = inp;
  if (!g) return { err: 'Pick a game.' };
  const t = today(now);
  const date = inp.date || t;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { err: 'That date doesn’t look right.' };
  if (date > t) return { err: 'That date is in the future.' };
  if (!inp.admin && date < oldestOpenDate(now)) return { err: 'You can only post or change scores for today or yesterday.' };
  if (g.type === 'guesses' && inp.missed) return { id, date, v: (g.max || 6) + 1 };
  const raw = inp.raw.trim();
  if (!raw) return { err: 'Enter a score.' };
  let v: number;
  if (g.type === 'time') {
    const m = raw.match(/^(\d+):(\d{1,2})$/);
    v = m ? +m[1] * 60 + +m[2] : Number(raw);
  } else v = Number(raw.replace(/,/g, ''));
  if (!isFinite(v) || v < 0) return { err: 'That score isn’t a number.' };
  if (v > 10_000_000) return { err: 'That score is too big.' };
  if (g.type === 'guesses' && (v < 1 || (g.max && v > g.max)))
    return { err: 'Guesses should be 1 to ' + (g.max || 'the max') + ', or tick “Didn’t solve it”.' };
  if (g.type !== 'guesses' && g.max && v > g.max) return { err: 'That’s more than the max of ' + g.max.toLocaleString() + '.' };
  return { id, date, v };
}
