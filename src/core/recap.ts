import { placesFor, rankedAwards } from './scoring';
import type { GameLookup, Score } from './types';

/** One finisher in a game on the recap day. */
export interface RecapEntry {
  s: Score;
  place: number;
  missed: boolean;
  /** Ranked points earned (0 if none or the game isn't ranked). */
  pts: number;
}

/** One game's results on the recap day. */
export interface RecapGame {
  id: string;
  ranked: boolean;
  /** Everyone who played, best first. */
  order: RecapEntry[];
  /** Everyone in 1st place (ties share it). Empty if only one person played or the leader missed. */
  winners: RecapEntry[];
}

export interface Recap {
  date: string;
  games: RecapGame[];
  /** Most ranked points earned that day, and by whom (ties share it). */
  topPts: number;
  topIds: string[];
}

/**
 * Results for every game played on `date`: the finishing order, the winners and ranked points.
 * Ranked games come first, then the games most people played.
 */
export function dayRecap(scores: Score[], G: GameLookup, isRanked: (id: string) => boolean, date: string): Recap {
  const day = scores.filter((s) => s.date === date && G(s.game));
  const places = placesFor(day, G);
  const pts: Record<string, number> = {};
  for (const a of rankedAwards(day, isRanked, G)) pts[a.s.id] = a.pts;

  const by: Record<string, RecapEntry[]> = {};
  for (const s of day) {
    const p = places[s.id];
    (by[s.game] ??= []).push({ s, place: p.place, missed: p.missed, pts: pts[s.id] || 0 });
  }
  const games: RecapGame[] = Object.entries(by).map(([id, order]) => {
    order.sort((a, b) => a.place - b.place || a.s.uid.localeCompare(b.s.uid));
    const winners = order.length > 1 ? order.filter((e) => e.place === 1 && !e.missed) : [];
    return { id, ranked: isRanked(id), order, winners };
  });
  games.sort((a, b) => +b.ranked - +a.ranked || b.order.length - a.order.length || G(a.id)!.name.localeCompare(G(b.id)!.name));

  const tot: Record<string, number> = {};
  for (const s of day) if (pts[s.id]) tot[s.uid] = (tot[s.uid] || 0) + pts[s.id];
  const topPts = Math.max(0, ...Object.values(tot));
  const topIds = topPts ? Object.keys(tot).filter((u) => tot[u] === topPts).sort() : [];
  return { date, games, topPts, topIds };
}
