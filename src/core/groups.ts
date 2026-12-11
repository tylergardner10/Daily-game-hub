/* Groups: group codes, invite links, and which groups get a copy of a score. No DOM or Firebase here. */

/** A group the signed-in player is in. */
export interface GroupRef {
  id: string;
  name: string;
  /** The day they joined (YYYY-MM-DD); '' = from the start. Their scores count in the group from this day. */
  since: string;
}

/** Group codes: 4–20 capital letters and digits, picked by the group's admin (e.g. TYLER). */
export const CODE_RE = /^[A-Z0-9]{4,20}$/;

/** A code as typed: capitals, with spaces, dashes and other marks taken out. '' if nothing is left. */
export const normalizeCode = (s: string) => (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Why a code can't be used, or '' if it's fine. */
export function codeProblem(code: string): string {
  if (!code) return 'Pick a code.';
  if (code.length < 4) return 'Use at least 4 letters or numbers.';
  if (code.length > 20) return 'Use 20 letters or numbers at most.';
  return CODE_RE.test(code) ? '' : 'Use only letters and numbers.';
}

/** A code to suggest for a group name: its letters and digits, e.g. "Tyler's friends" → TYLERSFRIENDS. */
export function suggestCode(name: string): string {
  const c = normalizeCode(name).slice(0, 20);
  return c.length >= 4 ? c : c + 'CREW';
}

/** The link that fills in a group's code: https://site/?join=TYLER */
export function inviteUrl(origin: string, code: string): string {
  return `${origin.replace(/\/+$/, '')}/?join=${encodeURIComponent(code)}`;
}

/**
 * Read a group code from what someone typed or pasted: the code itself, or an invite link with `?join=CODE`.
 * Returns '' if it isn't one.
 */
export function parseInvite(text: string): string {
  const t = (text || '').trim();
  if (!t) return '';
  const m = t.match(/[?&#]join=([^&#\s]*)/);
  if (!m && /[/?&=#]/.test(t)) return '';
  let v = m ? m[1] : t;
  try {
    v = decodeURIComponent(v);
  } catch {
    return '';
  }
  const code = normalizeCode(v);
  return CODE_RE.test(code) ? code : '';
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

/* ---------- Adding people by Google email ---------- */

/** An email address as stored (and as the rules compare it): trimmed and lower case. */
export const normalizeEmail = (s: string) => (s || '').trim().toLowerCase();

/** Why an email can't be used, or '' if it's fine. Matches the rules' check. */
export function emailProblem(email: string): string {
  if (!email) return 'Type their Google email address.';
  if (email.length > 100) return 'That email is too long.';
  if (!/^[^@/\s]+@[^@/\s]+\.[^@/\s]+$/.test(email)) return 'That doesn’t look like an email address.';
  return '';
}

/** Who the admin can still add from the list of people who have signed in: not in the group yet, matching the search, by name. */
export function addable<P extends { name?: string }>(everyone: Record<string, P>, members: Record<string, unknown>, search: string): [string, P][] {
  const q = search.trim().toLowerCase();
  return Object.entries(everyone)
    .filter(([id, p]) => !(id in members) && (!q || (p.name || '').toLowerCase().includes(q)))
    .sort(([, a], [, b]) => (a.name || '').localeCompare(b.name || ''));
}
