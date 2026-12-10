import type { Score } from './types';

export interface Visible {
  /** The scores this player may see. */
  scores: Score[];
  /** For each game: how many of today's scores are hidden from this player. */
  hiddenToday: Record<string, number>;
}

/**
 * Others' scores in a game today stay hidden until you post your own score in that game.
 * (This runs in the page only; the database rules can't enforce it with the current data layout.)
 */
export function applyVisibility(all: Score[], uid: string, todayStr: string): Visible {
  const mine = new Set(all.filter((s) => s.uid === uid && s.date === todayStr).map((s) => s.game));
  const hiddenToday: Record<string, number> = {};
  const scores = all.filter((s) => {
    if (s.uid === uid || s.date !== todayStr || mine.has(s.game)) return true;
    hiddenToday[s.game] = (hiddenToday[s.game] || 0) + 1;
    return false;
  });
  return { scores, hiddenToday };
}
