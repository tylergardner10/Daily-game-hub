import { initializeApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut, type User } from 'firebase/auth';
import { arrayRemove, arrayUnion, collection, deleteDoc, deleteField, doc, getDoc, getDocs, getFirestore, onSnapshot, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { today } from '../core/dates';
import { liveStart } from './history';
import { withRetry } from '../core/retry';
import { BANK, DEFAULT_RANKED, STARTERS } from '../core/games';
import { cleanGroupName, codeProblem, copiesFor, emailProblem, normalizeCode, normalizeEmail, type GroupRef } from '../core/groups';
import type { Game, PastSeason, Player, Score } from '../core/types';
import { applyRanked, minePath, S, scoreId, scorePath, setLiveMine, setLiveScores } from '../state';
import type { Backend, ScoreDoc } from './backend';
import { classicBackend, dateRange, watchClassic } from './classic';
import { moveOldHub, pool } from './migrate';
import { readPast, readSeason, readWeekly } from './read';

export interface FirebaseHooks {
  /** Nobody is signed in: show the sign-in screen. */
  signedOut(): void;
  /** Someone signed in; data is loading. */
  signedIn(user: User): void;
  /** Groups are on, and the signed-in player isn't in one yet: offer to join with a code (or make a group). */
  noGroup(): void;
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

const codeOf = (err: unknown) => (err as { code?: string })?.code || (err as Error)?.message || 'unknown error';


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
  /** 'classic' until groups are turned on (or you're in a group). */
  let mode: 'groups' | 'classic' = 'groups';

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
    S.liveFrom = liveStart();

    // Your private profile. Make sure it has a name.
    const meRef = doc(fs, 'players', u.uid);
    let listed: string[] = [];
    try {
      const cur = await withRetry(() => getDoc(meRef));
      const d = (cur.exists() ? cur.data() : {}) as Player & { groups?: unknown };
      listed = Array.isArray(d.groups) ? d.groups.filter(isStr) : [];
      mine = { name: d.name, favs: Array.isArray(d.favs) ? d.favs.filter(isStr) : [], icon: d.icon, photo: d.photo };
      if (!mine.name) {
        mine.name = (u.displayName || 'Player').slice(0, 30);
        await withRetry(() => setDoc(meRef, { name: mine.name, favs: mine.favs, at: Date.now() }, { merge: true }));
      }
    } catch (err) {
      console.warn('Profile load failed', err);
      hooks.failed(`Your profile couldn’t load (${codeOf(err)}). Check your connection and tap Try again.`);
      return;
    }
    // Keep the Google photo current for the profile icon. Separate writes, so they can never block sign-in.
    const photo = u.photoURL && /^https:\/\//.test(u.photoURL) && u.photoURL.length <= 500 ? u.photoURL : '';
    const newPhoto = !!photo && photo !== mine.photo;
    if (newPhoto) {
      mine.photo = photo;
      setDoc(meRef, { photo }, { merge: true }).catch(() => {});
    }

    // Groups an admin put you in since you last opened the site.
    const added = await takeAdds(u.uid, u.emailVerified && u.email ? normalizeEmail(u.email) : '');
    if (added.length) hooks.notice(`You’ve been added to ${added.map((a) => a.name).join(' and ')}.`);

    // Which groups you're in: the ones on your list, the ones you were just added to, plus 'main' (where the original hub moved).
    const found = (
      await Promise.all(
        [...new Set([...listed, ...added.map((a) => a.gid), 'main'])].map(async (gid): Promise<GroupRef | null> => {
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

    if (!found.length) {
      // Not in a group. Until the admin turns groups on, everyone uses the one shared hub (classic mode).
      // Once groups are on, the shared hub can only be read by the people moved into 'main'.
      let classic = false;
      try {
        const c = await getDoc(doc(fs, 'config', 'main'));
        classic = true;
        if (c.data()?.owner === u.uid) S.oldHub = 'move';
      } catch {
        /* groups are on and you're not in one */
      }
      if (!classic) {
        hooks.noGroup();
        return;
      }
      mode = 'classic';
      watchClassic(fs, u.uid, {
        loaded: () => {
          if (S.live) hooks.changed();
          else {
            S.live = true;
            hooks.ready();
          }
        },
        failed: hooks.failed,
      });
      return;
    }

    // The original admin can add anyone who has signed in to groups he runs,
    // and copy anything still missing from the shared hub into 'main'.
    try {
      S.siteOwner = (await getDoc(doc(fs, 'config', 'main'))).data()?.owner === u.uid;
      if (S.siteOwner && ids.includes('main')) S.oldHub = 'copy';
    } catch {
      /* not the original admin */
    }

    const stored = localStorage.getItem(CUR_KEY) || '';
    const gid = ids.includes(stored) ? stored : ids.includes('main') ? 'main' : ids[0];
    S.gid = gid;
    watchGroup(gid, u.uid);
  });

  /**
   * Notes saying an admin added you to a group (adds/{you}/g, by user id or by Google email). Someone added by
   * email isn't in the group yet, so their page puts them in it. Each note is removed once it's done.
   */
  async function takeAdds(me: string, email: string): Promise<{ gid: string; name: string }[]> {
    const out: { gid: string; name: string }[] = [];
    for (const key of email ? [me, email] : [me]) {
      let notes;
      try {
        notes = (await getDocs(collection(fs, 'adds', key, 'g'))).docs;
      } catch {
        continue;
      }
      for (const n of notes) {
        const gid = n.id;
        try {
          if (key === email) {
            const ref = doc(fs, 'groups', gid, 'members', me);
            if (!(await getDoc(ref)).exists()) await setDoc(ref, memberDoc('', today()));
            await quietly(deleteDoc(doc(fs, 'groups', gid, 'invites', email)));
          }
          out.push({ gid, name: String(n.data().name || 'a group') });
        } catch (err) {
          // The invite was taken back: drop the note. Anything else: try again next time.
          if ((err as { code?: string })?.code !== 'permission-denied') continue;
        }
        await quietly(deleteDoc(n.ref));
      }
    }
    return out;
  }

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

    // The admin's list of people added by email who haven't signed in yet.
    let invites = false;
    const watchInvites = () => {
      if (invites) return;
      invites = true;
      onSnapshot(
        collection(g, 'invites'),
        (snap) => {
          S.invites = snap.docs.map((d) => d.id).sort();
          if (S.live) hooks.changed();
        },
        () => {},
      );
    };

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
        if (S.isOwner) watchInvites();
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

    // Only recent scores are watched; older ones load when a screen needs them (see src/data/history.ts).
    onSnapshot(
      query(collection(g, 'scores'), where('date', '>=', S.liveFrom)),
      (snap) => {
        setLiveScores(readScores(snap.docs.map((d) => d.data())));
        got.scores = true;
        loaded();
      },
      fail('Scores couldn’t load.'),
    );

    // Your personal history (every score you've posted, in any group). Not needed to show the group.
    onSnapshot(
      query(collection(fs, 'scores', me, 'e'), where('date', '>=', S.liveFrom)),
      (snap) => {
        setLiveMine(readScores(snap.docs.map((d) => ({ ...d.data(), uid: me }))));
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

  /** Write a group and its code together, so a code that's taken fails the whole thing. */
  const codeOk = (raw: string) => {
    const code = normalizeCode(raw), why = codeProblem(code);
    if (why) throw new Error(why.replace(/\.$/, ''));
    return code;
  };
  const takenMsg = (err: unknown) =>
    (err as { code?: string })?.code === 'permission-denied' ? new Error('That code is already taken. Pick another') : (err as Error);

  const groupsBackend: Backend = {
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
      await quietly(deleteDoc(doc(fs, 'adds', id, 'g', S.gid)));
    },
    async loadEveryone() {
      const snap = await getDocs(collection(fs, 'players'));
      const all: Record<string, Player> = {};
      for (const d of snap.docs) {
        const p = d.data();
        all[d.id] = {
          name: isStr(p.name) && p.name.trim() ? p.name.slice(0, 30) : 'Player',
          favs: Array.isArray(p.favs) ? p.favs.filter(isStr).slice(0, 100) : [],
          icon: isStr(p.icon) && p.icon && p.icon.length <= 16 ? p.icon : undefined,
          photo: isStr(p.photo) && /^https:\/\//.test(p.photo) && p.photo.length <= 500 ? p.photo : undefined,
        };
      }
      S.everyone = all;
    },
    async addMember(id) {
      const p = S.everyone?.[id];
      if (!p) throw new Error('That person couldn’t be found');
      const m: Record<string, unknown> = { name: p.name || 'Player', favs: p.favs || [], at: Date.now(), since: today(), code: '' };
      if (p.icon) m.icon = p.icon;
      if (p.photo) m.photo = p.photo;
      const b = writeBatch(fs);
      b.set(doc(fs, 'groups', S.gid, 'members', id), m);
      b.set(doc(fs, 'adds', id, 'g', S.gid), { by: uid(), at: Date.now(), name: S.groupName });
      await b.commit();
    },
    async addByEmail(raw) {
      const email = normalizeEmail(raw), why = emailProblem(email);
      if (why) throw new Error(why.replace(/\.$/, ''));
      if (S.invites.includes(email)) throw new Error('That email is already added. They’ll be in the group when they sign in');
      const note = { by: uid(), at: Date.now(), name: S.groupName };
      const b = writeBatch(fs);
      b.set(doc(fs, 'groups', S.gid, 'invites', email), note);
      b.set(doc(fs, 'adds', email, 'g', S.gid), note);
      await b.commit();
    },
    async cancelInvite(email) {
      const b = writeBatch(fs);
      b.delete(doc(fs, 'groups', S.gid, 'invites', email));
      b.delete(doc(fs, 'adds', email, 'g', S.gid));
      await b.commit();
    },
    // Firestore can't store a list of lists, so each week is stored as {g: [gameId]}.
    setWeekly: (w) =>
      updateDoc(doc(fs, 'groups', S.gid), { weekly: w ? { start: w.start, rot: w.rot.map((g) => ({ g })) } : deleteField() }),
    startSeason: (c) => updateDoc(doc(fs, 'groups', S.gid), { season: c.season, past: c.past, ranked: c.ranked }),
    async loadOld(since, before) {
      const [g, m] = await Promise.all([
        getDocs(query(collection(fs, 'groups', S.gid, 'scores'), ...dateRange(since, before))),
        getDocs(query(collection(fs, 'scores', uid(), 'e'), ...dateRange(since, before))),
      ]);
      return { scores: readScores(g.docs.map((d) => d.data())), mine: readScores(m.docs.map((d) => ({ ...d.data(), uid: uid() }))) };
    },

    async createGroup(raw, rawCode) {
      const name = cleanGroupName(raw);
      if (!name) throw new Error('Give your group a name');
      const code = codeOk(rawCode);
      const ref = doc(collection(fs, 'groups'));
      const b = writeBatch(fs);
      b.set(ref, { name, owner: uid(), code, at: Date.now(), ranked: [...DEFAULT_RANKED] });
      b.set(doc(fs, 'codes', code), { g: ref.id });
      await b.commit().catch((err) => {
        throw takenMsg(err);
      });
      await setDoc(doc(ref, 'members', uid()), memberDoc(code, today()));
      await pool(STARTERS, 10, (g) => setDoc(doc(ref, 'games', g), { from: 'bank', addedBy: uid(), at: Date.now() }));
      await setDoc(doc(fs, 'players', uid()), { groups: arrayUnion(ref.id) }, { merge: true });
      showGroup(ref.id);
    },
    async joinGroup(raw) {
      const code = normalizeCode(raw);
      const found = code ? await getDoc(doc(fs, 'codes', code)).catch(() => null) : null;
      const gid = found?.data()?.g;
      if (typeof gid !== 'string') throw new Error('No group has that code. Check it with whoever sent it');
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
          throw new Error('That code didn’t work. It may have just been changed: ask for the new one');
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
    async setCode(raw) {
      const code = codeOk(raw), old = S.code;
      if (code === old) return;
      const b = writeBatch(fs);
      b.update(doc(fs, 'groups', S.gid), { code });
      b.set(doc(fs, 'codes', code), { g: S.gid });
      if (old) b.delete(doc(fs, 'codes', old));
      await b.commit().catch((err) => {
        throw takenMsg(err);
      });
    },
    async moveOldHub(name, rawCode) {
      const code = codeOk(rawCode);
      const skipped = await moveOldHub(fs, uid(), cleanGroupName(name) || 'Our group', code, memberDoc).catch((err) => {
        throw takenMsg(err);
      });
      if (skipped) sessionStorage.setItem(NOTE_KEY, `Moved. ${skipped} old item${skipped === 1 ? '' : 's'} couldn’t be copied (see the browser console).`);
      showGroup('main');
    },
  };

  // Classic mode writes the shared hub; groups mode writes the group. Moving the hub works from classic mode.
  const classicB = classicBackend(fs, uid);
  const backend = Object.fromEntries(
    (Object.keys(groupsBackend) as (keyof Backend)[]).map((k) => [
      k,
      (...a: unknown[]) => ((mode === 'classic' && k !== 'moveOldHub' ? classicB : groupsBackend)[k] as (...x: unknown[]) => Promise<void>)(...a),
    ]),
  ) as unknown as Backend;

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

