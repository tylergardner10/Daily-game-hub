import { initializeApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut, type User } from 'firebase/auth';
import { arrayRemove, arrayUnion, collection, deleteDoc, deleteField, doc, getDoc, getDocs, getFirestore, onSnapshot, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { today } from '../core/dates';
import { BANK, DEFAULT_RANKED, STARTERS } from '../core/games';
import { cleanGroupName, copiesFor, newCode, type GroupRef } from '../core/groups';
import type { Game, PastSeason, Player, Score, Season } from '../core/types';
import type { Weekly } from '../core/weeks';
import { applyRanked, minePath, S, scoreId, scorePath } from '../state';
import type { Backend, ScoreDoc } from './backend';
import { moveOldHub, pool } from './migrate';

export interface FirebaseHooks {
  /** Nobody is signed in: show the sign-in screen. */
  signedOut(): void;
  /** Someone signed in; data is loading. */
  signedIn(user: User): void;
  /** Signed in, but not in any group yet. `wait`: the original hub's admin hasn't moved it into a group yet. */
  noGroup(wait: boolean): void;
  /** The group's games, members, scores and settings have all loaded for the first time. */
  ready(): void;
  /** Something changed after the first load. */
  changed(): void;
  /** Loading failed before the first load finished. */
  failed(why: string): void;
  /** Something to tell the player (for example, they were removed from a group). */
  notice(msg: string): void;
}

/** The group shown last on this device. */
export const CUR_KEY = 'dgh-group';
/** A message to show after the page reloads. */
export const NOTE_KEY = 'dgh-note';

const isStr = (x: unknown): x is string => typeof x === 'string';

/** Connect to Firebase. Wire sign-in to `signInBtn`, and return the Backend that writes to Firestore. */
export function startFirebase(cfg: FirebaseOptions, hooks: FirebaseHooks, signInBtn: HTMLElement, onSignInError: (msg: string) => void) {
  const app = initializeApp(cfg);
  const auth = getAuth(app);
  const fs = getFirestore(app);

  signInBtn.addEventListener('click', async () => {
    onSignInError('');
    const pr = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, pr);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') signInWithRedirect(auth, pr);
      else if (code !== 'auth/popup-closed-by-user') onSignInError('Sign-in didn’t work: ' + (code || (err as Error)?.message || 'unknown error'));
    }
  });

  /** The signed-in player's private profile (players/{uid}): name, icon, photo, favorites. Copied into each group they join. */
  let mine: Player = {};

  let started = false;
  onAuthStateChanged(auth, async (u) => {
    if (!u) {
      hooks.signedOut();
      return;
    }
    hooks.signedIn(u);
    if (started) return;
    started = true;
    S.uid = u.uid;

    // Your private profile. Make sure it has a name.
    const meRef = doc(fs, 'players', u.uid);
    let listed: string[] = [];
    try {
      const cur = await getDoc(meRef);
      const d = (cur.exists() ? cur.data() : {}) as Player & { groups?: unknown };
      listed = Array.isArray(d.groups) ? d.groups.filter(isStr) : [];
      mine = { name: d.name, favs: Array.isArray(d.favs) ? d.favs.filter(isStr) : [], icon: d.icon, photo: d.photo };
      if (!mine.name) {
        mine.name = (u.displayName || 'Player').slice(0, 30);
        await setDoc(meRef, { name: mine.name, favs: mine.favs, at: Date.now() }, { merge: true });
      }
    } catch {
      hooks.failed('Your profile couldn’t load.');
      return;
    }
    // Keep the Google photo current for the profile icon. Separate writes, so they can never block sign-in.
    const photo = u.photoURL && /^https:\/\//.test(u.photoURL) && u.photoURL.length <= 500 ? u.photoURL : '';
    const newPhoto = !!photo && photo !== mine.photo;
    if (newPhoto) {
      mine.photo = photo;
      setDoc(meRef, { photo }, { merge: true }).catch(() => {});
    }

    // Which groups you're in: the ones on your list, plus 'main' (where the original hub moved).
    const found = (
      await Promise.all(
        [...new Set([...listed, 'main'])].map(async (gid): Promise<GroupRef | null> => {
          try {
            const m = await getDoc(doc(fs, 'groups', gid, 'members', u.uid));
            if (!m.exists()) return null;
            const g = await getDoc(doc(fs, 'groups', gid));
            return { id: gid, name: String(g.data()?.name || 'Group'), since: String(m.data().since || '') };
          } catch {
            return null;
          }
        }),
      )
    ).filter((g): g is GroupRef => !!g);
    S.groups = found;
    const ids = found.map((g) => g.id);
    if (newPhoto) for (const gid of ids) setDoc(doc(fs, 'groups', gid, 'members', u.uid), { photo }, { merge: true }).catch(() => {});
    if (ids.length !== listed.length || ids.some((id) => !listed.includes(id))) {
      if (listed.some((id) => !ids.includes(id))) hooks.notice('You’re no longer in one of your groups.');
      setDoc(meRef, { groups: ids }, { merge: true }).catch(() => {});
    }

    // The original hub (before groups): its admin moves it into the group 'main'.
    let waitForMove = false;
    try {
      const c = await getDoc(doc(fs, 'config', 'main'));
      const owner = c.data()?.owner;
      if (owner === u.uid) S.oldHub = ids.includes('main') ? 'copy' : 'move';
      else waitForMove = c.exists() && !ids.includes('main');
    } catch {
      /* not readable: the hub has moved and you weren't in it */
    }

    if (!found.length) {
      hooks.noGroup(waitForMove);
      return;
    }

    const stored = localStorage.getItem(CUR_KEY) || '';
    const gid = ids.includes(stored) ? stored : ids.includes('main') ? 'main' : ids[0];
    S.gid = gid;
    watchGroup(gid, u.uid);
  });

  function watchGroup(gid: string, me: string) {
    const got = { group: false, members: false, games: false, scores: false };
    const loaded = () => {
      if (S.live) hooks.changed();
      else if (got.group && got.members && got.games && got.scores) {
        S.live = true;
        hooks.ready();
      }
    };
    const fail = (why: string) => () => {
      if (!S.live) hooks.failed(why);
    };
    const g = doc(fs, 'groups', gid);

    onSnapshot(
      g,
      (snap) => {
        const data = snap.data();
        S.groupName = String(data?.name || 'Group');
        S.code = isStr(data?.code) ? data.code : '';
        S.ownerId = isStr(data?.owner) ? data.owner : '';
        S.isOwner = !!S.ownerId && S.ownerId === me;
        S.rankedIds = Array.isArray(data?.ranked) ? data.ranked.filter(isStr) : [];
        S.season = readSeason(data?.season);
        S.weekly = readWeekly(data?.weekly);
        S.past = Array.isArray(data?.past) ? data.past.map(readPast).filter((p: PastSeason | null): p is PastSeason => !!p) : [];
        S.groups = S.groups.map((x) => (x.id === gid ? { ...x, name: S.groupName } : x));
        applyRanked();
        got.group = true;
        loaded();
      },
      fail('Your group couldn’t load.'),
    );

    onSnapshot(
      collection(g, 'members'),
      (snap) => {
        S.players = {};
        for (const d of snap.docs) {
          const { code: _code, ...p } = d.data() as Player & { code?: string };
          S.players[d.id] = p;
        }
        got.members = true;
        loaded();
      },
      fail('The group’s players couldn’t load.'),
    );

    onSnapshot(
      collection(g, 'games'),
      (snap) => {
        S.ours = {};
        S.custom = {};
        for (const d of snap.docs) {
          const v = d.data() as Partial<Game>;
          const base = BANK[d.id];
          if (!base && !v.name) continue;
          const x = { ...(base || {}), ...v } as Game;
          S.ours[d.id] = x;
          if (!base) S.custom[d.id] = x;
        }
        applyRanked();
        got.games = true;
        loaded();
      },
      fail('The group’s game list couldn’t load.'),
    );

    onSnapshot(
      collection(g, 'scores'),
      (snap) => {
        S.allScores = readScores(snap.docs.map((d) => d.data()));
        got.scores = true;
        loaded();
      },
      fail('Scores couldn’t load.'),
    );

    // Your personal history (every score you've posted, in any group). Not needed to show the group.
    onSnapshot(
      collection(fs, 'scores', me, 'e'),
      (snap) => {
        S.mine = readScores(snap.docs.map((d) => ({ ...d.data(), uid: me })));
        if (S.live) hooks.changed();
      },
      () => {},
    );
  }

  const uid = () => {
    if (!S.uid) throw new Error('You’re not signed in.');
    return S.uid;
  };

  /** Run `fn` for each group. Only a failure in the group being shown counts; other groups are best effort. */
  const eachGroup = (ids: string[], fn: (gid: string) => Promise<unknown>) =>
    Promise.all(
      ids.map((gid) =>
        fn(gid).catch((err) => {
          if (gid === S.gid) throw err;
          console.warn('Couldn’t update group ' + gid, err);
        }),
      ),
    );
  const quietly = (p: Promise<unknown>) => p.catch((err) => console.warn(err));

  /** Make sure a group has a board for a game. False if it can't (a game another group added). */
  async function ensureGame(gid: string, game: string): Promise<boolean> {
    if (gid === S.gid && S.ours[game]) return true;
    const ref = doc(fs, 'groups', gid, 'games', game);
    if (gid !== S.gid && (await getDoc(ref)).exists()) return true;
    if (!BANK[game]) return false;
    await setDoc(ref, { from: 'bank', addedBy: uid(), at: Date.now() });
    return true;
  }

  /** Your own score, removed from your history and every group. */
  async function removeMine(s: Pick<Score, 'uid' | 'date' | 'game'>) {
    await quietly(deleteDoc(doc(fs, minePath(s))));
    await eachGroup(
      S.groups.map((g) => g.id),
      (gid) => deleteDoc(doc(fs, scorePath(s, gid))),
    );
  }

  /** What goes into a member doc when you join a group: your profile, the day you joined and the code used. */
  const memberDoc = (code: string, since: string) => {
    const m: Record<string, unknown> = { name: mine.name || 'Player', favs: mine.favs || [], at: Date.now(), since, code };
    if (mine.icon) m.icon = mine.icon;
    if (mine.photo) m.photo = mine.photo;
    return m;
  };

  const myGroupIds = () => S.groups.map((g) => g.id);

  /** Show a group: remembered on this device, then the page reloads with it. */
  const showGroup = (gid: string) => {
    localStorage.setItem(CUR_KEY, gid);
    location.href = location.pathname + '#boards';
    location.reload();
  };

  const backend: Backend = {
    async saveScore(d: ScoreDoc, replaces: Score | null) {
      if (d.uid !== S.uid) {
        // The admin fixing someone's score: only this group's copy.
        if (replaces) await deleteDoc(doc(fs, scorePath(replaces)));
        await setDoc(doc(fs, scorePath(d)), d);
        return;
      }
      if (replaces) await removeMine(replaces);
      await quietly(setDoc(doc(fs, minePath(d)), d));
      const targets = copiesFor(d.date, d.game, S.groups, (gid, game) => gid !== S.gid || !!S.ours[game], (game) => !!BANK[game]);
      await eachGroup(targets, async (gid) => {
        if (await ensureGame(gid, d.game)) await setDoc(doc(fs, scorePath(d, gid)), d);
      });
    },
    deleteScore: (s) => (s.uid === S.uid ? removeMine(s) : deleteDoc(doc(fs, scorePath(s)))),
    async setFavs(favs) {
      mine.favs = favs;
      await setDoc(doc(fs, 'players', uid()), { favs, at: Date.now() }, { merge: true });
      await eachGroup(myGroupIds(), (gid) => setDoc(doc(fs, 'groups', gid, 'members', uid()), { favs, at: Date.now() }, { merge: true }));
    },
    async setProfile({ name, icon }) {
      mine = { ...mine, name, icon };
      await setDoc(doc(fs, 'players', uid()), { name, icon, at: Date.now() }, { merge: true });
      await eachGroup(myGroupIds(), (gid) => setDoc(doc(fs, 'groups', gid, 'members', uid()), { name, icon, at: Date.now() }, { merge: true }));
    },
    adoptGame: (id) => setDoc(doc(fs, 'groups', S.gid, 'games', id), { from: 'bank', addedBy: uid(), at: Date.now() }),
    removeGame: (id) => deleteDoc(doc(fs, 'groups', S.gid, 'games', id)),
    addGame: (id, g) => setDoc(doc(fs, 'groups', S.gid, 'games', id), { ...g, addedBy: uid() }),
    setRanked: (ids) => updateDoc(doc(fs, 'groups', S.gid), { ranked: ids }),
    async removeMember(id) {
      // Their scores in this group first, then their place in it.
      const snap = await getDocs(query(collection(fs, 'groups', S.gid, 'scores'), where('uid', '==', id)));
      await pool(snap.docs, 20, (d) => deleteDoc(d.ref));
      await deleteDoc(doc(fs, 'groups', S.gid, 'members', id));
    },
    // Firestore can't store a list of lists, so each week is stored as {g: [gameId]}.
    setWeekly: (w) =>
      updateDoc(doc(fs, 'groups', S.gid), { weekly: w ? { start: w.start, rot: w.rot.map((g) => ({ g })) } : deleteField() }),
    startSeason: (c) => updateDoc(doc(fs, 'groups', S.gid), { season: c.season, past: c.past, ranked: c.ranked }),

    async createGroup(raw) {
      const name = cleanGroupName(raw);
      if (!name) throw new Error('Give your group a name');
      const ref = doc(collection(fs, 'groups'));
      const code = newCode();
      await setDoc(ref, { name, owner: uid(), code, at: Date.now(), ranked: [...DEFAULT_RANKED] });
      await setDoc(doc(ref, 'members', uid()), memberDoc(code, today()));
      await pool(STARTERS, 10, (g) => setDoc(doc(ref, 'games', g), { from: 'bank', addedBy: uid(), at: Date.now() }));
      await setDoc(doc(fs, 'players', uid()), { groups: arrayUnion(ref.id) }, { merge: true });
      showGroup(ref.id);
    },
    async joinGroup(gid, code) {
      const ref = doc(fs, 'groups', gid, 'members', uid());
      let inIt = false;
      try {
        inIt = (await getDoc(ref)).exists();
      } catch {
        /* treat as not in it */
      }
      if (!inIt) {
        try {
          await setDoc(ref, memberDoc(code, today()));
        } catch {
          throw new Error('That invite link didn’t work. It may have been reset: ask for a new one');
        }
      }
      await setDoc(doc(fs, 'players', uid()), { groups: arrayUnion(gid) }, { merge: true });
      showGroup(gid);
    },
    async switchGroup(gid) {
      showGroup(gid);
    },
    async leaveGroup() {
      if (S.isOwner && Object.keys(S.players).some((id) => id !== S.uid))
        throw new Error('You’re this group’s admin, so you can’t leave while other people are in it');
      const gid = S.gid;
      await deleteDoc(doc(fs, 'groups', gid, 'members', uid()));
      await setDoc(doc(fs, 'players', uid()), { groups: arrayRemove(gid) }, { merge: true });
      localStorage.removeItem(CUR_KEY);
      location.href = location.pathname + '#boards';
      location.reload();
    },
    renameGroup: async (raw) => {
      const name = cleanGroupName(raw);
      if (!name) throw new Error('Give your group a name');
      await updateDoc(doc(fs, 'groups', S.gid), { name });
    },
    resetInvite: () => updateDoc(doc(fs, 'groups', S.gid), { code: newCode() }),
    async moveOldHub(name) {
      const skipped = await moveOldHub(fs, uid(), cleanGroupName(name) || 'Our group', memberDoc);
      if (skipped) sessionStorage.setItem(NOTE_KEY, `Moved. ${skipped} old item${skipped === 1 ? '' : 's'} couldn’t be copied (see the browser console).`);
      showGroup('main');
    },
  };

  return {
    backend,
    signOut: () => signOut(auth),
  };
}

/** Scores read from Firestore, keeping only well-formed ones. */
function readScores(docs: unknown[]): Score[] {
  return (docs as ScoreDoc[])
    .filter((s) => s && isStr(s.uid) && isStr(s.game) && isStr(s.date) && typeof s.value === 'number')
    .map((s) => ({ ...s, id: scoreId(s) }));
}

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const strList = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

function readSeason(v: unknown): Season {
  const o = v as Partial<Season> | undefined;
  return o && typeof o.n === 'number' && o.n >= 1 ? { n: o.n, start: isDate(o.start) ? o.start : '' } : { n: 1, start: '' };
}

function readPast(v: unknown): PastSeason | null {
  const o = v as Partial<PastSeason> | undefined;
  if (!o || typeof o.n !== 'number' || !isDate(o.end)) return null;
  return { n: o.n, start: isDate(o.start) ? o.start : '', end: o.end, ranked: strList(o.ranked), champ: typeof o.champ === 'string' ? o.champ : '' };
}

function readWeekly(v: unknown): Weekly | null {
  const o = v as { start?: unknown; rot?: unknown } | undefined;
  if (!o || !isDate(o.start) || !Array.isArray(o.rot)) return null;
  return { start: o.start, rot: o.rot.map((x) => strList((x as { g?: unknown })?.g)) };
}
