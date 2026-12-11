import { describe, expect, it } from 'vitest';
import { cleanGroupName, copiesFor, inviteUrl, newCode, parseInvite, sortGroups, type GroupRef } from '../../src/core/groups';

describe('invite links', () => {
  it('makes a link and reads it back', () => {
    const url = inviteUrl('https://daygamehub.netlify.app/', 'AbC123xyz', 'Code12345678');
    expect(url).toBe('https://daygamehub.netlify.app/?join=AbC123xyz.Code12345678');
    expect(parseInvite(url)).toEqual({ gid: 'AbC123xyz', code: 'Code12345678' });
  });

  it('reads just the group and code, or a link with other bits', () => {
    expect(parseInvite('  main.Code12345678 ')).toEqual({ gid: 'main', code: 'Code12345678' });
    expect(parseInvite('https://x.app/?demo&join=grp001.Code12345678#boards')).toEqual({ gid: 'grp001', code: 'Code12345678' });
  });

  it('refuses things that aren’t invites', () => {
    for (const bad of ['', 'hello', 'https://daygamehub.netlify.app/', 'main.short', 'main.Code1234.extra', 'ba d.Code12345678', '?join=%E0%A4%A'])
      expect(parseInvite(bad)).toBeNull();
  });

  it('makes codes of letters and digits', () => {
    const c = newCode();
    expect(c).toMatch(/^[A-Za-z0-9]{12}$/);
    expect(newCode(8, () => 0)).toBe('AAAAAAAA');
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
