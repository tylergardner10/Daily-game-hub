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

  /* ---------- Groups ---------- */
  /** Make a group (you're its admin) and switch to it. */
  createGroup(name: string): Promise<void>;
  /** Join a group with its invite code and switch to it. */
  joinGroup(gid: string, code: string): Promise<void>;
  /** Show another of your groups. */
  switchGroup(gid: string): Promise<void>;
  /** Leave the group being shown. Your history stays. */
  leaveGroup(): Promise<void>;
  /** Admin only. */
  renameGroup(name: string): Promise<void>;
  /** Admin only: a new invite code, so old links stop working. */
  resetInvite(): Promise<void>;
  /** Original admin only: move the original hub into the group 'main' (or copy anything missing again). */
  moveOldHub(name: string): Promise<void>;
}

let current: Backend | null = null;

export const setBackend = (b: Backend) => {
  current = b;
};

export function backend(): Backend {
  if (!current) throw new Error('Still loading. Try again in a moment.');
  return current;
}
