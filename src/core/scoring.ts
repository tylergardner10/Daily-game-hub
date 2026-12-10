import { better, failed } from './format';
import type { Game, GameLookup, PastSeason, Score, Season } from './types';

/** Where a score finished among everyone who played that game that day. */
export interface Place {
  /** 1-based. Ties share the higher place. */
  place: number;
  /** How many played that game that day. */
  field: number;
  /** A miss in a guesses game. */
  missed: boolean;
  /** 1st place, not a miss, with at least two players that day. */
  win: boolean;
}

/** Group scores by game and day and work out each one's place. Keyed by score id. */
export function placesFor(list: Score[], G: GameLookup): Record<string, Place> {
  const out: Record<string, Place> = {};
  const byGameDay: Record<string, Score[]> = {};
  for (const s of list) (byGameDay[s.game + '|' + s.date] ??= []).push(s);
  for (const arr of Object.values(byGameDay)) {
    const g = G(arr[0].game);
    arr.sort((a, b) => better(g, a.value, b.value));
    arr.forEach((s, i) => {
      let place = i;
      while (place > 0 && arr[place - 1].value === s.value) place--;
      const missed = failed(g, s.value);
      out[s.id] = { place: place + 1, field: arr.length, missed, win: place === 0 && arr.length > 1 && !missed };
    });
  }
  return out;
}

export interface PlayerStat {
  /** Scores posted. */
  n: number;
  wins: number;
  sum: number;
  avg: number;
  best: number;
  fails: number;
  /** Most recent score and its date. */
  last: number;
  lastD: string;
}

export interface GameStats {
  g: Game | undefined;
  list: Score[];
  pl: Record<string, PlayerStat>;
  /** The best score ever (earliest wins a tie). */
  hi: Score | null;
}

/** Per-player stats for one game, over the scores that pass `keep`. */
export function gameStats(id: string, scores: Score[], G: GameLookup, keep?: (s: Score) => boolean): GameStats {
  const g = G(id);
  const list = scores.filter((s) => s.game === id && (!keep || keep(s)));
  const places = placesFor(list, G);
  const pl: Record<string, PlayerStat> = {};
  let hi: Score | null = null;
  for (const s of list) {
    const p = (pl[s.uid] ??= { n: 0, wins: 0, sum: 0, avg: 0, best: s.value, fails: 0, last: s.value, lastD: '' });
    p.n++;
    if (places[s.id]?.win) p.wins++;
    p.sum += s.value;
    if (failed(g, s.value)) p.fails++;
    if (s.date >= p.lastD) {
      p.lastD = s.date;
      p.last = s.value;
    }
    if (better(g, s.value, p.best) < 0) p.best = s.value;
    if (!hi || better(g, s.value, hi.value) < 0 || (s.value === hi.value && s.date < hi.date)) hi = s;
  }
  for (const p of Object.values(pl)) p.avg = p.sum / p.n;
  return { g, list, pl, hi };
}

/** The player whose value is best by `cmp` (negative = a is better). Players where `f` returns null are skipped. */
export function leader(
  pl: Record<string, PlayerStat>,
  f: (p: PlayerStat) => number | null,
  cmp: (a: number, b: number) => number,
): { id: string; v: number } | null {
  let b: { id: string; v: number } | null = null;
  for (const [id, p] of Object.entries(pl)) {
    const v = f(p);
    if (v == null) continue;
    if (!b || cmp(v, b.v) < 0) b = { id, v };
  }
  return b;
}

export interface RankRow extends PlayerStat {
  id: string;
  /** The value ranked on: today's score, or the average for longer periods. */
  v: number;
  rank: number;
}

/** Give rows a 1-based rank. Rows must already be sorted; equal values share a rank. */
export function assignRanks<T extends { rank: number }>(rows: T[], value: (r: T) => number): T[] {
  let prev: number | null = null, rank = 0;
  rows.forEach((r, i) => {
    const v = value(r);
    if (v !== prev) {
      rank = i + 1;
      prev = v;
    }
    r.rank = rank;
  });
  return rows;
}

/**
 * One game's leaderboard. On a single day, players are ranked by that day's score;
 * over a longer period by their average, with ties going to more daily wins.
 */
export function rankRows(id: string, scores: Score[], G: GameLookup, keep: (s: Score) => boolean, byDay: boolean) {
  const g = G(id);
  const { pl } = gameStats(id, scores, G, keep);
  const rows: RankRow[] = Object.entries(pl).map(([uid, p]) => ({ id: uid, ...p, v: byDay ? p.last : p.avg, rank: 0 }));
  rows.sort((a, b) => better(g, a.v, b.v) || b.wins - a.wins);
  assignRanks(rows, (r) => r.v);
  return { g, rows };
}

/* Ranked points race */

/** Points for 1st, 2nd and 3rd in a ranked game on one day. */
export const RANKED_POINTS = [3, 2, 1];

export interface Award {
  s: Score;
  place: number;
  pts: number;
}

/**
 * Points earned in ranked games. A game-day only counts with two or more players.
 * Ties share the higher place; a miss earns nothing.
 */
export function rankedAwards(
  scores: Score[],
  isRanked: (game: string) => boolean,
  G: GameLookup,
  keep?: (s: Score) => boolean,
): Award[] {
  const by: Record<string, Score[]> = {};
  const out: Award[] = [];
  for (const s of scores) {
    if (!isRanked(s.game) || (keep && !keep(s))) continue;
    (by[s.game + '|' + s.date] ??= []).push(s);
  }
  for (const arr of Object.values(by)) {
    if (arr.length < 2) continue;
    const g = G(arr[0].game);
    arr.sort((a, b) => better(g, a.value, b.value));
    arr.forEach((s, i) => {
      let place = i;
      while (place > 0 && arr[place - 1].value === s.value) place--;
      const pts = failed(g, s.value) ? 0 : RANKED_POINTS[place] || 0;
      if (pts) out.push({ s, place: place + 1, pts });
    });
  }
  return out;
}

export interface RaceRow {
  id: string;
  pts: number;
  /** First places. */
  gold: number;
  /** Ranked scores posted. */
  plays: number;
  rank: number;
}

/** The points table: everyone who posted a ranked score in the period, most points first. */
export function rankedStandings(
  scores: Score[],
  isRanked: (game: string) => boolean,
  G: GameLookup,
  keep: (s: Score) => boolean,
): RaceRow[] {
  const tot: Record<string, RaceRow> = {};
  const row = (id: string) => (tot[id] ??= { id, pts: 0, gold: 0, plays: 0, rank: 0 });
  for (const s of scores) if (isRanked(s.game) && keep(s)) row(s.uid).plays++;
  for (const a of rankedAwards(scores, isRanked, G, keep)) {
    const t = row(a.s.uid);
    t.pts += a.pts;
    if (a.place === 1) t.gold++;
  }
  const rows = Object.values(tot).sort((a, b) => b.pts - a.pts || b.gold - a.gold);
  return assignRanks(rows, (r) => r.pts);
}

/* Seasons */

/** True when a date falls in the current season. Season 1 (start '') counts everything. */
export const inSeason = (date: string, season: Season) => !season.start || date >= season.start;

/** Final standings of a finished season, with that season's own ranked games and dates. */
export function pastStandings(p: PastSeason, scores: Score[], G: GameLookup): RaceRow[] {
  return rankedStandings(
    scores,
    (g) => p.ranked.includes(g),
    G,
    (s) => (!p.start || s.date >= p.start) && s.date <= p.end,
  );
}

/** What config/main holds after the admin starts a new season today with `ranked` games. */
export interface SeasonChange {
  season: Season;
  past: PastSeason[];
  ranked: string[];
}

/** Close the current season (keeping its games, dates and champion) and open the next one today. */
export function nextSeason(
  cur: Season,
  past: PastSeason[],
  curRanked: string[],
  ranked: string[],
  scores: Score[],
  G: GameLookup,
  todayStr: string,
  yesterdayStr: string,
): SeasonChange {
  const closing: PastSeason = { n: cur.n, start: cur.start, end: yesterdayStr, ranked: [...curRanked], champ: '' };
  const top = pastStandings(closing, scores, G)[0];
  closing.champ = top && top.pts > 0 ? top.id : '';
  return { season: { n: cur.n + 1, start: todayStr }, past: [...past, closing].slice(-50), ranked: [...ranked] };
}
