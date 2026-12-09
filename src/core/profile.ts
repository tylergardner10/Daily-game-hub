import { dstr, today } from './dates';
import { gameStats, type PlayerStat } from './scoring';
import type { GameLookup, Score } from './types';

export interface GameLine extends PlayerStat {
  /** Most recent score in this game. */
  lastS: Score;
  /** This player holds the group's best ever score in this game. */
  rec: boolean;
}

export interface Profile {
  list: Score[];
  per: Record<string, GameLine>;
  /** Days with at least one score. */
  days: number;
  wins: number;
  streak: number;
  /** [gameId, line] for the game played most. */
  most: [string, GameLine] | undefined;
  /** First date with a score. */
  first: string;
  /** Games this player posted today that the viewer can't see yet. */
  hidden: string[];
}

/** Days in a row, ending today (or yesterday if nothing yet today), with at least one score. */
export function streakOf(dates: Iterable<string>, now: Date = new Date()): number {
  const played = new Set(dates);
  const d = new Date(now);
  if (!played.has(today(now))) d.setDate(d.getDate() - 1);
  let streak = 0;
  while (played.has(dstr(d))) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

/**
 * A player's profile, built only from the scores the viewer may see (`visible`).
 * The streak uses every score (`all`), since it reveals no results.
 */
export function profile(id: string, visible: Score[], all: Score[], viewer: string, G: GameLookup, now: Date = new Date()): Profile {
  const mine = visible.filter((s) => s.uid === id);
  const per: Record<string, GameLine> = {};
  let wins = 0;
  for (const gid of new Set(mine.map((s) => s.game))) {
    if (!G(gid)) continue;
    const { pl, hi } = gameStats(gid, visible, G);
    const p = pl[id];
    if (!p) continue;
    const list = mine.filter((s) => s.game === gid).sort((a, b) => b.date.localeCompare(a.date));
    per[gid] = { ...p, lastS: list[0], rec: !!hi && hi.uid === id && hi.value === p.best };
    wins += p.wins;
  }
  const t = today(now);
  const most = Object.entries(per).sort(
    (a, b) => b[1].n - a[1].n || (G(a[0])?.name || '').localeCompare(G(b[0])?.name || ''),
  )[0];
  const hidden = [
    ...new Set(
      all
        .filter((s) => s.uid === id && s.uid !== viewer && s.date === t && !visible.some((x) => x.id === s.id))
        .map((s) => s.game),
    ),
  ].filter((g) => G(g));
  return {
    list: mine,
    per,
    days: new Set(mine.map((s) => s.date)).size,
    wins,
    streak: streakOf(all.filter((s) => s.uid === id).map((s) => s.date), now),
    most,
    first: mine.map((s) => s.date).sort()[0] || '',
    hidden,
  };
}
