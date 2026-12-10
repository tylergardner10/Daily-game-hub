import { dstr, parseD } from './dates';
import { rankedStandings, type RaceRow } from './scoring';
import type { GameLookup, Score } from './types';

/**
 * Weekly Ranked: points are earned each day, add up Monday to Sunday, and reset every Monday.
 * The ranked games rotate each week through `rot` (empty weeks are skipped), starting on `start`.
 */
export interface Weekly {
  /** First Monday, YYYY-MM-DD. */
  start: string;
  /** The rotation: each entry is one week's ranked games. */
  rot: string[][];
}

/** One week of the rotation. */
export interface Week {
  /** 0 for the first week since `start`, 1 for the next… */
  index: number;
  /** Which rotation entry (0-based) applies this week. */
  slot: number;
  start: string;
  end: string;
  games: string[];
}

export const addDays = (date: string, n: number) => {
  const d = parseD(date);
  d.setDate(d.getDate() + n);
  return dstr(d);
};

/** Whole days from a to b (b later is positive). Uses calendar dates, so clock changes don't matter. */
const daysBetween = (a: string, b: string) => Math.round((Date.UTC(...ymd(b)) - Date.UTC(...ymd(a))) / 86400000);
const ymd = (s: string): [number, number, number] => {
  const [y, m, d] = s.split('-').map(Number);
  return [y, m - 1, d];
};

/** The Monday on or before a date. */
export const mondayOf = (date: string) => addDays(date, -((parseD(date).getDay() + 6) % 7));

/** The Monday after a date (or the date itself if it is a Monday). */
export const nextMonday = (date: string) => (parseD(date).getDay() === 1 ? date : addDays(mondayOf(date), 7));

/** Rotation entries that have games, as their slot numbers. */
const usedSlots = (w: Weekly) => w.rot.map((g, i) => (g.length ? i : -1)).filter((i) => i >= 0);

/** The week a date falls in, or null before weekly Ranked starts (or if no week has games). */
export function weekOf(w: Weekly | null, date: string): Week | null {
  if (!w) return null;
  const slots = usedSlots(w);
  const first = mondayOf(w.start);
  if (!slots.length || date < first) return null;
  const index = Math.floor(daysBetween(first, date) / 7);
  const start = addDays(first, index * 7);
  const slot = slots[index % slots.length];
  return { index, slot, start, end: addDays(start, 6), games: w.rot[slot] };
}

/** Finished weeks before the one containing `date`, most recent first. */
export function pastWeeks(w: Weekly | null, date: string, max = 12): Week[] {
  const cur = weekOf(w, date);
  const out: Week[] = [];
  if (!cur) return out;
  for (let i = cur.index - 1; i >= 0 && out.length < max; i--) out.push(weekOf(w, addDays(mondayOf(w!.start), i * 7))!);
  return out;
}

/** Points table for one week, with that week's own games. */
export const weekStandings = (wk: Week, scores: Score[], G: GameLookup): RaceRow[] =>
  rankedStandings(scores, (g) => wk.games.includes(g), G, (s) => s.date >= wk.start && s.date <= wk.end);
