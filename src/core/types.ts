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

/** One posted result. Stored in each group at groups/{gid}/scores/{uid}_{date}_{game}, and in the player's history at scores/{uid}/e/{date}_{game}. */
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
  /** Google account photo (https), saved at sign-in. */
  photo?: string;
  /** Chosen icon: 'photo', 'initial', or one emoji. Missing until the player sets up their profile. */
  icon?: string;
  /** In a group: the day they joined (YYYY-MM-DD), or '' for a founding member. */
  since?: string;
}

/** The current Ranked season. `start` is '' for Season 1, which counts from the very first score. */
export interface Season {
  n: number;
  start: string;
}

/** A finished Ranked season, kept so its results stay viewable. */
export interface PastSeason {
  n: number;
  start: string;
  /** Last day of the season, YYYY-MM-DD. */
  end: string;
  /** The games that were ranked that season. */
  ranked: string[];
  /** Season Champion's uid, or '' if nobody scored. */
  champ: string;
}

export type Period = 'today' | 'week' | 'month' | 'all';

export type GameLookup = (id: string) => Game | undefined;
