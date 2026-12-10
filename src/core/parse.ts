import { key } from './format';
import type { Game, GameLookup } from './types';

/** A score read from a game's Share text. */
export interface Parsed {
  v: number;
  /** A miss in a guesses game. */
  fail?: boolean;
  /** Read from a loose number match; ask the player to check it. */
  guess?: boolean;
}

/* ---------- Which game is this? ---------- */

const GENERIC = new Set(['games', 'game', 'puzzles', 'puzzle', 'daily', 'www', 'the', 'crosswords']);

const hostOf = (url?: string) => {
  try {
    return url ? new URL(url).hostname.replace(/^www\./, '').split('.')[0] : '';
  } catch {
    return '';
  }
};

const lastPathOf = (url?: string) => {
  try {
    return url ? new URL(url).pathname.split('/').filter(Boolean).pop() || '' : '';
  } catch {
    return '';
  }
};

/**
 * Work out which game some Share text came from: the longest game name or link word found in it.
 * `ids` lists the games to try in order of preference (the group's games first); the first wins a tie.
 * A website shared by several games (nytimes, linkedin) never decides on its own.
 */
export function detectGame(text: string, ids: string[], G: GameLookup): string | null {
  const k = key(text);
  const words = new Set(text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
  const hostCount: Record<string, number> = {};
  for (const id of new Set(ids)) {
    const h = key(hostOf(G(id)?.url));
    if (h) hostCount[h] = (hostCount[h] || 0) + 1;
  }
  let best: string | null = null, len = 0;
  for (const id of ids) {
    const g = G(id);
    if (!g) continue;
    const host = key(hostOf(g.url));
    const cands = [key(g.name), key(lastPathOf(g.url))];
    if (host && hostCount[host] === 1) cands.push(host);
    for (const c of cands) {
      if (c.length < 3 || GENERIC.has(c) || c.length <= len) continue;
      // Long names may appear inside other words ("Wordle1234"); short ones must stand alone ("Zip #12").
      if ((c.length > 3 && k.includes(c)) || words.has(c)) {
        best = id;
        len = c.length;
      }
    }
  }
  return best;
}

/* ---------- Reading the score ---------- */

const stripUrls = (text: string) => text.replace(/https?:\/\/\S+/g, ' ');

/** Rows of emoji squares, ignoring spaces and variation selectors. */
const emojiRows = (text: string) =>
  text
    .split(/\r?\n/)
    .map((l) => Array.from(l.replace(/[\s️‍]/g, '')))
    .filter((cells) => cells.length > 0);

const CONNECTIONS_SQUARES = new Set(['🟨', '🟩', '🟦', '🟪']);

/** Connections: every row that isn't one color is a mistake. */
function connections(text: string): Parsed | null {
  const rows = emojiRows(text).filter((r) => r.length === 4 && r.every((c) => CONNECTIONS_SQUARES.has(c)));
  if (!rows.length) return null;
  return { v: rows.filter((r) => new Set(r).size > 1).length };
}

/** Strands: the score is hints used, shown as 💡. */
function strands(text: string): Parsed | null {
  if (!/strands/i.test(text)) return null;
  return { v: Array.from(text).filter((c) => c === '💡').length };
}

/** Globle: the guesses follow "=" after the row of colored squares ("🟥🟧🟨🟩 = 4"). */
function globle(text: string): Parsed | null {
  const m = text.match(/=\s*(\d{1,3})\b/);
  return m ? { v: +m[1] } : null;
}

/** TimeGuessr: "38,450/50,000". The thousands comma hides it from the usual fraction reader. */
function timeguessr(text: string): Parsed | null {
  const m = text.match(/(\d{1,2},?\d{3}|\d{1,3})\s*\/\s*50,?000/);
  return m ? { v: +m[1].replace(/,/g, '') } : null;
}

/** Readers for games whose Share text has no plain number for the score. */
const SPECIAL: Record<string, (text: string) => Parsed | null> = { connections, strands, globle, timeguessr };

/** Read a score for game `id` from its Share text. Returns null when no score can be found. */
export function parseScore(text: string, id: string, g: Game): Parsed | null {
  const special = SPECIAL[id]?.(text);
  if (special) return special;
  const t = stripUrls(text);

  if (g.type === 'time') {
    const m = t.match(/(\d{1,2}):(\d{2})/);
    return m ? { v: +m[1] * 60 + +m[2] } : null;
  }

  // "3/6", "X/6", "7/10": skip "#1,234/…" style puzzle numbers.
  const fr = t.match(/(?:^|[^\d#,])(\d{1,3}|x)\s*\/\s*(\d{1,3})(?!\d)/i);

  if (g.type === 'guesses' || g.type === 'correct') {
    if (fr) {
      if (/x/i.test(fr[1])) return { v: (g.max || +fr[2]) + 1, fail: true };
      return { v: +fr[1] };
    }
    if (g.type === 'guesses') {
      const m = t.match(/(\d[\d,]*)\s*(?:guesses|guess|tries|attempts)\b/i) || t.match(/\b(?:in|got it in)\s+(\d[\d,]*)\b/i);
      if (m) return { v: +m[1].replace(/,/g, '') };
    }
    return null;
  }

  if (g.type === 'mistakes') {
    if (/\bno mistakes\b|\bperfect\b/i.test(t)) return { v: 0 };
    const m = t.match(/(\d+)\s*mistakes?/i);
    return m ? { v: +m[1] } : null;
  }

  // Points
  const kw = t.match(/(?:score|points?|pts|total)\D{0,8}?(\d[\d,]*)/i) || t.match(/(\d[\d,]*)\s*(?:points?|pts)\b/i);
  if (kw) return { v: +kw[1].replace(/,/g, '') };
  if (fr) return { v: +fr[1] };
  const nums = (
    t
      .replace(/#\s*\d[\d,]*/g, ' ')
      .replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ')
      .replace(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g, ' ')
      .match(/\d[\d,]*/g) || []
  )
    .map((n) => +n.replace(/,/g, ''))
    .filter((n) => !isNaN(n) && (!g.max || n <= g.max));
  return nums.length ? { v: Math.max(...nums), guess: true } : null;
}
