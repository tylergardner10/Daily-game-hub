/*
  Security rules tests. Run with `npm run test:rules` (needs Java for the Firestore emulator).
*/
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where, writeBatch, type Firestore } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;

// OWNER runs group G (members: OWNER, ALICE). BOB isn't in it. CAROL runs another group H.
const OWNER = 'owner', ALICE = 'alice', BOB = 'bob', CAROL = 'carol';
const G = 'grp0000001', H = 'grp0000002', CODE = 'FRIENDS', HCODE = 'WORKCREW';

/** A YYYY-MM-DD n days before now (UTC-based, which is what the rules compare against). */
const day = (n: number) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

const score = (uid: string, game: string, date: string, value: number) => ({ uid, game, date, value, raw: '', at: Date.now() });
const gpath = (g: string, uid: string, game: string, date: string) => `groups/${g}/scores/${uid}_${date}_${game}`;
const mine = (uid: string, game: string, date: string) => `scores/${uid}/e/${date}_${game}`;
const member = (code: string, since = '') => ({ name: 'Someone', favs: [], at: 1, since, code });
const group = (owner: string, code: string) => ({ name: 'Friends', owner, code, at: 1, ranked: ['wordle'] });

/** Make a group together with its code (one batch, as the page does). */
function makeGroup(ctx: ReturnType<typeof as>, gid: string, data: Record<string, unknown>) {
  const db = ctx as unknown as Firestore;
  const b = writeBatch(db);
  b.set(doc(db, 'groups/' + gid), data);
  b.set(doc(db, 'codes/' + data.code), { g: gid });
  return b.commit();
}

/** Change a group's code: the group, the new code, and freeing the old one. */
function changeCode(ctx: ReturnType<typeof as>, gid: string, from: string, to: string) {
  const db = ctx as unknown as Firestore;
  const b = writeBatch(db);
  b.update(doc(db, 'groups/' + gid), { code: to });
  b.set(doc(db, 'codes/' + to), { g: gid });
  b.delete(doc(db, 'codes/' + from));
  return b.commit();
}

const as = (uid: string | null, email?: string, verified = true) =>
  uid
    ? env.authenticatedContext(uid, email ? { email, email_verified: verified } : {}).firestore()
    : env.unauthenticatedContext().firestore();

/** The admin adds someone who has signed in: their member doc and the note telling their page, in one batch. */
function addPerson(ctx: ReturnType<typeof as>, gid: string, uid: string, by: string) {
  const db = ctx as unknown as Firestore;
  const b = writeBatch(db);
  b.set(doc(db, `groups/${gid}/members/${uid}`), member('', day(0)));
  b.set(doc(db, `adds/${uid}/g/${gid}`), { by, at: 1, name: 'Friends' });
  return b.commit();
}

/** The admin adds someone by Google email: the group's list of invites and the note waiting for them. */
function addEmail(ctx: ReturnType<typeof as>, gid: string, email: string, by: string) {
  const db = ctx as unknown as Firestore;
  const b = writeBatch(db);
  b.set(doc(db, `groups/${gid}/invites/${email}`), { by, at: 1, name: 'Friends' });
  b.set(doc(db, `adds/${email}/g/${gid}`), { by, at: 1, name: 'Friends' });
  return b.commit();
}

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
    await setDoc(doc(db, `groups/${G}`), group(OWNER, CODE));
    await setDoc(doc(db, `codes/${CODE}`), { g: G });
    await setDoc(doc(db, `codes/${HCODE}`), { g: H });
    await setDoc(doc(db, `groups/${G}/members/${OWNER}`), member(CODE));
    await setDoc(doc(db, `groups/${G}/members/${ALICE}`), member(CODE));
    await setDoc(doc(db, `groups/${G}/games/wordle`), { from: 'bank', at: 1 });
    await setDoc(doc(db, gpath(G, ALICE, 'wordle', day(0))), score(ALICE, 'wordle', day(0), 4));
    await setDoc(doc(db, gpath(G, ALICE, 'wordle', day(10))), score(ALICE, 'wordle', day(10), 3));
    await setDoc(doc(db, `groups/${H}`), group(CAROL, HCODE));
    await setDoc(doc(db, `groups/${H}/members/${CAROL}`), member(HCODE));
    await setDoc(doc(db, `players/${ALICE}`), { name: 'Alice', favs: [], at: 1, groups: [G] });
    await setDoc(doc(db, mine(ALICE, 'wordle', day(0))), score(ALICE, 'wordle', day(0), 4));
  });
});

describe('reading a group', () => {
  it('only members can see a group and anything in it', async () => {
    await assertSucceeds(getDoc(doc(as(ALICE), `groups/${G}`)));
    await assertSucceeds(getDocs(collection(as(ALICE), `groups/${G}/members`)));
    await assertSucceeds(getDocs(collection(as(ALICE), `groups/${G}/scores`)));
    await assertSucceeds(getDocs(collection(as(ALICE), `groups/${G}/games`)));
    for (const who of [BOB, CAROL, null]) {
      await assertFails(getDoc(doc(as(who), `groups/${G}`)));
      await assertFails(getDocs(collection(as(who), `groups/${G}/members`)));
      await assertFails(getDocs(collection(as(who), `groups/${G}/scores`)));
      await assertFails(getDocs(collection(as(who), `groups/${G}/games`)));
    }
  });

  it('lets you check your own membership in any group', async () => {
    await assertSucceeds(getDoc(doc(as(BOB), `groups/${G}/members/${BOB}`)));
    await assertFails(getDoc(doc(as(BOB), `groups/${G}/members/${ALICE}`)));
  });
});

describe('making and joining groups', () => {
  it('lets anyone signed in make a group they run, with a code nobody else has', async () => {
    await assertSucceeds(makeGroup(as(BOB), 'newgroup01', group(BOB, 'BOBSCREW')));
    await assertSucceeds(setDoc(doc(as(BOB), `groups/newgroup01/members/${BOB}`), member('BOBSCREW')));
    await assertFails(makeGroup(as(BOB), 'newgroup02', group(ALICE, 'ALICECREW')));
    await assertFails(makeGroup(as(BOB), 'newgroup03', { ...group(BOB, 'BOBTWO'), extra: 1 }));
    await assertFails(makeGroup(as(BOB), 'newgroup04', group(BOB, 'abc')));
    await assertFails(makeGroup(as(null), 'newgroup05', group(BOB, 'NOBODY')));
    // A code that's taken can't be used again, and a group can't skip listing its code.
    await assertFails(makeGroup(as(BOB), 'newgroup06', group(BOB, CODE)));
    await assertFails(setDoc(doc(as(BOB), 'groups/newgroup07'), group(BOB, 'UNLISTED')));
    await assertFails(setDoc(doc(as(BOB), `codes/${CODE}`), { g: 'newgroup01' }));
  });

  it('lets anyone signed in look up one code, but not list them', async () => {
    await assertSucceeds(getDoc(doc(as(BOB), `codes/${CODE}`)));
    await assertFails(getDoc(doc(as(null), `codes/${CODE}`)));
    await assertFails(getDocs(collection(as(BOB), 'codes')));
  });

  it('lets you join only with the group’s code', async () => {
    await assertFails(setDoc(doc(as(BOB), `groups/${G}/members/${BOB}`), member('WRONGCODE', day(0))));
    await assertFails(setDoc(doc(as(BOB), `groups/${G}/members/${BOB}`), member(HCODE, day(0))));
    await assertFails(setDoc(doc(as(BOB), `groups/${G}/members/${CAROL}`), member(CODE, day(0))));
    await assertSucceeds(setDoc(doc(as(BOB), `groups/${G}/members/${BOB}`), member(CODE, day(0))));
    await assertSucceeds(getDocs(collection(as(BOB), `groups/${G}/scores`)));
  });

  it('lets only the admin change the code, to one that’s free', async () => {
    await assertFails(changeCode(as(ALICE), G, CODE, 'ALICECODE'));
    await assertFails(changeCode(as(OWNER), G, CODE, HCODE));
    await assertFails(updateDoc(doc(as(OWNER), `groups/${G}`), { code: 'NOTLISTED' }));
    await assertSucceeds(changeCode(as(OWNER), G, CODE, 'NEWCODE'));
    // The old code no longer gets you in; the new one does.
    await assertFails(setDoc(doc(as(BOB), `groups/${G}/members/${BOB}`), member(CODE, day(0))));
    await assertSucceeds(setDoc(doc(as(BOB), `groups/${G}/members/${BOB}`), member('NEWCODE', day(0))));
    // Someone else's code can't be deleted.
    await assertFails(deleteDoc(doc(as(OWNER), `codes/${HCODE}`)));
  });

  it('lets members change only their own name, icon and favorites', async () => {
    await assertSucceeds(setDoc(doc(as(ALICE), `groups/${G}/members/${ALICE}`), { name: 'Al', icon: '🦊', favs: ['wordle'], at: 2 }, { merge: true }));
    await assertFails(setDoc(doc(as(ALICE), `groups/${G}/members/${ALICE}`), { since: day(0) }, { merge: true }));
    await assertFails(setDoc(doc(as(ALICE), `groups/${G}/members/${ALICE}`), { code: 'CHANGED' }, { merge: true }));
    await assertFails(setDoc(doc(as(ALICE), `groups/${G}/members/${OWNER}`), { name: 'Not owner' }, { merge: true }));
    await assertFails(setDoc(doc(as(ALICE), `groups/${G}/members/${ALICE}`), { name: 'x'.repeat(31) }, { merge: true }));
    await assertFails(setDoc(doc(as(ALICE), `groups/${G}/members/${ALICE}`), { photo: 'javascript:alert(1)' }, { merge: true }));
  });

  it('lets you leave, and only the admin remove someone', async () => {
    await assertFails(deleteDoc(doc(as(BOB), `groups/${G}/members/${ALICE}`)));
    await assertSucceeds(deleteDoc(doc(as(OWNER), `groups/${G}/members/${ALICE}`)));
    await assertSucceeds(deleteDoc(doc(as(OWNER), gpath(G, ALICE, 'wordle', day(10)))));
    await assertSucceeds(deleteDoc(doc(as(OWNER), `groups/${G}/members/${OWNER}`)));
  });

  it('a removed member can no longer see the group', async () => {
    await assertSucceeds(deleteDoc(doc(as(ALICE), `groups/${G}/members/${ALICE}`)));
    await assertFails(getDocs(collection(as(ALICE), `groups/${G}/scores`)));
  });
});

describe('the admin adding people', () => {
  const DANA = 'dana', DMAIL = 'dana@gmail.com';

  it('lets the admin add someone who has signed in, and tells them', async () => {
    await assertSucceeds(addPerson(as(OWNER), G, BOB, OWNER));
    await assertSucceeds(getDocs(collection(as(BOB), `adds/${BOB}/g`)));
    await assertFails(getDocs(collection(as(ALICE), `adds/${BOB}/g`)));
    await assertSucceeds(getDoc(doc(as(BOB), `groups/${G}`)));
    await assertSucceeds(deleteDoc(doc(as(BOB), `adds/${BOB}/g/${G}`)));
  });

  it('lets only the group’s admin add people', async () => {
    await assertFails(addPerson(as(ALICE), G, BOB, ALICE));
    await assertFails(addPerson(as(CAROL), G, BOB, CAROL));
    await assertFails(addPerson(as(BOB), G, BOB, BOB));
    // A note on its own, with no place in the group, isn't allowed.
    await assertFails(setDoc(doc(as(OWNER), `adds/${BOB}/g/${G}`), { by: OWNER, at: 1, name: 'Friends' }));
    await assertFails(setDoc(doc(as(OWNER), `adds/${BOB}/g/${G}`), { by: ALICE, at: 1, name: 'Friends' }));
  });

  it('lets any group’s admin add someone by Google email, to their own group only', async () => {
    await assertSucceeds(addEmail(as(OWNER), G, DMAIL, OWNER));
    await assertSucceeds(addEmail(as(CAROL), H, DMAIL, CAROL));
    await assertFails(addEmail(as(CAROL), G, 'erin@gmail.com', CAROL));
    await assertFails(addEmail(as(ALICE), G, 'erin@gmail.com', ALICE));
    await assertFails(addEmail(as(OWNER), G, 'Erin@Gmail.com', OWNER));
    await assertFails(addEmail(as(OWNER), G, 'not-an-email', OWNER));
    // Only the admin sees who is waiting.
    await assertSucceeds(getDocs(collection(as(OWNER), `groups/${G}/invites`)));
    await assertFails(getDocs(collection(as(ALICE), `groups/${G}/invites`)));
  });

  it('puts someone added by email in the group when they sign in', async () => {
    await assertSucceeds(addEmail(as(OWNER), G, DMAIL, OWNER));
    const dana = as(DANA, DMAIL);
    await assertSucceeds(getDocs(collection(dana, `adds/${DMAIL}/g`)));
    await assertFails(getDocs(collection(as(BOB, 'bob@gmail.com'), `adds/${DMAIL}/g`)));
    // Someone using that address without it being verified gets nothing.
    await assertFails(getDocs(collection(as(BOB, DMAIL, false), `adds/${DMAIL}/g`)));
    await assertFails(setDoc(doc(as(BOB, DMAIL, false), `groups/${G}/members/${BOB}`), member('', day(0))));
    // Without an invite, joining still needs the code.
    await assertFails(setDoc(doc(as(BOB, 'bob@gmail.com'), `groups/${G}/members/${BOB}`), member('', day(0))));
    await assertSucceeds(setDoc(doc(dana, `groups/${G}/members/${DANA}`), member('', day(0))));
    await assertFails(deleteDoc(doc(as(BOB, 'bob@gmail.com'), `groups/${G}/invites/${DMAIL}`)));
    await assertSucceeds(deleteDoc(doc(dana, `groups/${G}/invites/${DMAIL}`)));
    await assertSucceeds(deleteDoc(doc(dana, `adds/${DMAIL}/g/${G}`)));
    await assertSucceeds(getDoc(doc(dana, `groups/${G}`)));
  });

  it('lets the admin take back an email invite', async () => {
    await assertSucceeds(addEmail(as(OWNER), G, DMAIL, OWNER));
    await assertFails(deleteDoc(doc(as(ALICE), `groups/${G}/invites/${DMAIL}`)));
    await assertSucceeds(deleteDoc(doc(as(OWNER), `groups/${G}/invites/${DMAIL}`)));
    await assertSucceeds(deleteDoc(doc(as(OWNER), `adds/${DMAIL}/g/${G}`)));
    // Once taken back, the email no longer gets them in.
    await assertFails(setDoc(doc(as(DANA, DMAIL), `groups/${G}/members/${DANA}`), member('', day(0))));
  });
});

describe('group settings', () => {
  it('lets only the admin change them, and nobody take over', async () => {
    await assertFails(updateDoc(doc(as(ALICE), `groups/${G}`), { ranked: [] }));
    await assertFails(updateDoc(doc(as(ALICE), `groups/${G}`), { code: 'STOLEN' }));
    await assertSucceeds(updateDoc(doc(as(OWNER), `groups/${G}`), { ranked: ['wordle', 'globle'], name: 'New name' }));
    await assertFails(updateDoc(doc(as(OWNER), `groups/${G}`), { owner: ALICE }));
    await assertFails(updateDoc(doc(as(OWNER), `groups/${G}`), { name: '' }));
  });

  it('checks the weekly rotation and seasons', async () => {
    const weekly = { start: '2026-12-14', rot: [{ g: ['dailytens', 'globle'] }, { g: [] }] };
    await assertFails(updateDoc(doc(as(ALICE), `groups/${G}`), { weekly }));
    await assertSucceeds(updateDoc(doc(as(OWNER), `groups/${G}`), { weekly }));
    await assertFails(updateDoc(doc(as(OWNER), `groups/${G}`), { weekly: { ...weekly, extra: 1 } }));
    const change = { season: { n: 2, start: day(0) }, past: [{ n: 1, start: '', end: day(1), ranked: ['wordle'], champ: ALICE }], ranked: ['wordle'] };
    await assertSucceeds(updateDoc(doc(as(OWNER), `groups/${G}`), change));
    await assertFails(updateDoc(doc(as(OWNER), `groups/${G}`), { season: { n: 0, start: day(0) } }));
  });
});

describe('group games', () => {
  it('lets members add a game, but only the admin change or remove one', async () => {
    await assertSucceeds(setDoc(doc(as(ALICE), `groups/${G}/games/costcodle`), { from: 'bank', addedBy: ALICE, at: 1 }));
    await assertSucceeds(
      setDoc(doc(as(ALICE), `groups/${G}/games/framedtv`), { name: 'Framed TV', url: 'https://framed.wtf/tv', type: 'guesses', max: 6, blurb: '', cat: 'Added by us', addedBy: ALICE, at: 1 }),
    );
    await assertFails(setDoc(doc(as(BOB), `groups/${G}/games/globle`), { from: 'bank', addedBy: BOB, at: 1 }));
    await assertFails(setDoc(doc(as(ALICE), `groups/${G}/games/Bad Id`), { from: 'bank', at: 1 }));
    await assertFails(setDoc(doc(as(ALICE), `groups/${G}/games/other`), { from: 'bank', addedBy: OWNER, at: 1 }));
    await assertFails(updateDoc(doc(as(ALICE), `groups/${G}/games/wordle`), { at: 2 }));
    await assertFails(deleteDoc(doc(as(ALICE), `groups/${G}/games/wordle`)));
    await assertSucceeds(deleteDoc(doc(as(OWNER), `groups/${G}/games/wordle`)));
  });
});

describe('group scores', () => {
  it('lets members read recent or older scores by date (the page only loads the days it needs)', async () => {
    const scores = (who: string) => collection(as(who), `groups/${G}/scores`);
    await assertSucceeds(getDocs(query(scores(ALICE), where('date', '>=', day(15)))));
    await assertSucceeds(getDocs(query(scores(ALICE), where('date', '>=', day(40)), where('date', '<', day(15)))));
    await assertFails(getDocs(query(scores(BOB), where('date', '>=', day(15)))));
  });

  it('lets members post their own score for today or yesterday', async () => {
    await assertSucceeds(setDoc(doc(as(ALICE), gpath(G, ALICE, 'globle', day(0))), score(ALICE, 'globle', day(0), 3)));
    await assertSucceeds(setDoc(doc(as(ALICE), gpath(G, ALICE, 'globle', day(1))), score(ALICE, 'globle', day(1), 3)));
  });

  it('refuses non-members, other people, old dates and bad shapes', async () => {
    await assertFails(setDoc(doc(as(BOB), gpath(G, BOB, 'wordle', day(0))), score(BOB, 'wordle', day(0), 3)));
    await assertFails(setDoc(doc(as(ALICE), gpath(G, OWNER, 'wordle', day(0))), score(OWNER, 'wordle', day(0), 1)));
    await assertFails(setDoc(doc(as(ALICE), gpath(G, ALICE, 'wordle', day(5))), score(ALICE, 'wordle', day(5), 3)));
    await assertFails(setDoc(doc(as(ALICE), gpath(G, ALICE, 'wordle', day(-3))), score(ALICE, 'wordle', day(-3), 3)));
    const p = gpath(G, ALICE, 'globle', day(0));
    await assertFails(setDoc(doc(as(ALICE), p), { ...score(ALICE, 'globle', day(0), 3), value: '3' }));
    await assertFails(setDoc(doc(as(ALICE), p), { ...score(ALICE, 'globle', day(0), 3), value: -1 }));
    await assertFails(setDoc(doc(as(ALICE), p), { ...score(ALICE, 'globle', day(0), 3), extra: true }));
    // The document id must match the player, date and game inside it.
    await assertFails(setDoc(doc(as(ALICE), gpath(G, ALICE, 'costcodle', day(0))), score(ALICE, 'globle', day(0), 3)));
  });

  it('lets you change or delete your own score only while the day is open', async () => {
    await assertSucceeds(updateDoc(doc(as(ALICE), gpath(G, ALICE, 'wordle', day(0))), { value: 2 }));
    await assertFails(updateDoc(doc(as(ALICE), gpath(G, ALICE, 'wordle', day(10))), { value: 1 }));
    await assertFails(deleteDoc(doc(as(ALICE), gpath(G, ALICE, 'wordle', day(10)))));
    await assertSucceeds(deleteDoc(doc(as(ALICE), gpath(G, ALICE, 'wordle', day(0)))));
  });

  it('never lets members change someone else’s score', async () => {
    await assertFails(updateDoc(doc(as(OWNER), gpath(G, ALICE, 'wordle', day(0))), { uid: OWNER }));
    await assertFails(updateDoc(doc(as(BOB), gpath(G, ALICE, 'wordle', day(0))), { value: 1 }));
    await assertFails(deleteDoc(doc(as(CAROL), gpath(G, ALICE, 'wordle', day(0)))));
  });

  it('lets the group’s admin fix or remove any score in the group, even old ones', async () => {
    await assertSucceeds(updateDoc(doc(as(OWNER), gpath(G, ALICE, 'wordle', day(10))), { value: 5 }));
    await assertSucceeds(deleteDoc(doc(as(OWNER), gpath(G, ALICE, 'wordle', day(10)))));
    await assertSucceeds(setDoc(doc(as(OWNER), gpath(G, ALICE, 'wordle', day(20))), score(ALICE, 'wordle', day(20), 4)));
    // ...but not in another group.
    await assertFails(setDoc(doc(as(OWNER), gpath(H, CAROL, 'wordle', day(20))), score(CAROL, 'wordle', day(20), 4)));
  });
});

describe('your own account', () => {
  it('only you can read or change your private profile and group list', async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'groups/main'), group(OWNER, CODE)));
    await assertSucceeds(getDoc(doc(as(ALICE), `players/${ALICE}`)));
    await assertFails(getDoc(doc(as(BOB), `players/${ALICE}`)));
    await assertSucceeds(setDoc(doc(as(ALICE), `players/${ALICE}`), { groups: [G, H] }, { merge: true }));
    await assertFails(setDoc(doc(as(BOB), `players/${ALICE}`), { name: 'Not Alice' }, { merge: true }));
    await assertFails(setDoc(doc(as(ALICE), `players/${ALICE}`), { groups: Array(21).fill('x') }, { merge: true }));
  });

  it('keeps your personal history private, and only yours to write', async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'groups/main'), group(OWNER, CODE)));
    await assertSucceeds(getDoc(doc(as(ALICE), mine(ALICE, 'wordle', day(0)))));
    await assertFails(getDoc(doc(as(BOB), mine(ALICE, 'wordle', day(0)))));
    await assertSucceeds(setDoc(doc(as(ALICE), mine(ALICE, 'globle', day(1))), score(ALICE, 'globle', day(1), 2)));
    await assertFails(setDoc(doc(as(ALICE), mine(ALICE, 'globle', day(5))), score(ALICE, 'globle', day(5), 2)));
    await assertFails(setDoc(doc(as(BOB), mine(ALICE, 'globle', day(0))), score(ALICE, 'globle', day(0), 2)));
  });
});

describe('the original hub, before and after the move', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'config/main'), { owner: OWNER, ranked: ['wordle'] });
      await setDoc(doc(db, 'games/wordle'), { from: 'bank', at: 1 });
    });
  });

  it('works as before until the group main exists', async () => {
    await assertSucceeds(getDoc(doc(as(BOB), 'config/main')));
    await assertSucceeds(getDocs(collection(as(BOB), 'players')));
    await assertSucceeds(getDoc(doc(as(BOB), mine(ALICE, 'wordle', day(0)))));
    await assertSucceeds(getDocs(query(collection(as(BOB), `scores/${ALICE}/e`), where('date', '>=', day(15)))));
    await assertSucceeds(getDocs(query(collection(as(BOB), `scores/${ALICE}/e`), where('date', '<', day(15)))));
    await assertSucceeds(setDoc(doc(as(BOB), 'games/costcodle'), { from: 'bank', addedBy: BOB, at: 1 }));
    await assertSucceeds(updateDoc(doc(as(OWNER), 'config/main'), { ranked: ['wordle', 'globle'] }));
    await assertSucceeds(updateDoc(doc(as(OWNER), mine(ALICE, 'wordle', day(0))), { value: 1 }));
    await assertFails(updateDoc(doc(as(BOB), 'config/main'), { ranked: [] }));
  });

  it('only the original admin can make the group main', async () => {
    await assertFails(makeGroup(as(BOB), 'main', group(BOB, 'TYLER')));
    await assertSucceeds(makeGroup(as(OWNER), 'main', group(OWNER, 'TYLER')));
    // The admin can then add everyone and copy their scores and games over.
    await assertSucceeds(setDoc(doc(as(OWNER), `groups/main/members/${OWNER}`), member('TYLER')));
    await assertSucceeds(setDoc(doc(as(OWNER), `groups/main/members/${ALICE}`), member('TYLER')));
    await assertSucceeds(setDoc(doc(as(OWNER), gpath('main', ALICE, 'wordle', day(30))), score(ALICE, 'wordle', day(30), 3)));
    await assertSucceeds(setDoc(doc(as(OWNER), 'groups/main/games/wordle'), { from: 'bank', addedBy: OWNER, at: 1 }));
    // Reading the old hub still works for the admin and for everyone moved over,
    // but only the admin can still list everyone who has signed in.
    await assertSucceeds(getDocs(collection(as(OWNER), 'players')));
    await assertFails(getDocs(collection(as(ALICE), 'players')));
    await assertSucceeds(getDoc(doc(as(ALICE), 'config/main')));
  });

  it('is read-only, and hidden from people outside main, after the move', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'groups/main'), group(OWNER, CODE));
      await setDoc(doc(ctx.firestore(), `groups/main/members/${ALICE}`), member(CODE));
    });
    await assertFails(getDoc(doc(as(BOB), 'config/main')));
    await assertFails(getDocs(collection(as(BOB), 'players')));
    await assertFails(getDoc(doc(as(BOB), mine(ALICE, 'wordle', day(0)))));
    await assertSucceeds(getDoc(doc(as(ALICE), 'config/main')));
    await assertFails(setDoc(doc(as(ALICE), 'games/costcodle'), { from: 'bank', addedBy: ALICE, at: 1 }));
    await assertFails(updateDoc(doc(as(OWNER), 'config/main'), { ranked: [] }));
    await assertFails(updateDoc(doc(as(OWNER), mine(ALICE, 'wordle', day(0))), { value: 1 }));
  });
});
