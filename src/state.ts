import { oldestOpenDate, today } from './core/dates';
import { BANK } from './core/games';
import type { GroupRef } from './core/groups';
import { weekOf, type Weekly } from './core/weeks';
import type { Game, GameLookup, PastSeason, Period, Player, Score, Season } from './core/types';
import { applyVisibility } from './core/visibility';

/** Everything the page knows. Filled from Firebase (or example data) and read by the screens. */
export const S = {
  /** Signed-in player's id ('a' in example mode). */
  uid: '',
  /** Connected to Firebase and loaded. */
  live: false,
  /** The group being shown. */
  gid: '',
  groupName: '',
  /** The group's invite code (part of its invite link). */
  code: '',
  /** Every group the signed-in player is in. */
  groups: [] as GroupRef[],
  /**
   * Moving the original hub (before groups) into the group 'main'. Only for the original admin:
   * 'move' = not done yet, 'copy' = done (can copy anything missing again), '' = nothing to do.
   */
  oldHub: '' as '' | 'move' | 'copy',
  /** The signed-in player is the site's original admin (config/main owner): they can add anyone who has signed in to groups they run. */
  siteOwner: false,
  /** Everyone who has signed in (site owner only, loaded when the Group screen opens). null = not loaded. */
  everyone: null as Record<string, Player> | null,
  /** Google emails the admin added to this group who haven't signed in yet (admin only). */
  invites: [] as string[],
  /** The signed-in player is this group's admin. */
  isOwner: false,
  ownerId: '',
  /** The group's games (bank games merged with their stored doc), with `ranked` applied. */
  ours: {} as Record<string, Game>,
  /** Games the group added that aren't in the bank. */
  custom: {} as Record<string, Game>,
  /**
   * Every score in the group that has been loaded: the live recent ones (from `liveFrom`), plus older
   * ones once a screen that needs them has loaded them (`oldState` 'done'). See src/data/history.ts.
   */
  allScores: [] as Score[],
  /** The signed-in player's personal history: every score they ever posted, in any group (same loading as allScores). */
  mine: [] as Score[],
  /** First date loaded live on every visit; older scores load only when needed. '' = everything is loaded (example data). */
  liveFrom: '',
  /** Scores before `liveFrom`, once loaded. */
  old: [] as Score[],
  oldMine: [] as Score[],
  oldState: 'none' as 'none' | 'done',
  /** The scores the signed-in player may see (see applyVisibility). */
  scores: [] as Score[],
  hiddenToday: {} as Record<string, number>,
  /** The group's members. */
  players: {} as Record<string, Player>,
  rankedIds: [] as string[],
  /** Current Ranked season, from config/main.season. */
  season: { n: 1, start: '' } as Season,
  /** Finished seasons, oldest first, from config/main.past. */
  past: [] as PastSeason[],
  /** Weekly Ranked rotation, from config/main.weekly; null when it isn't set up. */
  weekly: null as Weekly | null,
  /** Names for example players. Real names come from players/{uid}.name. */
  sampleNames: {} as Record<string, string>,

  /* Screen state */
  period: 'today' as Period,
  /** The Ranked tab's own period. In weekly mode 'week' means this Monday–Friday. */
  rperiod: 'today' as Period,
  /** The period on a game's stats page (#stats-<id>). */
  speriod: 'week' as Period,
  /** Game shown on its stats page (#stats-<id>), or ''. */
  statG: '',
  /** Games screen tab. */
  view: 'ranked' as 'ranked' | 'favs' | 'bank',
  /** Games screen category chip. */
  gcat: 'all',
  /** The score being edited, if any. */
  editing: null as Score | null,
  /** Game shown on its own leaderboard (#game-<id>). */
  detailG: '',
  /** Where a game's board was opened from, for its Back button: 'boards', 'ranked', 'games', 'stats', 'friends' or 'player-<uid>'. */
  backTo: 'boards',
  /** Player shown on the Friends screen (#player-<uid>). */
  profU: '',
};

export const G: GameLookup = (id) => S.ours[id] || S.custom[id] || BANK[id];

/** Every game we know: the bank plus the group's own. */
export const allIds = () => [...new Set([...Object.keys(BANK), ...Object.keys(S.custom)])];

export const nameOf = (id: string) =>
  S.players[id]?.name || S.sampleNames[id] || (id === S.uid ? 'You' : S.players[id] ? 'Someone' : 'Former member');

export const isRanked = (id: string) => !!S.ours[id]?.ranked;

/** This week's rotation week, when weekly Ranked has started. */
export const thisWeek = () => weekOf(S.weekly, today());

/** Weekly Ranked is running and today is Saturday or Sunday: no ranked points today. */
export const rankedWeekend = () => {
  const wk = thisWeek();
  return !!wk && today() > wk.end;
};

/**
 * Whether a game earned ranked points on a given day: that week's games (Monday to Friday only),
 * the current season's, or a past season's.
 */
export function rankedOn(date: string): (id: string) => boolean {
  const wk = weekOf(S.weekly, date);
  if (wk) return date > wk.end ? () => false : (id) => wk.games.includes(id);
  if (!S.season.start || date >= S.season.start) return (id) => S.rankedIds.includes(id);
  const p = S.past.find((x) => (!x.start || date >= x.start) && date <= x.end);
  return p ? (id) => p.ranked.includes(id) : () => false;
}

/** The admin's name, for "X picks them". */
export const ownerName = () => (S.ownerId ? nameOf(S.ownerId) : 'The admin');

/** You can change your own scores from today or yesterday; the admin can fix any score. */
export const canChange = (s: Score) => S.isOwner || (s.uid === S.uid && s.date >= oldestOpenDate());

/** The games ranked right now: this week's rotation games once weekly Ranked has started, else the season's. */
export const currentRanked = () => thisWeek()?.games || S.rankedIds;

/* Scores: the live recent ones plus the older ones (see src/data/history.ts). */
let liveScores: Score[] = [];
let liveMine: Score[] = [];

/** The live listener's scores (dates from `liveFrom`). */
export function setLiveScores(list: Score[]) {
  liveScores = list;
  S.allScores = S.old.length ? [...S.old, ...list] : list;
}

/** The live listener's part of your own history. */
export function setLiveMine(list: Score[]) {
  liveMine = list;
  S.mine = S.oldMine.length ? [...S.oldMine, ...list] : list;
}

/** Scores before `liveFrom`, once loaded. */
export function setOld(scores: Score[], mine: Score[]) {
  S.old = scores;
  S.oldMine = mine;
  S.allScores = [...scores, ...liveScores];
  S.mine = [...mine, ...liveMine];
}

export function applyRanked() {
  const ids = currentRanked();
  for (const id of Object.keys(S.ours)) S.ours[id] = { ...S.ours[id], ranked: ids.includes(id) };
}

export function applyVis() {
  const v = applyVisibility(S.allScores, S.uid, today());
  S.scores = v.scores;
  S.hiddenToday = v.hiddenToday;
}

/* Favorites ("likes"), stored as players/{uid}.favs */
export const favsOf = (uid: string) => S.players[uid]?.favs || [];
export const likeCount = (id: string) => Object.values(S.players).filter((p) => p.favs?.includes(id)).length;
export const iLike = (id: string) => favsOf(S.uid).includes(id);

/** The group's members (you first, if you're one). */
export const friendIds = () => [...new Set([...(S.uid && S.players[S.uid] ? [S.uid] : []), ...Object.keys(S.players)])];

/** Firestore path of a score in a group (the current one unless given). */
export const scorePath = (s: Pick<Score, 'uid' | 'date' | 'game'>, gid = S.gid) => `groups/${gid}/scores/${scoreId(s)}`;
/** Firestore path of a score in the player's personal history. */
export const minePath = (s: Pick<Score, 'uid' | 'date' | 'game'>) => `scores/${s.uid}/e/${s.date}_${s.game}`;
export const scoreId = (s: Pick<Score, 'uid' | 'date' | 'game'>) => `${s.uid}_${s.date}_${s.game}`;
