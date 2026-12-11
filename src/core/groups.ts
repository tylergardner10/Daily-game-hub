/* Groups: invite links, codes, and which groups get a copy of a score. No DOM or Firebase here. */

/** A group the signed-in player is in. */
export interface GroupRef {
  id: string;
  name: string;
  /** The day they joined (YYYY-MM-DD); '' = from the start. Their scores count in the group from this day. */
  since: string;
}

const ALNUM = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

/** A random code of letters and digits (no look-alikes such as 0/O or 1/l). */
export function newCode(len = 12, rand: (n: number) => number = cryptoRand): string {
  let s = '';
  for (let i = 0; i < len; i++) s += ALNUM[rand(ALNUM.length)];
  return s;
}

function cryptoRand(n: number) {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] % n;
}

/** The link that lets a friend join: https://site/?join=<group>.<code> */
export function inviteUrl(origin: string, gid: string, code: string): string {
  return `${origin.replace(/\/+$/, '')}/?join=${encodeURIComponent(gid)}.${encodeURIComponent(code)}`;
}

const ID = /^[A-Za-z0-9]{4,40}$/;
const CODE = /^[A-Za-z0-9]{8,40}$/;

/**
 * Read an invite from what someone pasted: the full link, just the `?join=` part, or `<group>.<code>`.
 * Returns null if it isn't an invite.
 */
export function parseInvite(text: string): { gid: string; code: string } | null {
  const t = (text || '').trim();
  if (!t) return null;
  let v = t;
  const m = t.match(/[?&#]join=([^&#\s]+)/);
  if (m) v = m[1];
  try {
    v = decodeURIComponent(v);
  } catch {
    return null;
  }
  const [gid, code, extra] = v.split('.');
  if (extra !== undefined || !gid || !code || !ID.test(gid) || !CODE.test(code)) return null;
  return { gid, code };
}

/** A group name: trimmed, single spaces, at most 40 characters. '' if there's nothing left. */
export const cleanGroupName = (s: string) => (s || '').trim().replace(/\s+/g, ' ').slice(0, 40);

/**
 * The groups a score is copied into when you post it: every group you joined on or before the score's date
 * that has the game, or (for games from the bank) that can be given a board for it.
 */
export function copiesFor(date: string, game: string, groups: GroupRef[], hasGame: (gid: string, game: string) => boolean, inBank: (game: string) => boolean): string[] {
  return groups.filter((g) => (!g.since || g.since <= date) && (inBank(game) || hasGame(g.id, game))).map((g) => g.id);
}

/** Put the current group first, then the rest by name. */
export function sortGroups(groups: GroupRef[], current: string): GroupRef[] {
  return [...groups].sort((a, b) => +(b.id === current) - +(a.id === current) || a.name.localeCompare(b.name));
}
