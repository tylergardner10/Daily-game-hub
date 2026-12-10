import { daysAgo, today } from '../core/dates';
import { BANK, STARTERS } from '../core/games';
import type { Score } from '../core/types';
import { applyRanked, S, scoreId, scorePath } from '../state';
import type { Backend } from './backend';

/* Example data, used on Netlify test copies, with ?demo, or when Firebase can't load. Nothing is saved. */

const SAMPLE_NAMES: Record<string, string> = { a: 'Sam (example)', b: 'Jordan (example)', c: 'Riley (example)' };

function sampleScores(): Score[] {
  const t = today(), y = daysAgo(1), r: Score[] = [];
  const add = (uid: string, game: string, date: string, value: number) => r.push({ id: scoreId({ uid, game, date }), uid, game, date, value });
  add('a', 'dailytens', t, 8); add('b', 'dailytens', t, 6); add('c', 'dailytens', t, 8);
  add('a', 'costcodle', t, 3); add('b', 'costcodle', t, 2); add('c', 'costcodle', t, 7);
  add('a', 'krillion', t, 1840); add('b', 'krillion', t, 2210);
  add('b', 'perceptle', t, 87); add('c', 'perceptle', t, 91);
  add('a', 'whentaken', y, 712); add('b', 'whentaken', y, 655); add('c', 'weddle', y, 4); add('a', 'weddle', y, 5);
  add('a', 'dailytens', y, 9); add('b', 'dailytens', y, 7); add('c', 'costcodle', y, 2); add('a', 'costcodle', y, 4);
  return r;
}

/** Fill the page with example players and scores. You play as Sam. */
export function loadSample() {
  S.ours = {};
  for (const id of STARTERS) S.ours[id] = { ...BANK[id] };
  S.custom = {};
  S.isOwner = true;
  S.ownerId = 'a';
  S.uid = 'a';
  S.rankedIds = ['dailytens', 'costcodle', 'krillion', 'perceptle'];
  applyRanked();
  S.allScores = sampleScores();
  S.sampleNames = { ...SAMPLE_NAMES };
  S.players = { a: { favs: ['costcodle'] }, b: { favs: ['costcodle'] }, c: { favs: ['krillion'] } };
}

/** Changes made with example data stay on this screen. */
export function localBackend(rerender: () => void): Backend {
  const done = () => {
    rerender();
    return Promise.resolve();
  };
  return {
    saveScore(doc, replaces) {
      const id = scoreId(doc);
      S.allScores = S.allScores.filter((s) => s.id !== id && (!replaces || scorePath(s) !== scorePath(replaces)));
      S.allScores.push({ id, ...doc });
      return done();
    },
    deleteScore(x) {
      S.allScores = S.allScores.filter((s) => s.id !== x.id);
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
  };
}
