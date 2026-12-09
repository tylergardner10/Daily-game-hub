import { describe, expect, it } from 'vitest';
import { gameStats, placesFor, rankedAwards, rankedStandings, rankRows } from '../../src/core/scoring';
import { profile, streakOf } from '../../src/core/profile';
import { applyVisibility } from '../../src/core/visibility';
import { G, NOW, sc, TODAY, YESTERDAY } from './helpers';

describe('placesFor', () => {
  it('ranks each game-day, and ties share the higher place', () => {
    const list = [sc('a', 'dailytens', TODAY, 8), sc('b', 'dailytens', TODAY, 6), sc('c', 'dailytens', TODAY, 8)];
    const p = placesFor(list, G);
    expect(p['a_' + TODAY + '_dailytens']).toMatchObject({ place: 1, field: 3, win: true });
    expect(p['c_' + TODAY + '_dailytens']).toMatchObject({ place: 1, win: true });
    expect(p['b_' + TODAY + '_dailytens']).toMatchObject({ place: 3, win: false });
  });

  it('only counts a win with two or more players', () => {
    const p = placesFor([sc('a', 'wordle', TODAY, 3)], G);
    expect(p['a_' + TODAY + '_wordle']).toMatchObject({ place: 1, field: 1, win: false });
  });

  it('never gives a miss a win', () => {
    const p = placesFor([sc('a', 'wordle', TODAY, 7), sc('b', 'wordle', TODAY, 7)], G);
    expect(p['a_' + TODAY + '_wordle']).toMatchObject({ place: 1, missed: true, win: false });
  });

  it('keeps games and days apart', () => {
    const p = placesFor([sc('a', 'wordle', TODAY, 4), sc('b', 'wordle', YESTERDAY, 2), sc('b', 'costcodle', TODAY, 1)], G);
    expect(Object.values(p).every((x) => x.place === 1 && x.field === 1)).toBe(true);
  });
});

describe('gameStats', () => {
  it('works out plays, wins, average, personal best and the group high score', () => {
    const list = [
      sc('a', 'wordle', TODAY, 3), sc('b', 'wordle', TODAY, 4),
      sc('a', 'wordle', YESTERDAY, 5), sc('b', 'wordle', YESTERDAY, 2),
      sc('a', 'wordle', '2026-12-07', 2),
    ];
    const { pl, hi } = gameStats('wordle', list, G);
    expect(pl.a).toMatchObject({ n: 3, wins: 1, best: 2, last: 3, lastD: TODAY });
    expect(pl.a.avg).toBeCloseTo(10 / 3);
    expect(pl.b).toMatchObject({ n: 2, wins: 1, best: 2 });
    // Both scored 2; the earlier one holds the record.
    expect(hi).toMatchObject({ uid: 'a', date: '2026-12-07', value: 2 });
  });
});

describe('rankRows', () => {
  const list = [
    sc('a', 'dailytens', TODAY, 6), sc('b', 'dailytens', TODAY, 9),
    sc('a', 'dailytens', YESTERDAY, 10), sc('b', 'dailytens', YESTERDAY, 7),
  ];

  it('ranks today by today’s score', () => {
    const { rows } = rankRows('dailytens', list, G, (s) => s.date === TODAY, true);
    expect(rows.map((r) => [r.id, r.v, r.rank])).toEqual([['b', 9, 1], ['a', 6, 2]]);
  });

  it('ranks longer periods by average and breaks ties on daily wins', () => {
    const { rows } = rankRows('dailytens', [...list, sc('c', 'dailytens', '2026-12-07', 8)], G, () => true, false);
    // a and b both average 8; each won a day. c averages 8 with no wins (alone that day).
    expect(rows.map((r) => r.v)).toEqual([8, 8, 8]);
    expect(rows.every((r) => r.rank === 1)).toBe(true);
    expect(rows[2].id).toBe('c');
  });
});

describe('ranked points race', () => {
  const isRanked = (id: string) => id === 'dailytens' || id === 'wordle';

  it('gives 3, 2 and 1 points, sharing places on ties', () => {
    const list = [sc('a', 'dailytens', TODAY, 9), sc('b', 'dailytens', TODAY, 9), sc('c', 'dailytens', TODAY, 5), sc('d', 'dailytens', TODAY, 4)];
    const aw = rankedAwards(list, isRanked, G);
    expect(aw.map((x) => [x.s.uid, x.place, x.pts])).toEqual([['a', 1, 3], ['b', 1, 3], ['c', 3, 1]]);
  });

  it('skips days with one player, misses and unranked games', () => {
    const list = [
      sc('a', 'dailytens', YESTERDAY, 9),
      sc('a', 'wordle', TODAY, 7), sc('b', 'wordle', TODAY, 4),
      sc('a', 'costcodle', TODAY, 1), sc('b', 'costcodle', TODAY, 2),
    ];
    const aw = rankedAwards(list, isRanked, G);
    expect(aw.map((x) => [x.s.uid, x.s.game, x.pts])).toEqual([['b', 'wordle', 3]]);
  });

  it('totals points and counts ranked plays for everyone who played', () => {
    const list = [
      sc('a', 'dailytens', TODAY, 9), sc('b', 'dailytens', TODAY, 5),
      sc('a', 'dailytens', YESTERDAY, 4), sc('b', 'dailytens', YESTERDAY, 8),
      sc('b', 'wordle', TODAY, 3), sc('c', 'wordle', TODAY, 3),
    ];
    const rows = rankedStandings(list, isRanked, G, () => true);
    expect(rows.map((r) => [r.id, r.pts, r.gold, r.plays, r.rank])).toEqual([
      ['b', 8, 2, 3, 1],
      ['a', 5, 1, 2, 2],
      ['c', 3, 1, 1, 3],
    ]);
  });
});

describe('hide until you post', () => {
  const all = [sc('me', 'wordle', TODAY, 4), sc('x', 'wordle', TODAY, 3), sc('x', 'costcodle', TODAY, 2), sc('x', 'costcodle', YESTERDAY, 2)];

  it('shows others’ scores today only in games you posted today', () => {
    const v = applyVisibility(all, 'me', TODAY);
    expect(v.scores.map((s) => s.id).sort()).toEqual([`me_${TODAY}_wordle`, `x_${TODAY}_wordle`, `x_${YESTERDAY}_costcodle`].sort());
    expect(v.hiddenToday).toEqual({ costcodle: 1 });
  });

  it('builds profiles from visible scores and lists what is hidden', () => {
    const v = applyVisibility(all, 'me', TODAY);
    const p = profile('x', v.scores, all, 'me', G, NOW);
    expect(p.list.length).toBe(2);
    expect(p.hidden).toEqual(['costcodle']);
    expect(p.streak).toBe(2); // the streak counts hidden days too
  });
});

describe('streakOf', () => {
  it('counts days in a row ending today, or yesterday if nothing yet today', () => {
    expect(streakOf([TODAY, YESTERDAY, '2026-12-07', '2026-12-05'], NOW)).toBe(3);
    expect(streakOf([YESTERDAY, '2026-12-07'], NOW)).toBe(2);
    expect(streakOf(['2026-12-07'], NOW)).toBe(0);
    expect(streakOf([], NOW)).toBe(0);
  });
});
