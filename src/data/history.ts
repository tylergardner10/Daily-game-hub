import { daysAgo, today } from '../core/dates';
import type { Score } from '../core/types';
import { S, scoreId, setOld } from '../state';
import { backend } from './backend';

/*
  Loading fewer scores (Firestore's free plan allows 50,000 reads a day, and every score loaded is a read).

  - Every visit keeps only the last LIVE_DAYS days of scores live. That covers Today, Yesterday, 7 days,
    this Ranked week, last week's winner and "Last 14 days".
  - Older scores load once, when a screen that needs them opens (Stats, Friends, profiles, 30 days and
    All time, older Ranked weeks). Players can't change scores that old, so they are kept on this device
    (localStorage) and the next visits only fetch the days since. Everything is fetched again once a week,
    so a rare fix by the admin to an old score reaches every device within a week (and theirs straight away).
*/

/** Days loaded live on every visit, counting today. */
export const LIVE_DAYS = 16;
/** Fetch all older scores again after this many days. */
const REFRESH_DAYS = 7;

export const liveStart = () => daysAgo(LIVE_DAYS - 1);

/** A score on this device: uid, game, date, value, when posted. */
type Row = [string, string, string, number, number];
interface Saved {
  v: 1;
  /** Scores dated before this are saved. */
  until: string;
  /** The day everything was last fetched. */
  full: string;
  scores: Row[];
  mine: Row[];
}

const key = () => `dgh.old.${S.uid}.${S.gid || 'hub'}`;
const pack = (s: Score): Row => [s.uid, s.game, s.date, s.value, s.at || 0];
const unpack = ([uid, game, date, value, at]: Row): Score => ({ id: scoreId({ uid, game, date }), uid, game, date, value, ...(at ? { at } : {}) });

function readSaved(): Saved | null {
  try {
    const c = JSON.parse(localStorage.getItem(key()) || 'null');
    return c && c.v === 1 && typeof c.until === 'string' && typeof c.full === 'string' && Array.isArray(c.scores) && Array.isArray(c.mine) ? c : null;
  } catch {
    return null;
  }
}

function save(c: Saved) {
  try {
    localStorage.setItem(key(), JSON.stringify(c));
  } catch {
    // Full or blocked: fine, the next visit fetches them again.
    try {
      localStorage.removeItem(key());
    } catch {
      /* nothing to do */
    }
  }
}

let pending: Promise<boolean> | null = null;
let failedAt = 0;

/**
 * Make sure the older scores are loaded. Resolves true when they were just added (redraw the screen).
 * Safe to call on every redraw: it loads at most once per visit, and waits a while after a failure.
 */
export function loadOld(): Promise<boolean> {
  if (!S.liveFrom || S.oldState === 'done' || Date.now() - failedAt < 30000) return Promise.resolve(false);
  return (pending ??= fetchOld().finally(() => (pending = null)));
}

async function fetchOld(): Promise<boolean> {
  const before = S.liveFrom;
  let c = readSaved();
  try {
    if (!c || c.full < daysAgo(REFRESH_DAYS) || c.until > before) {
      const got = await backend().loadOld('', before);
      c = { v: 1, until: before, full: today(), scores: got.scores.map(pack), mine: got.mine.map(pack) };
    } else if (c.until < before) {
      const got = await backend().loadOld(c.until, before);
      c = { ...c, until: before, scores: [...c.scores, ...got.scores.map(pack)], mine: [...c.mine, ...got.mine.map(pack)] };
    }
  } catch (err) {
    console.warn('Older scores couldn’t load', err);
    failedAt = Date.now();
    return false;
  }
  save(c);
  setOld(c.scores.map(unpack), c.mine.map(unpack));
  S.oldState = 'done';
  return true;
}

/**
 * After saving or deleting a score older than the live window (the admin fixing an old score),
 * update the loaded and saved older scores, since the live listener doesn't see that date.
 */
export function noteOldChange(saved: Score | null, removed: Score | null) {
  if (!S.liveFrom || S.oldState !== 'done') return;
  const old = (x: Score | null) => !!x && x.date < S.liveFrom;
  if (!old(saved) && !old(removed)) return;
  const drop = new Set([removed, saved].filter(old).map((x) => x!.id));
  let scores = S.old.filter((s) => !drop.has(s.id));
  let mine = S.oldMine.filter((s) => !drop.has(s.id));
  if (old(saved)) {
    scores = [...scores, saved!];
    if (saved!.uid === S.uid) mine = [...mine, saved!];
  }
  setOld(scores, mine);
  const c = readSaved();
  if (c) save({ ...c, scores: scores.map(pack), mine: mine.map(pack) });
}
