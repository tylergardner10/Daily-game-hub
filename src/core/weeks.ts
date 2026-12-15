import { dstr, parseD } from './dates';
import { rankedStandings, type RaceRow } from './scoring';
import type { GameLookup, Score } from './types';

/**
 * Weekly Ranked: points are earned each weekday, add up Monday to Friday, and the week ends Friday night.
 * Saturday and Sunday earn no ranked points; the finished week's winner is shown until the next one ends.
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
  /** Monday. */
  start: string;
  /** Friday, the last day that earns ranked points. */
  end: string;
  games: string[];
}

/** Ranked weeks run Monday to Friday. */
export const WEEK_DAYS = 5;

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

/**
 * The week a date falls in (Monday to Sunday, so Saturday and Sunday belong to the week just finished),
 * or null before weekly Ranked starts (or if no week has games). Its `end` is the Friday.
 */
export function weekOf(w: Weekly | null, date: string): Week | null {
  if (!w) return null;
  const slots = usedSlots(w);
  const first = mondayOf(w.start);
  if (!slots.length || date < first) return null;
  const index = Math.floor(daysBetween(first, date) / 7);
  const start = addDays(first, index * 7);
  const slot = slots[index % slots.length];
  return { index, slot, start, end: addDays(start, WEEK_DAYS - 1), games: w.rot[slot] };
}

/** True on a ranked day of the week: Monday to Friday. */
export const isWeekday = (wk: Week, date: string) => date >= wk.start && date <= wk.end;

/** Finished weeks (their Friday is before `date`), most recent first. On a weekend that includes the week just ended. */
export function pastWeeks(w: Weekly | null, date: string, max = 12): Week[] {
  const cur = weekOf(w, date);
  const out: Week[] = [];
  if (!cur) return out;
  for (let i = date > cur.end ? cur.index : cur.index - 1; i >= 0 && out.length < max; i--) out.push(weekOf(w, addDays(mondayOf(w!.start), i * 7))!);
  return out;
}

/** The most recently finished week: shown as "Last week's winner" from Saturday until the next Friday. */
export const lastWeek = (w: Weekly | null, date: string): Week | null => pastWeeks(w, date, 1)[0] || null;

/** Points table for one week (Monday to Friday), with that week's own games. */
export const weekStandings = (wk: Week, scores: Score[], G: GameLookup): RaceRow[] =>
  rankedStandings(scores, (g) => wk.games.includes(g), G, (s) => s.date >= wk.start && s.date <= wk.end);
