import type { SeasonChange } from '../core/scoring';
import type { Game, Score } from '../core/types';
import type { Weekly } from '../core/weeks';

/** A score as stored in Firestore (the id is the document path). */
export type ScoreDoc = Omit<Score, 'id'>;

/** Every change the page can make. Firebase in real use; in-memory with example data. */
export interface Backend {
  /** Save a score. `replaces` is the score being edited, removed first if it moved to another game or date. */
  saveScore(doc: ScoreDoc, replaces: Score | null): Promise<void>;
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
  /** Admin only: delete a player's profile and every score they posted. */
  deletePlayer(uid: string): Promise<void>;
  /** Admin only: set the weekly Ranked rotation, or turn it off with null. */
  setWeekly(w: Weekly | null): Promise<void>;
  /** Admin only: close the current Ranked season and start the next one. */
  startSeason(change: SeasonChange): Promise<void>;
}

let current: Backend | null = null;

export const setBackend = (b: Backend) => {
  current = b;
};

export function backend(): Backend {
  if (!current) throw new Error('Still loading. Try again in a moment.');
  return current;
}
