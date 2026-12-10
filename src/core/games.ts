import type { Game, GameType } from './types';

/** Scoring types where a lower number is better. */
export const LOWER: Record<GameType, boolean> = {
  points: false,
  correct: false,
  guesses: true,
  time: true,
  mistakes: true,
};

export const KIND: Record<GameType, string> = {
  points: 'Points, higher wins',
  correct: 'Correct answers, higher wins',
  guesses: 'Guesses, fewer wins',
  time: 'Time, faster wins',
  mistakes: 'Mistakes, fewer wins',
};

export const TYPE_SHORT: Record<GameType, string> = {
  points: 'Points',
  correct: 'Correct',
  guesses: 'Guesses',
  time: 'Time',
  mistakes: 'Mistakes',
};

export const GAME_TYPES = Object.keys(KIND) as GameType[];

/** Games put on the group's list when the hub is first claimed. */
export const STARTERS = ['dailytens', 'krillion', 'costcodle', 'perceptle', 'weddle', 'whentaken', 'maptap', 'timeguessr', 'globle'];

/** Ranked games picked when the hub is first claimed. */
export const DEFAULT_RANKED = ['dailytens', 'perceptle', 'maptap', 'timeguessr', 'globle'];

type Row = [id: string, name: string, url: string, type: GameType, max: number, cat: string, blurb: string];

/* The game bank: id, name, link, scoring, max (0 = none), category, one line. */
const ROWS: Row[] = [
  ['dailytens', 'Daily Tens', 'https://dailytens.com', 'correct', 10, 'Trivia', 'Name the top 10 in today’s category'],
  ['krillion', 'Krillion', 'https://krillion.io', 'points', 0, 'Trivia', 'Seven questions, rarer answers score more'],
  ['costcodle', 'Costcodle', 'https://costcodle.com', 'guesses', 6, 'Trivia', 'Guess the price of a Costco item'],
  ['perceptle', 'Perceptle', 'https://perceptle.com', 'points', 100, 'Skill', 'Five perception tests, scored out of 100'],
  ['weddle', 'Weddle', 'https://weddlegame.com', 'guesses', 8, 'Sports', 'Guess the NFL player'],
  ['whentaken', 'WhenTaken', 'https://whentaken.com', 'points', 0, 'Geography', 'Guess where and when each photo was taken'],
  ['maptap', 'MapTap', 'https://www.maptap.gg', 'points', 1000, 'Geography', 'Tap five places on the map; score out of 1,000'],
  ['wordle', 'Wordle', 'https://www.nytimes.com/games/wordle', 'guesses', 6, 'Words', 'Guess the five-letter word'],
  ['connections', 'Connections', 'https://www.nytimes.com/games/connections', 'mistakes', 4, 'Words', 'Sort 16 words into four groups'],
  ['strands', 'Strands', 'https://www.nytimes.com/games/strands', 'mistakes', 0, 'Words', 'Find the themed words; score is hints used'],
  ['spellingbee', 'Spelling Bee', 'https://www.nytimes.com/puzzles/spelling-bee', 'points', 0, 'Words', 'Make words from seven letters'],
  ['mini', 'The Mini', 'https://www.nytimes.com/crosswords/game/mini', 'time', 0, 'Words', 'Five-by-five crossword'],
  ['nytsudoku', 'NYT Sudoku', 'https://www.nytimes.com/puzzles/sudoku', 'time', 0, 'Logic', 'Daily sudoku in three levels'],
  ['quordle', 'Quordle', 'https://www.merriam-webster.com/games/quordle', 'guesses', 9, 'Words', 'Four Wordles at once'],
  ['octordle', 'Octordle', 'https://www.britannica.com/games/octordle', 'guesses', 13, 'Words', 'Eight Wordles at once'],
  ['waffle', 'Waffle', 'https://wafflegame.net', 'points', 5, 'Words', 'Swap letters to fix the grid; score is stars'],
  ['squaredle', 'Squaredle', 'https://squaredle.app', 'points', 0, 'Words', 'Find words in a letter grid'],
  ['contexto', 'Contexto', 'https://contexto.me', 'guesses', 0, 'Words', 'Find the secret word by meaning'],
  ['semantle', 'Semantle', 'https://semantle.com', 'guesses', 0, 'Words', 'Guess the word by similarity'],
  ['phrazle', 'Phrazle', 'https://solitaired.com/phrazle', 'guesses', 6, 'Words', 'Guess the hidden phrase'],
  ['bracketcity', 'Bracket City', 'https://www.theatlantic.com/games/bracket-city/', 'points', 100, 'Words', 'Solve clues nested inside clues'],
  ['pinpoint', 'Pinpoint', 'https://www.linkedin.com/games/pinpoint', 'guesses', 5, 'Words', 'Guess the category from clues'],
  ['crossclimb', 'Crossclimb', 'https://www.linkedin.com/games/crossclimb', 'time', 0, 'Words', 'Trivia word ladder'],
  ['queens', 'Queens', 'https://www.linkedin.com/games/queens', 'time', 0, 'Logic', 'One queen per row, column and color'],
  ['tango', 'Tango', 'https://www.linkedin.com/games/tango', 'time', 0, 'Logic', 'Balance suns and moons'],
  ['zip', 'Zip', 'https://www.linkedin.com/games/zip', 'time', 0, 'Logic', 'Draw one path through every cell'],
  ['murdle', 'Murdle', 'https://murdle.com', 'time', 0, 'Logic', 'Solve a daily mini mystery'],
  ['nerdle', 'Nerdle', 'https://www.nerdlegame.com', 'guesses', 6, 'Numbers', 'Guess the equation'],
  ['angle', 'Angle', 'https://www.angle.wtf', 'guesses', 4, 'Numbers', 'Guess the angle'],
  ['worldle', 'Worldle', 'https://worldle.teuteuf.fr', 'guesses', 6, 'Geography', 'Guess the country from its shape'],
  ['globle', 'Globle', 'https://globle-game.com', 'guesses', 0, 'Geography', 'Find the mystery country on a globe'],
  ['tradle', 'Tradle', 'https://oec.world/en/games/tradle', 'guesses', 6, 'Geography', 'Guess the country from its exports'],
  ['travle', 'Travle', 'https://travle.earth', 'guesses', 0, 'Geography', 'Connect two countries'],
  ['countryle', 'Countryle', 'https://countryle.com', 'guesses', 0, 'Geography', 'Guess the country from clues'],
  ['flagle', 'Flagle', 'https://www.flagle.io', 'guesses', 6, 'Geography', 'Guess the flag piece by piece'],
  ['geoguessr', 'GeoGuessr Daily', 'https://www.geoguessr.com', 'points', 25000, 'Geography', 'Daily challenge, five rounds'],
  ['timeguessr', 'TimeGuessr', 'https://timeguessr.com', 'points', 50000, 'History', 'Guess when and where photos were taken'],
  ['chronophoto', 'Chronophoto', 'https://www.chronophoto.app', 'points', 0, 'History', 'Guess the year of each photo'],
  ['catfishing', 'Catfishing', 'https://catfishing.net', 'correct', 10, 'Trivia', 'Guess the Wikipedia article from its categories'],
  ['framed', 'Framed', 'https://framed.wtf', 'guesses', 6, 'Movies', 'Guess the movie from stills'],
  ['boxoffice', 'Box Office Game', 'https://boxofficega.me', 'points', 0, 'Movies', 'Guess the weekend’s top films'],
  ['bandle', 'Bandle', 'https://bandle.app', 'guesses', 6, 'Music', 'Guess the song as instruments join'],
  ['immaculategrid', 'Immaculate Grid', 'https://www.immaculategrid.com', 'correct', 9, 'Sports', 'Fill the baseball grid'],
  ['poeltl', 'Poeltl', 'https://poeltl.dunk.gg', 'guesses', 8, 'Sports', 'Guess the NBA player'],
  ['loldle', 'LoLdle', 'https://loldle.net', 'guesses', 0, 'Video games', 'Guess the League champion'],
];

export const BANK: Record<string, Game> = Object.fromEntries(
  ROWS.map(([id, name, url, type, max, cat, blurb]) => [id, { name, url, type, max: max || undefined, cat, blurb }]),
);
