import { describe, expect, it } from 'vitest';
import { BANK } from '../../src/core/games';
import { validateScore, type ScoreInput } from '../../src/core/validate';
import { NOW, TODAY, YESTERDAY } from './helpers';

const check = (p: Partial<ScoreInput> & { id: string }) =>
  validateScore({ g: BANK[p.id], date: TODAY, raw: '', missed: false, ...p }, NOW);

describe('validateScore', () => {
  it('accepts a normal score for today or yesterday', () => {
    expect(check({ id: 'wordle', raw: '4' })).toEqual({ id: 'wordle', date: TODAY, v: 4 });
    expect(check({ id: 'wordle', raw: '4', date: YESTERDAY })).toEqual({ id: 'wordle', date: YESTERDAY, v: 4 });
    expect(check({ id: 'wordle', raw: '4', date: '' })).toMatchObject({ date: TODAY });
  });

  it('stores a miss as max + 1', () => {
    expect(check({ id: 'wordle', missed: true })).toMatchObject({ v: 7 });
  });

  it('reads times as m:ss or plain seconds', () => {
    expect(check({ id: 'queens', raw: '1:23' })).toMatchObject({ v: 83 });
    expect(check({ id: 'queens', raw: '95' })).toMatchObject({ v: 95 });
  });

  it('accepts commas in points', () => {
    expect(check({ id: 'geoguessr', raw: '21,456' })).toMatchObject({ v: 21456 });
  });

  it('refuses future dates, and dates before yesterday unless you are the admin', () => {
    expect(check({ id: 'wordle', raw: '4', date: '2026-12-10' })).toEqual({ err: 'That date is in the future.' });
    expect(check({ id: 'wordle', raw: '4', date: '2026-12-07' })).toHaveProperty('err');
    expect(check({ id: 'wordle', raw: '4', date: '2026-12-07', admin: true })).toMatchObject({ v: 4 });
  });

  it('refuses scores that can’t be right', () => {
    expect(check({ id: 'wordle', raw: '' })).toHaveProperty('err');
    expect(check({ id: 'wordle', raw: 'abc' })).toHaveProperty('err');
    expect(check({ id: 'wordle', raw: '0' })).toHaveProperty('err');
    expect(check({ id: 'wordle', raw: '7' })).toHaveProperty('err');
    expect(check({ id: 'dailytens', raw: '11' })).toHaveProperty('err');
    expect(check({ id: 'krillion', raw: '-5' })).toHaveProperty('err');
    expect(check({ id: 'krillion', raw: '99999999' })).toHaveProperty('err');
    expect(validateScore({ id: 'nope', g: undefined, date: TODAY, raw: '1', missed: false }, NOW)).toEqual({ err: 'Pick a game.' });
  });
});
