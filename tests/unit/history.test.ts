import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setBackend, type Backend } from '../../src/data/backend';
import { liveStart, loadOld, noteOldChange } from '../../src/data/history';
import { S, setLiveMine, setLiveScores } from '../../src/state';
import { sc } from './helpers';

// A tiny localStorage for the node test environment.
const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as Storage;

const oldA = sc('a', 'globle', '2026-11-01', 4);
const oldB = sc('b', 'globle', '2026-11-01', 6);
const gapA = sc('a', 'globle', '2026-11-24', 3);
const live = sc('b', 'wordle', '2026-12-08', 4);

/** A backend whose only working part is loadOld, returning whatever falls in the asked dates. */
function fake(all = [oldA, oldB, gapA]) {
  const loadOld = vi.fn(async (since: string, before: string) => {
    const scores = all.filter((s) => (!since || s.date >= since) && s.date < before);
    return { scores, mine: scores.filter((s) => s.uid === 'a') };
  });
  setBackend({ loadOld } as unknown as Backend);
  return loadOld;
}

/** A new visit on a given day: nothing older loaded yet, the live window starting LIVE_DAYS back. */
function visit(day: Date) {
  vi.setSystemTime(day);
  S.uid = 'a';
  S.gid = '';
  S.liveFrom = liveStart();
  S.oldState = 'none';
  S.old = [];
  S.oldMine = [];
  setLiveScores([live]);
  setLiveMine([]);
}

beforeEach(() => {
  store.clear();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe('loading older scores', () => {
  it('only keeps recent days live', () => {
    visit(new Date(2026, 11, 9, 12));
    expect(S.liveFrom).toBe('2026-11-24'); // 16 days, counting today
  });

  it('loads everything older once, then adds it to what the live listener has', async () => {
    visit(new Date(2026, 11, 9, 12));
    const load = fake();
    expect(await loadOld()).toBe(true);
    expect(load).toHaveBeenCalledWith('', '2026-11-24');
    expect(S.allScores.map((s) => s.id).sort()).toEqual([oldA.id, oldB.id, live.id].sort());
    expect(S.mine.map((s) => s.id)).toEqual([oldA.id]);
    // Loaded for this visit: no more reads.
    expect(await loadOld()).toBe(false);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('the next visit reads nothing older if no day has passed, and only the new days later', async () => {
    visit(new Date(2026, 11, 9, 12));
    fake();
    await loadOld();

    visit(new Date(2026, 11, 9, 20));
    let load = fake();
    await loadOld();
    expect(load).not.toHaveBeenCalled();
    expect(S.allScores.map((s) => s.id)).toContain(oldB.id);

    visit(new Date(2026, 11, 10, 9)); // the live window moved on a day: fetch just that day
    load = fake();
    await loadOld();
    expect(load).toHaveBeenCalledWith('2026-11-24', '2026-11-25');
    expect(S.allScores.map((s) => s.id).sort()).toEqual([oldA.id, oldB.id, gapA.id, live.id].sort());
  });

  it('fetches everything again after a week, so fixes to old scores reach every device', async () => {
    visit(new Date(2026, 11, 9, 12));
    fake();
    await loadOld();
    visit(new Date(2026, 11, 17, 12));
    const load = fake();
    await loadOld();
    expect(load).toHaveBeenCalledWith('', S.liveFrom);
  });

  it('keeps the admin’s fix to an old score without reading again', async () => {
    visit(new Date(2026, 11, 9, 12));
    fake();
    await loadOld();
    const fixed = { ...oldB, value: 2 };
    noteOldChange(fixed, oldB);
    expect(S.allScores.find((s) => s.id === oldB.id)!.value).toBe(2);

    visit(new Date(2026, 11, 9, 13));
    const load = fake();
    await loadOld();
    expect(load).not.toHaveBeenCalled();
    expect(S.allScores.find((s) => s.id === oldB.id)!.value).toBe(2);

    noteOldChange(null, fixed);
    expect(S.allScores.some((s) => s.id === oldB.id)).toBe(false);
  });

  it('tries again later if the read fails', async () => {
    visit(new Date(2026, 11, 9, 12));
    setBackend({ loadOld: vi.fn().mockRejectedValue(new Error('unavailable')) } as unknown as Backend);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await loadOld()).toBe(false);
    expect(S.oldState).toBe('none');
    vi.setSystemTime(new Date(2026, 11, 9, 12, 1));
    const load = fake();
    expect(await loadOld()).toBe(true);
    expect(load).toHaveBeenCalledTimes(1);
  });
});
