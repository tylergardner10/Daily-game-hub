import { initializeApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut, type User } from 'firebase/auth';
import { collection, deleteDoc, deleteField, doc, getDoc, getDocs, getFirestore, onSnapshot, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { DEFAULT_RANKED, BANK, STARTERS } from '../core/games';
import type { Game, PastSeason, Player, Score, Season } from '../core/types';
import type { Weekly } from '../core/weeks';
import { applyRanked, S, scoreId, scorePath } from '../state';
import type { Backend, ScoreDoc } from './backend';

export interface FirebaseHooks {
  /** Nobody is signed in: show the sign-in screen. */
  signedOut(): void;
  /** Someone signed in; data is loading. */
  signedIn(user: User): void;
  /** No admin yet: offer "Make me the admin". */
  noAdmin(claim: () => Promise<void>): void;
  /** Games, players and settings have all loaded for the first time. */
  ready(): void;
  /** Something changed after the first load. */
  changed(): void;
  /** Loading failed before the first load finished. */
  failed(why: string): void;
}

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

    // Make sure this player has a name.
    const me = doc(fs, 'players', u.uid);
    try {
      const cur = await getDoc(me);
      if (!cur.exists() || !cur.data().name)
        await setDoc(me, { name: (u.displayName || 'Player').slice(0, 30), favs: cur.exists() ? cur.data().favs || [] : [], at: Date.now() });
    } catch {
      /* the players snapshot below will report problems */
    }
    // Keep the Google photo current for the profile icon. A separate write, so it can never block sign-in.
    const photo = u.photoURL && /^https:\/\//.test(u.photoURL) && u.photoURL.length <= 500 ? u.photoURL : '';
    if (photo) setDoc(me, { photo }, { merge: true }).catch(() => {});

    const got = { games: false, players: false, config: false };
    const loaded = () => {
      if (S.live) hooks.changed();
      else if (got.games && got.players && got.config) {
        S.live = true;
        hooks.ready();
      }
    };
    const fail = (why: string) => () => {
      if (!S.live) hooks.failed(why);
    };

    // Each player's scores live in their own collection.
    const perPlayer: Record<string, Score[]> = {};
    const subscribed = new Set<string>();
    const watchScores = (id: string) => {
      if (!id || subscribed.has(id)) return;
      subscribed.add(id);
      onSnapshot(
        collection(fs, 'scores', id, 'e'),
        (snap) => {
          perPlayer[id] = snap.docs
            .map((d) => ({ ...(d.data() as ScoreDoc), uid: id }))
            .filter((s) => s.game && s.date && typeof s.value === 'number')
            .map((s) => ({ ...s, id: scoreId(s) }));
          S.allScores = Object.values(perPlayer).flat();
          if (S.live) hooks.changed();
        },
        () => {},
      );
    };
    watchScores(u.uid);

    onSnapshot(
      collection(fs, 'games'),
      (snap) => {
        S.ours = {};
        S.custom = {};
        for (const d of snap.docs) {
          const v = d.data() as Partial<Game>;
          const base = BANK[d.id];
          if (!base && !v.name) continue;
          const g = { ...(base || {}), ...v } as Game;
          S.ours[d.id] = g;
          if (!base) S.custom[d.id] = g;
        }
        applyRanked();
        got.games = true;
        loaded();
      },
      fail('The shared game list couldn’t load.'),
    );

    onSnapshot(
      collection(fs, 'players'),
      (snap) => {
        S.players = {};
        for (const d of snap.docs) {
          S.players[d.id] = d.data() as Player;
          watchScores(d.id);
        }
        got.players = true;
        loaded();
      },
      fail('Players couldn’t load.'),
    );

    let claimOffered = false;
    onSnapshot(
      doc(fs, 'config', 'main'),
      (snap) => {
        const data = snap.data();
        S.ownerId = typeof data?.owner === 'string' ? data.owner : '';
        S.isOwner = !!S.ownerId && S.ownerId === u.uid;
        S.rankedIds = Array.isArray(data?.ranked) ? data.ranked.filter((x: unknown) => typeof x === 'string') : [];
        S.season = readSeason(data?.season);
        S.weekly = readWeekly(data?.weekly);
        S.past = Array.isArray(data?.past) ? data.past.map(readPast).filter((p: PastSeason | null): p is PastSeason => !!p) : [];
        applyRanked();
        if (!snap.exists() && !claimOffered) {
          claimOffered = true;
          hooks.noAdmin(async () => {
            await setDoc(doc(fs, 'config', 'main'), { owner: u.uid, ranked: DEFAULT_RANKED });
            for (const g of STARTERS) await setDoc(doc(fs, 'games', g), { from: 'bank', addedBy: u.uid, at: Date.now() });
          });
        }
        got.config = true;
        loaded();
      },
      fail('Settings couldn’t load.'),
    );
  });

  const uid = () => {
    if (!S.uid) throw new Error('You’re not signed in.');
    return S.uid;
  };

  const backend: Backend = {
    async saveScore(d: ScoreDoc, replaces: Score | null) {
      if (replaces) await deleteDoc(doc(fs, scorePath(replaces)));
      await setDoc(doc(fs, scorePath(d)), d);
    },
    deleteScore: (s) => deleteDoc(doc(fs, scorePath(s))),
    setFavs: (favs) => setDoc(doc(fs, 'players', uid()), { favs, at: Date.now() }, { merge: true }),
    setProfile: ({ name, icon }) => setDoc(doc(fs, 'players', uid()), { name, icon, at: Date.now() }, { merge: true }),
    adoptGame: (id) => setDoc(doc(fs, 'games', id), { from: 'bank', addedBy: uid(), at: Date.now() }),
    removeGame: (id) => deleteDoc(doc(fs, 'games', id)),
    addGame: (id, g) => setDoc(doc(fs, 'games', id), { ...g, addedBy: uid() }),
    setRanked: (ids) => updateDoc(doc(fs, 'config', 'main'), { ranked: ids }),
    async deletePlayer(id) {
      // Scores first (in batches; Firestore allows 500 writes per batch), then the profile.
      const snap = await getDocs(collection(fs, 'scores', id, 'e'));
      for (let i = 0; i < snap.docs.length; i += 400) {
        const b = writeBatch(fs);
        for (const d of snap.docs.slice(i, i + 400)) b.delete(d.ref);
        await b.commit();
      }
      await deleteDoc(doc(fs, 'players', id));
    },
    // Firestore can't store a list of lists, so each week is stored as {g: [gameId]}.
    setWeekly: (w) =>
      updateDoc(doc(fs, 'config', 'main'), { weekly: w ? { start: w.start, rot: w.rot.map((g) => ({ g })) } : deleteField() }),
    startSeason: (c) => updateDoc(doc(fs, 'config', 'main'), { season: c.season, past: c.past, ranked: c.ranked }),
  };

  return {
    backend,
    signOut: () => signOut(auth),
  };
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
