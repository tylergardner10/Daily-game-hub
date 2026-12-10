import { describe, expect, it } from 'vitest';
import { BANK } from '../../src/core/games';
import { detectGame, parseScore } from '../../src/core/parse';
import { G } from './helpers';

const ALL = Object.keys(BANK);
const detect = (text: string, ours: string[] = []) => detectGame(text, [...ours, ...ALL], G);
const read = (text: string, id: string) => parseScore(text, id, BANK[id]);

/*
  Share text samples. Wordle, Connections, Strands and the Mini follow the games' real share formats;
  the others are representative of how those games word their results.
*/
const WORDLE = 'Wordle 1,634 3/6\n\n⬛🟨⬛⬛⬛\n🟩🟩⬛⬛🟩\n🟩🟩🟩🟩🟩';
const WORDLE_MISS = 'Wordle 1,634 X/6*\n\n⬛⬛⬛⬛⬛\n⬛🟨⬛⬛⬛\n⬛⬛⬛🟩⬛\n⬛⬛⬛🟩🟩\n🟨⬛⬛🟩🟩\n⬛⬛⬛🟩🟩';
const CONNECTIONS = 'Connections\nPuzzle #551\n🟨🟨🟨🟨\n🟩🟦🟩🟩\n🟩🟩🟩🟩\n🟦🟦🟦🟦\n🟪🟪🟪🟪';
const CONNECTIONS_PERFECT = 'Connections\nPuzzle #551\n🟪🟪🟪🟪\n🟦🟦🟦🟦\n🟩🟩🟩🟩\n🟨🟨🟨🟨';
const CONNECTIONS_LOST = 'Connections\nPuzzle #551\n🟨🟩🟨🟨\n🟦🟦🟩🟦\n🟨🟨🟦🟨\n🟪🟩🟪🟪';
const STRANDS = 'Strands #282\n“Hold your horses”\n💡🔵🔵🔵\n💡🔵🟡🔵';
const STRANDS_CLEAN = 'Strands #282\n“Hold your horses”\n🔵🔵🔵🔵\n🔵🟡🔵';
const MINI = 'I solved the 12/9/2026 New York Times Mini Crossword in 0:42! https://www.nytimes.com/crosswords/game/mini';
const QUEENS = 'Queens #250 | 1:23 👑\nFirst 👑s: 🟦 🟨 🟥\nlnkd.in/queens.';
const ZIP = 'Zip #191 | 0:25 🏁\nWith no backtracks 🟢\nlnkd.in/zip.';
const COSTCODLE = 'Costcodle #612 3/6\n⬆️🟥\n⬇️🟨\n✅';
const GEOGUESSR = 'I scored 21,456 points in today’s GeoGuessr Daily Challenge!';
const CONTEXTO = 'I played contexto.me #812 and got it in 45 guesses.\n\n🟩 3\n🟨 12\n🟥 30';
const PERCEPTLE = 'Perceptle #120\nScore: 87/100';
const GLOBLE = '🌎 Dec 9, 2026 🌍\n🔥 3 | Avg. Guesses: 6.12\n🟥🟧🟨🟩 = 4\n\nhttps://globle-game.com\n#globle';
const TIMEGUESSR = 'TimeGuessr #512 38,450/50,000\n🌎🟩🟩⬛️ 📅🟩🟨⬛️\n🌎🟩🟨⬛️ 📅🟩🟩🟩\nhttps://timeguessr.com';

describe('detectGame', () => {
  it('finds the game named in the text', () => {
    expect(detect(WORDLE)).toBe('wordle');
    expect(detect(CONNECTIONS)).toBe('connections');
    expect(detect(STRANDS)).toBe('strands');
    expect(detect(MINI)).toBe('mini');
    expect(detect(COSTCODLE)).toBe('costcodle');
    expect(detect(GEOGUESSR)).toBe('geoguessr');
    expect(detect(CONTEXTO)).toBe('contexto');
    expect(detect(PERCEPTLE)).toBe('perceptle');
  });

  it('reads short names only as whole words', () => {
    expect(detect(ZIP)).toBe('zip');
    expect(detect(QUEENS)).toBe('queens');
    expect(detect('I zipped through it')).toBe(null);
  });

  it('never decides on a website several games share', () => {
    expect(detect('Played on www.linkedin.com today, 1:05')).toBe(null);
    expect(detect('Something from nytimes.com')).toBe(null);
  });

  it('prefers the longest match (Octordle over Wordle-like words)', () => {
    expect(detect('Daily Octordle #1043\n8️⃣5️⃣\nScore: 70')).toBe('octordle');
    expect(detect('Daily Quordle 1043\n6️⃣5️⃣\n4️⃣7️⃣')).toBe('quordle');
  });

  it('returns null when nothing matches', () => {
    expect(detect('I had a great day')).toBe(null);
  });
});

describe('parseScore', () => {
  it('reads guesses, including a miss', () => {
    expect(read(WORDLE, 'wordle')).toEqual({ v: 3 });
    expect(read(WORDLE_MISS, 'wordle')).toEqual({ v: 7, fail: true });
    expect(read(COSTCODLE, 'costcodle')).toEqual({ v: 3 });
    expect(read(CONTEXTO, 'contexto')).toEqual({ v: 45 });
  });

  it('ignores the comma in Wordle puzzle numbers', () => {
    expect(read('Wordle 1,234 4/6', 'wordle')).toEqual({ v: 4 });
  });

  it('counts Connections mistakes from the colored rows', () => {
    expect(read(CONNECTIONS, 'connections')).toEqual({ v: 1 });
    expect(read(CONNECTIONS_PERFECT, 'connections')).toEqual({ v: 0 });
    expect(read(CONNECTIONS_LOST, 'connections')).toEqual({ v: 4 });
  });

  it('counts Strands hints', () => {
    expect(read(STRANDS, 'strands')).toEqual({ v: 2 });
    expect(read(STRANDS_CLEAN, 'strands')).toEqual({ v: 0 });
  });

  it('reads times as seconds, not the date', () => {
    expect(read(MINI, 'mini')).toEqual({ v: 42 });
    expect(read(QUEENS, 'queens')).toEqual({ v: 83 });
    expect(read(ZIP, 'zip')).toEqual({ v: 25 });
  });

  it('reads points next to a keyword', () => {
    expect(read(GEOGUESSR, 'geoguessr')).toEqual({ v: 21456 });
    expect(read(PERCEPTLE, 'perceptle')).toEqual({ v: 87 });
  });

  it('falls back to the biggest number that fits, marked as a guess', () => {
    expect(read('MapTap December 9\n🎯 812', 'maptap')).toEqual({ v: 812, guess: true });
  });

  it('reads correct-out-of scores', () => {
    expect(read('Daily Tens #300\n7/10 ✅✅✅✅✅✅✅❌❌❌', 'dailytens')).toEqual({ v: 7 });
  });

  it('returns null when there is no score', () => {
    expect(read('Wordle 1,634', 'wordle')).toBe(null);
    expect(read('Queens #250 👑', 'queens')).toBe(null);
  });
});

describe('the new ranked games', () => {
  it('finds Globle and TimeGuessr from their share text', () => {
    expect(detect(GLOBLE)).toBe('globle');
    expect(detect(TIMEGUESSR)).toBe('timeguessr');
  });

  it('reads Globle guesses after "=" and the TimeGuessr total out of 50,000', () => {
    expect(read(GLOBLE, 'globle')).toEqual({ v: 4 });
    expect(read(TIMEGUESSR, 'timeguessr')).toEqual({ v: 38450 });
    expect(read('TimeGuessr #512 850/50,000', 'timeguessr')).toEqual({ v: 850 });
  });
});
