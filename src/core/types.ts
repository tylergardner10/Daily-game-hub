/** How a game is scored. points/correct: higher wins. guesses/time/mistakes: lower wins. */
export type GameType = 'points' | 'correct' | 'guesses' | 'time' | 'mistakes';

export interface Game {
  name: string;
  url?: string;
  type: GameType;
  /** Total possible, max guesses, or top score. A miss in a guesses game is stored as max + 1. */
  max?: number;
  cat?: string;
  blurb?: string;
  /** Set from config/main.ranked, not stored on the game. */
  ranked?: boolean;
  from?: string;
  addedBy?: string;
  at?: number;
}

/** One posted result. Stored at scores/{uid}/e/{date}_{game}. */
export interface Score {
  /** `${uid}_${date}_${game}`, used in the page only. */
  id: string;
  uid: string;
  game: string;
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  /** Seconds for time games. */
  value: number;
  raw?: string;
  at?: number;
}

export interface Player {
  name?: string;
  favs?: string[];
  at?: number;
}

export type Period = 'today' | 'week' | 'month' | 'all';

export type GameLookup = (id: string) => Game | undefined;
