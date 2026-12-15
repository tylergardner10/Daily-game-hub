import { describe, expect, it } from 'vitest';
import { isWeekday, lastWeek, mondayOf, nextMonday, pastWeeks, weekOf, weekStandings, type Weekly } from '../../src/core/weeks';
import { G, sc } from './helpers';

// Monday 14 December 2026 is the first week.
const W: Weekly = { start: '2026-12-14', rot: [['dailytens', 'globle'], ['wordle'], [], ['costcodle'], []] };

describe('weekly ranked', () => {
  it('finds Mondays', () => {
    expect(mondayOf('2026-12-09')).toBe('2026-12-07');
    expect(mondayOf('2026-12-14')).toBe('2026-12-14');
    expect(mondayOf('2026-12-20')).toBe('2026-12-14');
    expect(nextMonday('2026-12-09')).toBe('2026-12-14');
    expect(nextMonday('2026-12-14')).toBe('2026-12-14');
  });

  it('is off before the first Monday and when no week has games', () => {
    expect(weekOf(W, '2026-12-13')).toBeNull();
    expect(weekOf(null, '2026-12-14')).toBeNull();
    expect(weekOf({ start: '2026-12-14', rot: [[], []] }, '2026-12-20')).toBeNull();
  });

  it('runs Monday to Friday and rotates, skipping empty weeks and looping', () => {
    expect(weekOf(W, '2026-12-14')).toEqual({ index: 0, slot: 0, start: '2026-12-14', end: '2026-12-18', games: ['dailytens', 'globle'] });
    expect(weekOf(W, '2026-12-20')!.slot).toBe(0);
    expect(weekOf(W, '2026-12-21')!.slot).toBe(1);
    expect(weekOf(W, '2026-12-28')!.slot).toBe(3); // week 3 is empty, so it is skipped
    expect(weekOf(W, '2027-01-04')).toMatchObject({ index: 3, slot: 0, start: '2027-01-04', end: '2027-01-08' }); // back to week 1, across the new year
  });

  it('treats Saturday and Sunday as outside the ranked week', () => {
    const wk = weekOf(W, '2026-12-19')!;
    expect(wk.start).toBe('2026-12-14'); // the weekend still belongs to the week just finished
    expect(isWeekday(wk, '2026-12-18')).toBe(true); // Friday
    expect(isWeekday(wk, '2026-12-19')).toBe(false); // Saturday
    expect(isWeekday(wk, '2026-12-20')).toBe(false); // Sunday
  });

  it('lists finished weeks, newest first; a week is finished from its Saturday', () => {
    expect(pastWeeks(W, '2026-12-16')).toEqual([]);
    expect(pastWeeks(W, '2026-12-18')).toEqual([]); // Friday: still running
    expect(pastWeeks(W, '2026-12-19').map((w) => w.start)).toEqual(['2026-12-14']); // Saturday: finished
    expect(pastWeeks(W, '2026-12-29').map((w) => [w.start, w.slot])).toEqual([['2026-12-21', 1], ['2026-12-14', 0]]);
  });

  it('shows last week’s winner from Saturday until the next Friday', () => {
    expect(lastWeek(W, '2026-12-18')).toBeNull();
    expect(lastWeek(W, '2026-12-19')!.start).toBe('2026-12-14');
    expect(lastWeek(W, '2026-12-25')!.start).toBe('2026-12-14'); // the next Friday
    expect(lastWeek(W, '2026-12-26')!.start).toBe('2026-12-21'); // then the next week takes over
  });

  it('totals a week with only that week’s games and days', () => {
    const wk = weekOf(W, '2026-12-14')!;
    const list = [
      sc('a', 'dailytens', '2026-12-14', 9), sc('b', 'dailytens', '2026-12-14', 5),
      sc('a', 'globle', '2026-12-15', 6), sc('b', 'globle', '2026-12-15', 3),
      sc('a', 'wordle', '2026-12-15', 2), sc('b', 'wordle', '2026-12-15', 4), // not ranked this week
      sc('a', 'dailytens', '2026-12-21', 1), sc('b', 'dailytens', '2026-12-21', 9), // next week
      sc('a', 'globle', '2026-12-19', 9), sc('b', 'globle', '2026-12-19', 2), // Saturday: no ranked points
    ];
    expect(weekStandings(wk, list, G).map((r) => [r.id, r.pts])).toEqual([['a', 5], ['b', 5]]);
  });
});
