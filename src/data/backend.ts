import type { SeasonChange } from '../core/scoring';
import type { Game, Score } from '../core/types';
import type { Weekly } from '../core/weeks';

/** A score as stored in Firestore (the id is the document path). */
export type ScoreDoc = Omit<Score, 'id'>;

/** Every change the page can make. Firebase in real use; in-memory with example data. */
export interface Backend {
  /**
   * Save a score. `replaces` is the score being edited, removed first if it moved to another game or date.
   * Your own score goes into your history and every group you're in; the admin fixing someone else's only changes this group's copy.
   */
  saveScore(doc: ScoreDoc, replaces: Score | null): Promise<void>;
  /** Your own score: removed everywhere. Someone else's (admin): removed from this group only. */
  deleteScore(s: Score): Promise<void>;
  setFavs(favs: string[]): Promise<void>;
  /** Put a bank game on the group's list. */
  adoptGame(id: string): Promise<void>;
  /** Admin only: take a bank game off the group's list (its leaderboard). Scores are kept. */
  removeGame(id: string): Promise<void>;
  /** Add a game that isn't in the bank. */
  addGame(id: string, g: Game): Promise<void>;
  /** Admin only: which games are ranked. */
  setRanked(ids: string[]): Promise<void>;
  /** Your own name and icon ('photo', 'initial' or an emoji). */
  setProfile(p: { name: string; icon: string }): Promise<void>;
  /** Admin only: take someone out of this group, with their scores in this group. Their own history stays. */
  removeMember(uid: string): Promise<void>;
  /** Admin only: set the weekly Ranked rotation, or turn it off with null. */
  setWeekly(w: Weekly | null): Promise<void>;
  /** Admin only: close the current Ranked season and start the next one. */
  startSeason(change: SeasonChange): Promise<void>;
  /**
   * One-time read of older scores: the group's and your own history, dated from `since` ('' = the start)
   * up to but not including `before`. See src/data/history.ts.
   */
  loadOld(since: string, before: string): Promise<{ scores: Score[]; mine: Score[] }>;

  /* ---------- Groups ---------- */
  /** Make a group (you're its admin) with a code nobody else uses, and switch to it. */
  createGroup(name: string, code: string): Promise<void>;
  /** Join the group with this code and switch to it. */
  joinGroup(code: string): Promise<void>;
  /** Show another of your groups. */
  switchGroup(gid: string): Promise<void>;
  /** Leave the group being shown. Your history stays. */
  leaveGroup(): Promise<void>;
  /** Admin only. */
  renameGroup(name: string): Promise<void>;
  /** Site owner only: load everyone who has signed in into S.everyone, to pick from. */
  loadEveryone(): Promise<void>;
  /** Admin only: put someone who has signed in straight into this group (no code needed). */
  addMember(uid: string): Promise<void>;
  /** Admin only: add someone by Google email; they're put in the group when they next sign in. */
  addByEmail(email: string): Promise<void>;
  /** Admin only: take back an email added with addByEmail. */
  cancelInvite(email: string): Promise<void>;
  /** Admin only: change the group's code. The old code stops working. */
  setCode(code: string): Promise<void>;
  /** Original admin only: turn groups on by moving the shared hub into the group 'main' (or copy anything missing again). */
  moveOldHub(name: string, code: string): Promise<void>;
}

let current: Backend | null = null;

export const setBackend = (b: Backend) => {
  current = b;
};

export function backend(): Backend {
  if (!current) throw new Error('Still loading. Try again in a moment.');
  return current;
}
