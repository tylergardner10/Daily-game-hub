/*
  Security rules tests. Run with `npm run test:rules` (needs Java for the Firestore emulator).
*/
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;

const ADMIN = 'admin', ALICE = 'alice', BOB = 'bob';

/** A local YYYY-MM-DD n days before now (UTC-based, which is what the rules compare against). */
const day = (n: number) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

const score = (uid: string, game: string, date: string, value: number) => ({ uid, game, date, value, raw: '', at: Date.now() });
const path = (uid: string, game: string, date: string) => `scores/${uid}/e/${date}_${game}`;

const as = (uid: string | null) => (uid ? env.authenticatedContext(uid).firestore() : env.unauthenticatedContext().firestore());

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-daily-games-hub',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});

afterAll(() => env?.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'config/main'), { owner: ADMIN, ranked: ['wordle'] });
    await setDoc(doc(db, 'games/wordle'), { from: 'bank', at: 1 });
    await setDoc(doc(db, 'players/' + ALICE), { name: 'Alice', favs: [], at: 1 });
    await setDoc(doc(db, path(ALICE, 'wordle', day(0))), score(ALICE, 'wordle', day(0), 4));
    await setDoc(doc(db, path(ALICE, 'wordle', day(10))), score(ALICE, 'wordle', day(10), 3));
  });
});

describe('reading', () => {
  it('needs sign-in', async () => {
    await assertFails(getDoc(doc(as(null), 'games/wordle')));
    await assertSucceeds(getDoc(doc(as(BOB), 'games/wordle')));
    await assertSucceeds(getDoc(doc(as(BOB), path(ALICE, 'wordle', day(0)))));
  });
});

describe('scores', () => {
  it('lets you post your own score for today or yesterday', async () => {
    await assertSucceeds(setDoc(doc(as(BOB), path(BOB, 'wordle', day(0))), score(BOB, 'wordle', day(0), 3)));
    await assertSucceeds(setDoc(doc(as(BOB), path(BOB, 'wordle', day(1))), score(BOB, 'wordle', day(1), 3)));
  });

  it('refuses old and far-future dates', async () => {
    await assertFails(setDoc(doc(as(BOB), path(BOB, 'wordle', day(5))), score(BOB, 'wordle', day(5), 3)));
    await assertFails(setDoc(doc(as(BOB), path(BOB, 'wordle', day(-3))), score(BOB, 'wordle', day(-3), 3)));
  });

  it('refuses posting for someone else', async () => {
    await assertFails(setDoc(doc(as(BOB), path(ALICE, 'wordle', day(1))), score(ALICE, 'wordle', day(1), 1)));
  });

  it('refuses badly shaped scores', async () => {
    const db = as(BOB), p = path(BOB, 'wordle', day(0));
    await assertFails(setDoc(doc(db, p), { ...score(BOB, 'wordle', day(0), 3), value: '3' }));
    await assertFails(setDoc(doc(db, p), { ...score(BOB, 'wordle', day(0), 3), value: -1 }));
    await assertFails(setDoc(doc(db, p), { ...score(BOB, 'wordle', day(0), 3), value: 1e9 }));
    await assertFails(setDoc(doc(db, p), { ...score(BOB, 'wordle', day(0), 3), extra: true }));
    await assertFails(setDoc(doc(db, p), { ...score(BOB, 'wordle', day(0), 3), raw: 'x'.repeat(501) }));
    // The document id must match the date and game inside it.
    await assertFails(setDoc(doc(db, path(BOB, 'costcodle', day(0))), score(BOB, 'wordle', day(0), 3)));
  });

  it('lets you change or delete your own score only while the day is open', async () => {
    const db = as(ALICE);
    await assertSucceeds(updateDoc(doc(db, path(ALICE, 'wordle', day(0))), { value: 2 }));
    await assertFails(updateDoc(doc(db, path(ALICE, 'wordle', day(10))), { value: 1 }));
    await assertFails(deleteDoc(doc(db, path(ALICE, 'wordle', day(10)))));
    await assertSucceeds(deleteDoc(doc(db, path(ALICE, 'wordle', day(0)))));
  });

  it('never lets you change someone else’s score', async () => {
    await assertFails(updateDoc(doc(as(BOB), path(ALICE, 'wordle', day(0))), { value: 1 }));
    await assertFails(deleteDoc(doc(as(BOB), path(ALICE, 'wordle', day(0)))));
  });

  it('lets the admin fix or remove any score, even old ones', async () => {
    const db = as(ADMIN);
    await assertSucceeds(updateDoc(doc(db, path(ALICE, 'wordle', day(10))), { value: 5 }));
    await assertSucceeds(deleteDoc(doc(db, path(ALICE, 'wordle', day(10)))));
    await assertSucceeds(setDoc(doc(db, path(ALICE, 'wordle', day(20))), score(ALICE, 'wordle', day(20), 4)));
  });
});

describe('players', () => {
  it('lets you edit only your own profile, with a short name', async () => {
    await assertSucceeds(setDoc(doc(as(BOB), 'players/' + BOB), { name: 'Bob', favs: ['wordle'], at: 1 }));
    await assertFails(setDoc(doc(as(BOB), 'players/' + ALICE), { name: 'Not Alice' }, { merge: true }));
    await assertFails(setDoc(doc(as(BOB), 'players/' + BOB), { name: 'x'.repeat(31) }));
    await assertFails(setDoc(doc(as(BOB), 'players/' + BOB), { name: 'Bob', admin: true }));
  });

  it('lets only the admin (or the player) delete a profile', async () => {
    await assertFails(deleteDoc(doc(as(BOB), 'players/' + ALICE)));
    await assertSucceeds(deleteDoc(doc(as(ADMIN), 'players/' + ALICE)));
    await assertSucceeds(deleteDoc(doc(as(ADMIN), path(ALICE, 'wordle', day(10)))));
  });

  it('lets you set your icon and Google photo, within limits', async () => {
    await assertSucceeds(setDoc(doc(as(ALICE), 'players/' + ALICE), { name: 'Alice', icon: '🦊', at: 2 }, { merge: true }));
    await assertSucceeds(setDoc(doc(as(ALICE), 'players/' + ALICE), { photo: 'https://lh3.googleusercontent.com/a/abc' }, { merge: true }));
    await assertFails(setDoc(doc(as(ALICE), 'players/' + ALICE), { icon: 'x'.repeat(17) }, { merge: true }));
    await assertFails(setDoc(doc(as(ALICE), 'players/' + ALICE), { icon: '' }, { merge: true }));
    await assertFails(setDoc(doc(as(ALICE), 'players/' + ALICE), { photo: 'javascript:alert(1)' }, { merge: true }));
    await assertFails(setDoc(doc(as(BOB), 'players/' + ALICE), { icon: '🐻' }, { merge: true }));
  });
});

describe('games', () => {
  it('lets anyone add a game, but only the admin change or remove one', async () => {
    await assertSucceeds(setDoc(doc(as(BOB), 'games/costcodle'), { from: 'bank', addedBy: BOB, at: 1 }));
    await assertSucceeds(
      setDoc(doc(as(BOB), 'games/framedtv'), { name: 'Framed TV', url: 'https://framed.wtf/tv', type: 'guesses', max: 6, blurb: '', cat: 'Added by us', addedBy: BOB, at: 1 }),
    );
    await assertFails(setDoc(doc(as(BOB), 'games/Bad Id'), { from: 'bank', at: 1 }));
    await assertFails(setDoc(doc(as(BOB), 'games/fake'), { name: 'Fake', type: 'nonsense', at: 1 }));
    await assertFails(setDoc(doc(as(BOB), 'games/other'), { from: 'bank', addedBy: ALICE, at: 1 }));
    await assertFails(updateDoc(doc(as(BOB), 'games/wordle'), { at: 2 }));
    await assertFails(deleteDoc(doc(as(BOB), 'games/wordle')));
    await assertSucceeds(deleteDoc(doc(as(ADMIN), 'games/wordle')));
  });
});

describe('settings', () => {
  it('lets only the admin pick ranked games, and nobody take over', async () => {
    await assertFails(updateDoc(doc(as(BOB), 'config/main'), { ranked: [] }));
    await assertSucceeds(updateDoc(doc(as(ADMIN), 'config/main'), { ranked: ['wordle', 'costcodle'] }));
    await assertFails(updateDoc(doc(as(ADMIN), 'config/main'), { owner: BOB }));
  });

  it('lets only the admin set the weekly rotation', async () => {
    const weekly = { start: '2026-12-14', rot: [{ g: ['dailytens', 'globle'] }, { g: [] }] };
    await assertFails(updateDoc(doc(as(BOB), 'config/main'), { weekly }));
    await assertSucceeds(updateDoc(doc(as(ADMIN), 'config/main'), { weekly }));
    await assertFails(updateDoc(doc(as(ADMIN), 'config/main'), { weekly: { ...weekly, extra: 1 } }));
    await assertFails(updateDoc(doc(as(ADMIN), 'config/main'), { weekly: { start: '2026-12-14', rot: Array(11).fill({ g: [] }) } }));
  });

  it('lets only the admin start a new season', async () => {
    const change = {
      season: { n: 2, start: day(0) },
      past: [{ n: 1, start: '', end: day(1), ranked: ['wordle'], champ: ALICE }],
      ranked: ['wordle', 'globle'],
    };
    await assertFails(updateDoc(doc(as(BOB), 'config/main'), change));
    await assertSucceeds(updateDoc(doc(as(ADMIN), 'config/main'), change));
    await assertFails(updateDoc(doc(as(ADMIN), 'config/main'), { season: { n: 3, start: day(0), extra: 1 } }));
    await assertFails(updateDoc(doc(as(ADMIN), 'config/main'), { season: { n: 0, start: day(0) } }));
  });

  it('lets the first person claim an unclaimed hub', async () => {
    await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), 'config/main')));
    await assertFails(setDoc(doc(as(BOB), 'config/main'), { owner: ALICE, ranked: [] }));
    await assertSucceeds(setDoc(doc(as(BOB), 'config/main'), { owner: BOB, ranked: ['wordle'] }));
  });
});
