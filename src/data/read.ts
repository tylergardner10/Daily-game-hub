import type { PastSeason, Season } from '../core/types';
import type { Weekly } from '../core/weeks';

/* Reading Ranked settings stored in Firestore (a group's doc, or the original hub's config/main). */

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const strList = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

export function readSeason(v: unknown): Season {
  const o = v as Partial<Season> | undefined;
  return o && typeof o.n === 'number' && o.n >= 1 ? { n: o.n, start: isDate(o.start) ? o.start : '' } : { n: 1, start: '' };
}

export function readPast(v: unknown): PastSeason | null {
  const o = v as Partial<PastSeason> | undefined;
  if (!o || typeof o.n !== 'number' || !isDate(o.end)) return null;
  return { n: o.n, start: isDate(o.start) ? o.start : '', end: o.end, ranked: strList(o.ranked), champ: typeof o.champ === 'string' ? o.champ : '' };
}

export function readWeekly(v: unknown): Weekly | null {
  const o = v as { start?: unknown; rot?: unknown } | undefined;
  if (!o || !isDate(o.start) || !Array.isArray(o.rot)) return null;
  return { start: o.start, rot: o.rot.map((x) => strList((x as { g?: unknown })?.g)) };
}
