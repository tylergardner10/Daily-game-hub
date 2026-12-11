import { arrayUnion, collection, doc, getDoc, getDocs, setDoc, writeBatch, type Firestore } from 'firebase/firestore';

/*
  Turning groups on: moving the shared hub (everything at the top level: config/main, games, players, scores)
  into the group 'main'. Run once by the original admin from the page. Nothing old is deleted; it stays as a backup.
  Safe to run again: once you're in 'main' it only copies what's missing.
*/

/** Run `fn` on every item, at most `n` at a time. */
export async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<unknown>) {
  let i = 0;
  const next = async (): Promise<void> => {
    while (i < items.length) await fn(items[i++]);
  };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, next));
}

const isStr = (x: unknown): x is string => typeof x === 'string';

/** Only the fields a group's member doc may have, checked the way the rules check them. */
function memberFrom(p: Record<string, unknown>, code: string) {
  const m: Record<string, unknown> = { since: '', code, at: typeof p.at === 'number' ? p.at : Date.now() };
  if (isStr(p.name) && p.name.length <= 30) m.name = p.name;
  if (Array.isArray(p.favs)) m.favs = p.favs.filter(isStr).slice(0, 100);
  if (isStr(p.icon) && p.icon.length > 0 && p.icon.length <= 16) m.icon = p.icon;
  if (isStr(p.photo) && /^https:\/\/.+/.test(p.photo) && p.photo.length <= 500) m.photo = p.photo;
  return m;
}

/** Only the fields a score may have. */
function scoreFrom(s: Record<string, unknown>, uid: string) {
  const d: Record<string, unknown> = { uid, game: s.game, date: s.date, value: s.value };
  if (isStr(s.raw)) d.raw = s.raw.slice(0, 500);
  if (typeof s.at === 'number') d.at = s.at;
  return d;
}

/** The ids already in one of the group's collections, or none if you can't read it yet. */
async function have(fs: Firestore, sub: string): Promise<Set<string>> {
  try {
    return new Set((await getDocs(collection(fs, 'groups', 'main', sub))).docs.map((d) => d.id));
  } catch {
    return new Set();
  }
}

/** Returns how many items couldn't be copied (badly shaped old data), if any. */
export async function moveOldHub(fs: Firestore, uid: string, name: string, newCode: string, myMember: (code: string, since: string) => Record<string, unknown>): Promise<number> {
  let skipped = 0;
  const tryIt = (p: Promise<unknown>) =>
    p.catch((err) => {
      skipped++;
      console.warn('Couldn’t copy one item', err);
    });
  // 1. Read everything from the original hub first.
  const cfg = (await getDoc(doc(fs, 'config', 'main'))).data();
  if (!cfg || cfg.owner !== uid) throw new Error('Only the original admin can move the hub');
  const games = (await getDocs(collection(fs, 'games'))).docs;
  const players = (await getDocs(collection(fs, 'players'))).docs;
  const scores = (
    await Promise.all(
      players.map(async (p) => (await getDocs(collection(fs, 'scores', p.id, 'e'))).docs.map((d) => ({ uid: p.id, d: d.data() }))),
    )
  )
    .flat()
    .filter(({ d }) => isStr(d.game) && isStr(d.date) && typeof d.value === 'number');

  // 2. The group itself, with the original hub's Ranked settings. If it's already there and you're in it, leave it alone.
  const gref = doc(fs, 'groups', 'main');
  let code = '';
  try {
    const g = await getDoc(gref);
    if (g.exists()) code = String(g.data().code || '');
  } catch {
    /* made but you're not in it yet: write it again */
  }
  if (!code) {
    code = newCode;
    const g: Record<string, unknown> = { name, owner: uid, code, at: Date.now(), ranked: Array.isArray(cfg.ranked) ? cfg.ranked.filter(isStr) : [] };
    for (const k of ['season', 'past', 'weekly']) if (cfg[k] !== undefined) g[k] = cfg[k];
    // The group and its code together: if the code is taken, nothing is written.
    const b = writeBatch(fs);
    b.set(gref, g);
    b.set(doc(fs, 'codes', code), { g: 'main' });
    await b.commit();
  }

  // 3. Games, scores, then everyone else, then you (last, so the move only counts as done once it all copied).
  const [haveGames, haveScores, haveMembers] = await Promise.all([have(fs, 'games'), have(fs, 'scores'), have(fs, 'members')]);
  await pool(
    games.filter((g) => !haveGames.has(g.id)),
    20,
    (g) => tryIt(setDoc(doc(gref, 'games', g.id), g.data())),
  );
  await pool(
    scores.filter(({ uid: u, d }) => !haveScores.has(`${u}_${d.date}_${d.game}`)),
    20,
    ({ uid: u, d }) => tryIt(setDoc(doc(gref, 'scores', `${u}_${d.date}_${d.game}`), scoreFrom(d, u))),
  );
  await pool(
    players.filter((p) => p.id !== uid && !haveMembers.has(p.id)),
    20,
    (p) => tryIt(setDoc(doc(gref, 'members', p.id), memberFrom(p.data(), code))),
  );
  if (!haveMembers.has(uid)) {
    const me = players.find((p) => p.id === uid);
    await setDoc(doc(gref, 'members', uid), me ? memberFrom(me.data(), code) : myMember(code, ''));
  }
  await setDoc(doc(fs, 'players', uid), { groups: arrayUnion('main') }, { merge: true });
  return skipped;
}
