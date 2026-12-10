import { BANK } from '../../src/core/games';
import type { Game, GameLookup, Score } from '../../src/core/types';

/** A fixed "now": Wednesday 9 December 2026, midday local time. */
export const NOW = new Date(2026, 11, 9, 12, 0, 0);
export const TODAY = '2026-12-09';
export const YESTERDAY = '2026-12-08';

export const custom: Record<string, Game> = {};
export const G: GameLookup = (id) => custom[id] || BANK[id];

export const sc = (uid: string, game: string, date: string, value: number): Score => ({ id: `${uid}_${date}_${game}`, uid, game, date, value });
