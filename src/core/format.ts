import { pad } from './dates';
import { LOWER } from './games';
import type { Game } from './types';

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escape any value for use inside HTML text or a quoted attribute. */
export const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

/** Lowercase letters and digits only, for matching. */
export const key = (s: unknown) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** A game id made from its name. */
export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 40);

/** A guesses game stores a miss as max + 1. */
export const failed = (g: Game | undefined, v: number) => g?.type === 'guesses' && !!g.max && v > g.max;

export function fmt(g: Game | undefined, v: number): string {
  if (!g) return String(v);
  switch (g.type) {
    case 'guesses':
      return (failed(g, v) ? 'X' : String(v)) + (g.max ? '/' + g.max : '');
    case 'correct':
      return v + (g.max ? '/' + g.max : '');
    case 'time':
      return Math.floor(v / 60) + ':' + pad(Math.round(v % 60));
    case 'mistakes':
      return v + (v === 1 ? ' mistake' : ' mistakes');
    default:
      return Number(v).toLocaleString();
  }
}

export const fmtAvg = (g: Game | undefined, v: number) =>
  g?.type === 'time' ? fmt(g, Math.round(v)) : (Math.round(v * 10) / 10).toLocaleString();

/** Sort comparator: negative when a is the better score. */
export const better = (g: Game | undefined, a: number, b: number) => (g && LOWER[g.type] ? a - b : b - a);

/** 1st, 2nd, 3rd, 4th, 11th, 21st… */
export const ORD = (n: number) => {
  const t = n % 100, o = n % 10;
  return n + (t > 10 && t < 14 ? 'th' : o === 1 ? 'st' : o === 2 ? 'nd' : o === 3 ? 'rd' : 'th');
};

export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
