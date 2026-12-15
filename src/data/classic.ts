import { collection, deleteDoc, deleteField, doc, getDocs, onSnapshot, query, setDoc, updateDoc, where, type Firestore, type QueryConstraint } from 'firebase/firestore';
import { BANK } from '../core/games';
import type { Game, PastSeason, Player, Score } from '../core/types';
import { applyRanked, minePath, S, scoreId, setLiveMine, setLiveScores } from '../state';
import type { Backend, ScoreDoc } from './backend';
import { readPast, readSeason, readWeekly } from './read';

/*
  Classic mode: the one shared hub everyone uses until the admin turns groups on.
  Same data and behavior as before groups: config/main, games/{id}, players/{uid}, scores/{uid}/e/{date}_{game}.
*/

export interface ClassicHooks {
  loaded(): void;
  failed(why: string): void;
}

/** Load the shared hub and keep it up to date. */
export function watchClassic(fs: Firestore, me: string, hooks: ClassicHooks) {
  const got = { games: false, players: false, config: false };
  const loaded = () => {
    if (S.live || (got.games && got.players && got.config)) hooks.loaded();
  };
  const fail = (why: string) => () => {
    if (!S.live) hooks.failed(why);
  };

  // Each player's scores live in their own collection. Only recent ones are watched (see src/data/history.ts).
  const perPlayer: Record<string, Score[]> = {};
  const subscribed = new Set<string>();
  const watchScores = (id: string) => {
    if (!id || subscribed.has(id)) return;
    subscribed.add(id);
    onSnapshot(
      query(collection(fs, 'scores', id, 'e'), where('date', '>=', S.liveFrom)),
      (snap) => {
        perPlayer[id] = readPlayer(id, snap.docs.map((d) => d.data()));
        setLiveScores(Object.values(perPlayer).flat());
        setLiveMine(perPlayer[me] || []);
        if (S.live) hooks.loaded();
      },
      () => {},
    );
  };
  watchScores(me);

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
        const { groups: _g, ...p } = d.data() as Player & { groups?: unknown };
        S.players[d.id] = p;
        watchScores(d.id);
      }
      got.players = true;
      loaded();
    },
    fail('Players couldn’t load.'),
  );

  onSnapshot(
    doc(fs, 'config', 'main'),
    (snap) => {
      const data = snap.data();
      S.ownerId = typeof data?.owner === 'string' ? data.owner : '';
      S.isOwner = !!S.ownerId && S.ownerId === me;
      S.rankedIds = Array.isArray(data?.ranked) ? data.ranked.filter((x: unknown) => typeof x === 'string') : [];
      S.season = readSeason(data?.season);
      S.weekly = readWeekly(data?.weekly);
      S.past = Array.isArray(data?.past) ? data.past.map(readPast).filter((p: PastSeason | null): p is PastSeason => !!p) : [];
      applyRanked();
      got.config = true;
      loaded();
    },
    fail('Settings couldn’t load.'),
  );
}

/** One player's score docs, checked. */
const readPlayer = (id: string, docs: unknown[]): Score[] =>
  (docs as ScoreDoc[])
    .map((d) => ({ ...d, uid: id }))
    .filter((s) => s.game && s.date && typeof s.value === 'number')
    .map((s) => ({ ...s, id: scoreId(s) }));

/** Date limits for a one-time read of older scores. */
export const dateRange = (since: string, before: string): QueryConstraint[] =>
  since ? [where('date', '>=', since), where('date', '<', before)] : [where('date', '<', before)];

const notYet = () => Promise.reject(new Error('Groups aren’t turned on yet'));

/** Writes for the shared hub. */
export function classicBackend(fs: Firestore, uid: () => string): Backend {
  const path = (s: Pick<Score, 'uid' | 'date' | 'game'>) => doc(fs, minePath(s));
  return {
    async saveScore(d, replaces) {
      if (replaces) await deleteDoc(path(replaces));
      await setDoc(path(d), d);
    },
    deleteScore: (s) => deleteDoc(path(s)),
    setFavs: (favs) => setDoc(doc(fs, 'players', uid()), { favs, at: Date.now() }, { merge: true }),
    setProfile: ({ name, icon }) => setDoc(doc(fs, 'players', uid()), { name, icon, at: Date.now() }, { merge: true }),
    adoptGame: (id) => setDoc(doc(fs, 'games', id), { from: 'bank', addedBy: uid(), at: Date.now() }),
    removeGame: (id) => deleteDoc(doc(fs, 'games', id)),
    addGame: (id, g) => setDoc(doc(fs, 'games', id), { ...g, addedBy: uid() }),
    setRanked: (ids) => updateDoc(doc(fs, 'config', 'main'), { ranked: ids }),
    async removeMember(id) {
      // Delete the player: their scores, then their profile.
      const snap = await getDocs(collection(fs, 'scores', id, 'e'));
      for (const d of snap.docs) await deleteDoc(d.ref);
      await deleteDoc(doc(fs, 'players', id));
    },
    // Firestore can't store a list of lists, so each week is stored as {g: [gameId]}.
    setWeekly: (w) =>
      updateDoc(doc(fs, 'config', 'main'), { weekly: w ? { start: w.start, rot: w.rot.map((g) => ({ g })) } : deleteField() }),
    startSeason: (c) => updateDoc(doc(fs, 'config', 'main'), { season: c.season, past: c.past, ranked: c.ranked }),
    async loadOld(since, before) {
      const ids = [...new Set([uid(), ...Object.keys(S.players)])];
      const each = await Promise.all(
        ids.map(async (id) => readPlayer(id, (await getDocs(query(collection(fs, 'scores', id, 'e'), ...dateRange(since, before)))).docs.map((d) => d.data()))),
      );
      const scores = each.flat();
      return { scores, mine: scores.filter((s) => s.uid === uid()) };
    },
    createGroup: notYet,
    joinGroup: notYet,
    switchGroup: notYet,
    leaveGroup: notYet,
    renameGroup: notYet,
    setCode: notYet,
    loadEveryone: notYet,
    addMember: notYet,
    addByEmail: notYet,
    cancelInvite: notYet,
    moveOldHub: notYet,
  };
}
