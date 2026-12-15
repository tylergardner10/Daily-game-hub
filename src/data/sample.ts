import { daysAgo, today } from '../core/dates';
import { BANK, DEFAULT_RANKED, STARTERS } from '../core/games';
import { addDays, mondayOf } from '../core/weeks';
import type { Score } from '../core/types';
import { cleanGroupName, codeProblem, emailProblem, normalizeCode, normalizeEmail } from '../core/groups';
import { applyRanked, S, scoreId, scorePath } from '../state';
import type { Backend } from './backend';

/* Example data, used on Netlify test copies, with ?demo, or when Firebase can't load. Nothing is saved. */

const SAMPLE_NAMES: Record<string, string> = { a: 'Sam (example)', b: 'Jordan (example)', c: 'Riley (example)' };

function sampleScores(): Score[] {
  const t = today(), y = daysAgo(1), r: Score[] = [];
  const add = (uid: string, game: string, date: string, value: number) => r.push({ id: scoreId({ uid, game, date }), uid, game, date, value });
  const d3 = daysAgo(3), d4 = daysAgo(4);
  add('a', 'dailytens', t, 8); add('b', 'dailytens', t, 6); add('c', 'dailytens', t, 8);
  add('a', 'timeguessr', t, 38450); add('b', 'timeguessr', t, 41210); add('c', 'timeguessr', t, 29870);
  add('a', 'globle', y, 6); add('b', 'globle', y, 4); add('c', 'globle', y, 9);
  add('a', 'maptap', y, 812); add('c', 'maptap', y, 905);
  // Season 1 (finished)
  add('a', 'whentaken', d3, 640); add('b', 'whentaken', d3, 720); add('c', 'whentaken', d3, 580);
  add('a', 'dailytens', d4, 7); add('b', 'dailytens', d4, 8); add('c', 'dailytens', d4, 6);
  add('a', 'costcodle', t, 3); add('b', 'costcodle', t, 2); add('c', 'costcodle', t, 7);
  add('a', 'krillion', t, 1840); add('b', 'krillion', t, 2210);
  add('b', 'perceptle', t, 87); add('c', 'perceptle', t, 91);
  add('a', 'whentaken', y, 712); add('b', 'whentaken', y, 655); add('c', 'weddle', y, 4); add('a', 'weddle', y, 5);
  add('a', 'dailytens', y, 9); add('b', 'dailytens', y, 7); add('c', 'costcodle', y, 2); add('a', 'costcodle', y, 4);
  return r;
}

/**
 * Fill the page with example players and scores. You play as Sam.
 * `groups`: show groups turned on (two example groups). Otherwise it looks like the site before groups,
 * with the "Turn on groups" card on the profile page.
 */
export function loadSample(groups = false) {
  S.ours = {};
  for (const id of STARTERS) S.ours[id] = { ...BANK[id] };
  S.custom = {};
  S.isOwner = true;
  S.ownerId = 'a';
  S.uid = 'a';
  if (groups) {
    S.gid = 'demo';
    S.groupName = 'Sam’s friends (example)';
    S.code = 'SAMSCREW';
    S.groups = [
      { id: 'demo', name: S.groupName, since: '' },
      { id: 'demo2', name: 'Work puzzlers (example)', since: daysAgo(5) },
    ];
    // You're the site owner here, so you can add anyone who has signed in.
    S.siteOwner = true;
    S.invites = ['casey.example@gmail.com'];
  } else S.oldHub = 'move';
  S.rankedIds = [...DEFAULT_RANKED];
  S.season = { n: 2, start: daysAgo(2) };
  S.past = [{ n: 1, start: '', end: daysAgo(3), ranked: ['dailytens', 'perceptle', 'maptap', 'whentaken'], champ: 'b' }];
  // Weekly Ranked started last Monday-but-one, so there is one finished week to show.
  S.weekly = { start: addDays(mondayOf(today()), -7), rot: [[...DEFAULT_RANKED], ['dailytens', 'timeguessr', 'globle', 'costcodle', 'krillion'], [], [], []] };
  applyRanked();
  S.allScores = sampleScores();
  // Your history includes a few scores from before this example group existed.
  S.mine = [
    ...S.allScores.filter((s) => s.uid === 'a'),
    ...[12, 13, 20].map((n, i) => ({ id: '', uid: 'a', game: 'globle', date: daysAgo(n), value: 5 + i })),
  ].map((s) => ({ ...s, id: scoreId(s) }));
  S.sampleNames = { ...SAMPLE_NAMES };
  S.players = { a: { favs: ['costcodle'], icon: '🦊', since: '' }, b: { favs: ['costcodle'], icon: '🦉', since: '' }, c: { favs: ['krillion'], since: groups ? daysAgo(3) : '' } };
}

const exampleOnly = () => Promise.reject(new Error('This is example data, so groups can’t be turned on, made, joined or switched here'));

/** Changes made with example data stay on this screen. */
export function localBackend(rerender: () => void): Backend {
  const done = () => {
    rerender();
    return Promise.resolve();
  };
  return {
    saveScore(doc, replaces) {
      const id = scoreId(doc);
      const keep = (s: Score) => s.id !== id && (!replaces || scorePath(s) !== scorePath(replaces));
      S.allScores = S.allScores.filter(keep);
      S.allScores.push({ id, ...doc });
      if (doc.uid === S.uid) S.mine = [...S.mine.filter(keep), { id, ...doc }];
      return done();
    },
    deleteScore(x) {
      S.allScores = S.allScores.filter((s) => s.id !== x.id);
      if (x.uid === S.uid) S.mine = S.mine.filter((s) => s.id !== x.id);
      return done();
    },
    setProfile({ name, icon }) {
      S.players[S.uid] = { ...S.players[S.uid], name, icon };
      return done();
    },
    setFavs(favs) {
      S.players[S.uid] = { ...S.players[S.uid], favs };
      return done();
    },
    adoptGame(id) {
      S.ours[id] = { ...BANK[id], from: 'bank', ranked: false };
      return done();
    },
    removeGame(id) {
      delete S.ours[id];
      return done();
    },
    addGame(id, g) {
      S.ours[id] = g;
      S.custom[id] = g;
      return done();
    },
    setRanked(ids) {
      S.rankedIds = ids;
      applyRanked();
      return done();
    },
    removeMember(id) {
      S.allScores = S.allScores.filter((s) => s.uid !== id);
      delete S.players[id];
      delete S.sampleNames[id];
      return done();
    },
    loadEveryone() {
      S.everyone = {
        ...Object.fromEntries(Object.keys(S.players).map((id) => [id, { name: S.sampleNames[id] }])),
        d: { name: 'Morgan (example)', icon: '🐙' },
        e: { name: 'Alex (example)' },
        f: { name: 'Priya (example)', icon: '🌵' },
      };
      return done();
    },
    addMember(id) {
      const p = S.everyone?.[id];
      if (!p) return Promise.reject(new Error('That person couldn’t be found'));
      S.sampleNames[id] = p.name || 'Player';
      S.players[id] = { icon: p.icon, favs: [], since: today() };
      return done();
    },
    addByEmail(raw) {
      const email = normalizeEmail(raw), why = emailProblem(email);
      if (why) return Promise.reject(new Error(why.replace(/\.$/, '')));
      if (S.invites.includes(email)) return Promise.reject(new Error('That email is already added. They’ll be in the group when they sign in'));
      S.invites = [...S.invites, email].sort();
      return done();
    },
    cancelInvite(email) {
      S.invites = S.invites.filter((e) => e !== email);
      return done();
    },
    createGroup: exampleOnly,
    joinGroup: exampleOnly,
    switchGroup: exampleOnly,
    leaveGroup: exampleOnly,
    moveOldHub: exampleOnly,
    renameGroup(raw) {
      const name = cleanGroupName(raw);
      if (!name) return Promise.reject(new Error('Give your group a name'));
      S.groupName = name;
      S.groups = S.groups.map((g) => (g.id === S.gid ? { ...g, name } : g));
      return done();
    },
    setCode(raw) {
      const code = normalizeCode(raw), why = codeProblem(code);
      if (why) return Promise.reject(new Error(why.replace(/\.$/, '')));
      S.code = code;
      return done();
    },
    setWeekly(w) {
      S.weekly = w;
      for (const id of w?.rot.flat() || []) if (!S.ours[id]) S.ours[id] = { ...BANK[id], from: 'bank' };
      applyRanked();
      return done();
    },
    loadOld: () => Promise.resolve({ scores: [], mine: [] }),
    startSeason(c) {
      S.season = c.season;
      S.past = c.past;
      S.rankedIds = c.ranked;
      for (const id of c.ranked) if (!S.ours[id]) S.ours[id] = { ...BANK[id], from: 'bank' };
      applyRanked();
      return done();
    },
  };
}
