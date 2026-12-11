import { describe, expect, it } from 'vitest';
import { addable, cleanGroupName, codeProblem, copiesFor, emailProblem, inviteUrl, normalizeCode, normalizeEmail, parseInvite, sortGroups, suggestCode, type GroupRef } from '../../src/core/groups';

describe('group codes', () => {
  it('tidies what people type', () => {
    expect(normalizeCode(' tyler ')).toBe('TYLER');
    expect(normalizeCode('k7q2-m9xd')).toBe('K7Q2M9XD');
    expect(normalizeCode('Tyler’s friends!')).toBe('TYLERSFRIENDS');
  });

  it('explains codes that won’t work', () => {
    expect(codeProblem('')).toMatch(/Pick/);
    expect(codeProblem('ABC')).toMatch(/at least 4/);
    expect(codeProblem('TYLER')).toBe('');
  });

  it('suggests a code from the group name', () => {
    expect(suggestCode('Tyler’s friends')).toBe('TYLERSFRIENDS');
    expect(suggestCode('Al')).toBe('ALCREW');
  });
});

describe('invite links', () => {
  it('makes a link and reads it back', () => {
    const url = inviteUrl('https://dailyscoreboard.app/', 'TYLER');
    expect(url).toBe('https://dailyscoreboard.app/?join=TYLER');
    expect(parseInvite(url)).toBe('TYLER');
  });

  it('reads a typed code, or a link with other bits', () => {
    expect(parseInvite('  tyler ')).toBe('TYLER');
    expect(parseInvite('K7Q2-M9XD')).toBe('K7Q2M9XD');
    expect(parseInvite('https://x.app/?demo&join=crew2#boards')).toBe('CREW2');
  });

  it('refuses things that aren’t codes', () => {
    for (const bad of ['', 'abc', 'https://dailyscoreboard.app/', '?join=%E0%A4%A', 'x'.repeat(25)]) expect(parseInvite(bad)).toBe('');
  });
});

describe('group names', () => {
  it('tidies spaces and caps the length', () => {
    expect(cleanGroupName('  Tyler’s   friends ')).toBe('Tyler’s friends');
    expect(cleanGroupName('x'.repeat(50))).toHaveLength(40);
    expect(cleanGroupName('   ')).toBe('');
  });
});

describe('which groups get a copy of a score', () => {
  const groups: GroupRef[] = [
    { id: 'main', name: 'Friends', since: '' },
    { id: 'work', name: 'Work', since: '2026-12-10' },
  ];
  const games: Record<string, string[]> = { main: ['wordle', 'mygame'], work: ['wordle'] };
  const has = (g: string, game: string) => games[g].includes(game);
  const bank = (game: string) => game !== 'mygame';

  it('copies into every group joined on or before that day', () => {
    expect(copiesFor('2026-12-10', 'wordle', groups, has, bank)).toEqual(['main', 'work']);
    expect(copiesFor('2026-12-09', 'wordle', groups, has, bank)).toEqual(['main']);
  });

  it('gives bank games a board, but copies a group’s own game only where it exists', () => {
    expect(copiesFor('2026-12-11', 'globle', groups, has, bank)).toEqual(['main', 'work']);
    expect(copiesFor('2026-12-11', 'mygame', groups, has, bank)).toEqual(['main']);
  });
});

describe('sorting groups', () => {
  it('puts the current group first, then by name', () => {
    const g = (id: string, name: string): GroupRef => ({ id, name, since: '' });
    expect(sortGroups([g('a', 'Zed'), g('b', 'Alpha'), g('c', 'Mid')], 'a').map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('adding people', () => {
  it('tidies and checks emails', () => {
    expect(normalizeEmail('  Dana.Smith@GMAIL.com ')).toBe('dana.smith@gmail.com');
    expect(emailProblem('dana@gmail.com')).toBe('');
    expect(emailProblem('')).toMatch(/Type/);
    expect(emailProblem('dana')).toMatch(/look like/);
    expect(emailProblem('dana@gmail')).toMatch(/look like/);
    expect(emailProblem('da na@gmail.com')).toMatch(/look like/);
    expect(emailProblem('a/b@gmail.com')).toMatch(/look like/);
    expect(emailProblem('x'.repeat(95) + '@g.com')).toMatch(/too long/);
  });

  it('lists people not in the group yet, by name, matching the search', () => {
    const everyone = { a: { name: 'Sam' }, b: { name: 'jordan' }, c: { name: 'Casey' }, d: {} };
    expect(addable(everyone, { a: 1 }, '').map(([id]) => id)).toEqual(['d', 'c', 'b']);
    expect(addable(everyone, { a: 1 }, ' JOR ').map(([id]) => id)).toEqual(['b']);
    expect(addable(everyone, { a: 1, b: 1, c: 1, d: 1 }, '')).toEqual([]);
  });
});
