import { describe, expect, it } from 'vitest';
import { dayLabel, daysAgo, inPeriod, nextDay } from '../../src/core/dates';
import { better, esc, failed, fmt, fmtAvg, ORD, slug } from '../../src/core/format';
import { BANK } from '../../src/core/games';
import { NOW, TODAY } from './helpers';

describe('fmt', () => {
  it('shows each kind of score the way the game does', () => {
    expect(fmt(BANK.wordle, 3)).toBe('3/6');
    expect(fmt(BANK.wordle, 7)).toBe('X/6');
    expect(fmt(BANK.dailytens, 8)).toBe('8/10');
    expect(fmt(BANK.queens, 83)).toBe('1:23');
    expect(fmt(BANK.queens, 9)).toBe('0:09');
    expect(fmt(BANK.connections, 1)).toBe('1 mistake');
    expect(fmt(BANK.connections, 0)).toBe('0 mistakes');
    expect(fmt(BANK.geoguessr, 21500)).toBe((21500).toLocaleString());
    expect(fmt(undefined, 5)).toBe('5');
  });

  it('rounds averages, and shows time averages as m:ss', () => {
    expect(fmtAvg(BANK.wordle, 3.456)).toBe('3.5');
    expect(fmtAvg(BANK.queens, 90.4)).toBe('1:30');
  });
});

describe('failed and better', () => {
  it('treats more than max guesses as a miss', () => {
    expect(failed(BANK.wordle, 7)).toBe(true);
    expect(failed(BANK.wordle, 6)).toBe(false);
    expect(failed(BANK.contexto, 400)).toBe(false); // no max
    expect(failed(BANK.dailytens, 11)).toBe(false); // not a guesses game
  });

  it('sorts lower-is-better and higher-is-better games the right way', () => {
    expect([5, 2, 4].sort((a, b) => better(BANK.wordle, a, b))).toEqual([2, 4, 5]);
    expect([5, 2, 4].sort((a, b) => better(BANK.dailytens, a, b))).toEqual([5, 4, 2]);
  });
});

describe('small helpers', () => {
  it('escapes HTML', () => {
    expect(esc('<b>"Tom" & \'Jerry\'</b>')).toBe('&lt;b&gt;&quot;Tom&quot; &amp; &#39;Jerry&#39;&lt;/b&gt;');
    expect(esc(undefined)).toBe('');
  });

  it('writes ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111].map(ORD)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '101st', '111th']);
  });

  it('makes game ids from names', () => {
    expect(slug('Box Office Game!')).toBe('boxofficegame');
  });
});

describe('periods', () => {
  it('counts the last 7 and 30 days including today', () => {
    expect(inPeriod('today', TODAY, NOW)).toBe(true);
    expect(inPeriod('today', daysAgo(1, NOW), NOW)).toBe(false);
    expect(inPeriod('week', daysAgo(6, NOW), NOW)).toBe(true);
    expect(inPeriod('week', daysAgo(7, NOW), NOW)).toBe(false);
    expect(inPeriod('month', daysAgo(29, NOW), NOW)).toBe(true);
    expect(inPeriod('month', daysAgo(30, NOW), NOW)).toBe(false);
    expect(inPeriod('all', '2020-01-01', NOW)).toBe(true);
  });

  it('crosses month and year boundaries', () => {
    expect(daysAgo(9, NOW)).toBe('2026-11-30');
    expect(daysAgo(1, new Date(2027, 0, 1))).toBe('2026-12-31');
  });
});

describe('confirm box dates', () => {
  it('names today and yesterday, and finds the next day across month ends', () => {
    expect(dayLabel(TODAY, NOW)).toBe('Today');
    expect(dayLabel(daysAgo(1, NOW), NOW)).toBe('Yesterday');
    expect(dayLabel('2026-12-07', NOW)).not.toMatch(/Today|Yesterday/);
    expect(nextDay('2026-12-08')).toBe('2026-12-09');
    expect(nextDay('2026-12-31')).toBe('2027-01-01');
    expect(nextDay('2028-02-28')).toBe('2028-02-29');
  });
});
