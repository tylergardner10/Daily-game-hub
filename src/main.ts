import './styles.css';
import { today } from './core/dates';
import { parseInvite } from './core/groups';
import { esc, slug } from './core/format';
import type { Game, GameType, Period } from './core/types';
import { backend, setBackend } from './data/backend';
import { loadOld } from './data/history';
import { loadSample, localBackend } from './data/sample';
import { firebaseConfig } from './firebase-config';
import { applyRanked, applyVis, G, iLike, favsOf, isRanked, S, thisWeek } from './state';
import { renderBoard, showResult } from './ui/boards';
import { $, $$, calm, input, labelStackedTables, toast } from './ui/dom';
import { confirmDeletePlayer, openDeletePlayer, renderFriends } from './ui/friends';
import { confirmRemoveGame, openRemoveGame, renderGames, toggleGameBoard } from './ui/games';
import { offerJoin, renderGroup, renderGroupChip, renderTurnOn, showWelcome, wireGroup } from './ui/group';
import { onNameInput, pickIcon, renderAccount, renderHistory, renderMe, saveMe } from './ui/me';
import { confirmScore } from './ui/confirm';
import { homeClick } from './ui/install';
import { tourForNewPlayer, wireTour } from './ui/tour';
import { commit, del, fillSelect, focusScoreBox, onPaste, pick, prepare, renderPick, resetForm, startEdit, step, syncPasteSave, syncScoreField } from './ui/post';
import { confirmSeason, openSeasonDialog, openWeekly, renderRanked, saveWeekly, weeklyClick } from './ui/ranked';
import { renderStats } from './ui/stats';

/* ---------- Rendering ---------- */

function renderAll() {
  // Re-check which games are ranked: in weekly mode they change at midnight on Monday.
  applyRanked();
  applyVis();
  renderBoard();
  renderGames();
  renderStats();
  renderRanked();
  renderFriends();
  renderAccount();
  renderMe();
  renderHistory();
  renderGroupChip();
  renderGroup();
  renderTurnOn();
  maybeOld();
}

/* ---------- Older scores (see src/data/history.ts) ---------- */

/** Ranked's "Show older weeks and seasons" was tapped. */
let olderRanked = false;

/** Whether the screen showing now needs scores older than the live window: all-time numbers, 30 days, history. */
function needsOld() {
  const h = decodeURIComponent(location.hash.slice(1));
  const long = (p: Period) => p === 'month' || p === 'all';
  if (h.startsWith('stats') || h === 'friends' || h.startsWith('player-') || h === 'me') return true;
  if (h === 'ranked') return olderRanked || (!thisWeek() && long(S.rperiod));
  return (h === '' || h === 'boards' || h.startsWith('game-')) && long(S.period);
}

/** Load older scores when the screen needs them, then redraw. */
function maybeOld() {
  if (S.oldState === 'done' || !needsOld()) return;
  loadOld().then((added) => added && renderAll());
}

/* ---------- Screens (hash routes) ---------- */

const SCREENS = ['boards', 'post', 'games', 'ranked', 'stats', 'friends', 'me', 'group'];
/** After "Post" on the Games screen, put the cursor in the score box once the Post screen shows. */
let focusScore = false;
/** After posting your own score, scroll to "Saved. You're 2nd…" once the game's board shows. */
let revealResult = false;

/** The route shown before this one, so a game's board knows where Back should go. */
let prevRoute = '';
/** Screens a game's board can go back to. Anything else goes back to All leaderboards. */
const BACK_TO = ['ranked', 'games', 'stats', 'friends'];

function route() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h.startsWith('game-') && !prevRoute.startsWith('game-'))
    S.backTo = BACK_TO.includes(prevRoute) || prevRoute.startsWith('player-') || prevRoute.startsWith('stats-') ? prevRoute : 'boards';
  prevRoute = h;
  let scr = SCREENS.includes(h) ? h : 'boards';
  S.detailG = '';
  S.profU = '';
  S.statG = '';
  if (h.startsWith('stats-')) {
    S.statG = h.slice(6);
    scr = 'stats';
  }
  if (h.startsWith('game-')) {
    S.detailG = h.slice(5);
    scr = 'boards';
  }
  if (h.startsWith('player-')) {
    S.profU = h.slice(7);
    scr = 'friends';
  }
  for (const x of SCREENS) $('#s-' + x).hidden = x !== scr;
  for (const a of $$('[data-nav]')) a.dataset.nav === scr ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  applyVis();
  renderBoard();
  renderStats();
  renderRanked();
  renderFriends();
  if (scr === 'post') renderPick();
  if (scr === 'me') renderMe(true);
  if (scr === 'group') renderGroup();
  window.scrollTo(0, 0);
  // Just posted: on phones, scroll so the result line and the podium are in view.
  if (revealResult) {
    revealResult = false;
    if (matchMedia('(max-width:760px)').matches)
      requestAnimationFrame(() => $('#result')?.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' }));
  }
  if (focusScore && scr === 'post') {
    focusScore = false;
    requestAnimationFrame(focusScoreBox);
  }
  maybeOld();
}

const go = (h: string) => {
  if (location.hash === '#' + h) route();
  else location.hash = h;
};

/* ---------- Actions ---------- */

async function toggleLike(id: string) {
  const favs = favsOf(S.uid).filter((g) => g !== id);
  if (!iLike(id)) favs.push(id);
  try {
    await backend().setFavs(favs);
  } catch {
    toast('Couldn’t save that favorite');
  }
}

async function toggleRanked(id: string) {
  const on = !isRanked(id);
  const next = S.rankedIds.filter((x) => x !== id).concat(on ? [id] : []);
  try {
    if (on && !S.ours[id]) await backend().adoptGame(id);
    await backend().setRanked(next);
    toast(G(id)!.name + (on ? ' is now ranked' : ' is no longer ranked'));
  } catch (err) {
    toast('Couldn’t change that: ' + ((err as Error)?.message || 'no permission'));
  }
}

async function postFor(id: string) {
  if (!S.ours[id]) {
    try {
      await backend().adoptGame(id);
      toast(G(id)!.name + ' now has a leaderboard');
    } catch {
      toast('Couldn’t add that game');
      return;
    }
  }
  const mine = S.scores.find((s) => s.uid === S.uid && s.game === id && s.date === today());
  focusScore = true;
  if (mine) startEdit(mine);
  else {
    resetForm();
    $<HTMLSelectElement>('#fGame').value = id;
    syncScoreField();
  }
  go('post');
}

/** Add a game that isn't in the bank. */
async function addGame(e: Event) {
  e.preventDefault();
  const name = input('#aName').value.trim(), id = slug(name), h = $('#ahint');
  if (!id) {
    h.textContent = 'Give it a name.';
    return;
  }
  if (G(id)) {
    h.textContent = G(id)!.name + ' is already ' + (S.ours[id] ? 'on our list.' : 'in All games. Find it there and tap Post.');
    return;
  }
  let url = input('#aUrl').value.trim();
  if (url && !/^https:\/\//i.test(url)) url = 'https://' + url.replace(/^http:\/\//i, '');
  const type = $<HTMLSelectElement>('#aType').value as GameType;
  let max = parseInt(input('#aMax').value, 10);
  if (type === 'guesses' && !(max > 0)) max = 6;
  // Firestore refuses undefined values, so only set the fields that have one.
  const g: Game = { name, url, type, blurb: input('#aBlurb').value.trim(), cat: 'Added by us', addedBy: S.uid, at: Date.now() };
  if (max > 0) g.max = max;
  try {
    await backend().addGame(id, g);
    $<HTMLDialogElement>('#addDlg').close();
    $<HTMLFormElement>('#addForm').reset();
    h.textContent = '';
    toast(name + ' added');
    $<HTMLSelectElement>('#fGame').value = id;
    syncScoreField();
  } catch (err) {
    h.textContent = 'Couldn’t add it: ' + ((err as Error)?.message || 'no permission');
  }
}

/** The Leaderboards period (Today, 7 days…), with its tabs kept in step. */
function setPeriod(p: Period) {
  S.period = p;
  for (const x of $$('.tabs button[data-p]')) x.setAttribute('aria-pressed', String(x.dataset.p === p));
}

/* ---------- Events ---------- */

function wireEvents() {
  for (const b of $$<HTMLButtonElement>('.tabs button[data-p]'))
    b.addEventListener('click', () => {
      setPeriod(b.dataset.p as Period);
      renderBoard();
      maybeOld();
    });
  for (const b of $$<HTMLButtonElement>('#sgTabs button'))
    b.addEventListener('click', () => {
      S.speriod = b.dataset.sp as Period;
      renderStats();
      maybeOld();
    });
  $('#sgBack').addEventListener('click', () => go('stats'));
  for (const b of $$<HTMLButtonElement>('#rkTabs button'))
    b.addEventListener('click', () => {
      S.rperiod = b.dataset.rp as Period;
      renderRanked();
      maybeOld();
    });
  for (const b of $$<HTMLButtonElement>('.ftabs button'))
    b.addEventListener('click', () => {
      S.view = b.dataset.v as typeof S.view;
      S.gcat = 'all';
      for (const x of $$('.ftabs button')) x.setAttribute('aria-pressed', String(x === b));
      renderGames();
    });
  input('#q').addEventListener('input', renderGames);
  $('#paste').addEventListener('input', onPaste);
  $('#fGame').addEventListener('change', () => {
    syncScoreField();
    if ($<HTMLTextAreaElement>('#paste').value.trim()) onPaste();
  });
  $('#fFail').addEventListener('change', syncScoreField);
  $('#fScore').addEventListener('input', syncPasteSave);
  $('#slip').addEventListener('submit', async (e) => {
    e.preventDefault();
    const p = prepare();
    if (!p || !(await confirmScore(p))) return;
    const id = await commit(p);
    if (!id) return;
    if (p.doc.uid !== S.uid) toast(S.live ? 'Score saved' : 'Saved on this screen only');
    else {
      // Your own score: the game's board opens on Today with a line saying where you placed.
      showResult(id, p.doc.date);
      if (p.doc.date === today()) setPeriod('today');
    }
    revealResult = p.doc.uid === S.uid;
    go('game-' + id);
  });
  $('#cancel').addEventListener('click', resetForm);
  $('#addForm').addEventListener('submit', addGame);
  $('#aCancel').addEventListener('click', () => $<HTMLDialogElement>('#addDlg').close());
  $('#back').addEventListener('click', () => go(S.backTo));
  $('#fback').addEventListener('click', () => go('friends'));
  $('#newSeason').addEventListener('click', openSeasonDialog);
  $('#rmYes').addEventListener('click', confirmRemoveGame);
  $('#rmNo').addEventListener('click', () => $<HTMLDialogElement>('#rmDlg').close());
  $('#editWeekly').addEventListener('click', openWeekly);
  $('#wSave').addEventListener('click', () => saveWeekly(false));
  $('#wOff').addEventListener('click', () => saveWeekly(true));
  $('#wNo').addEventListener('click', () => $<HTMLDialogElement>('#weekDlg').close());
  $('#weekDlg').addEventListener('click', weeklyClick);
  $('#weekDlg').addEventListener('change', weeklyClick);
  $('#fDel').addEventListener('click', () => openDeletePlayer());
  $('#dYes').addEventListener('click', () =>
    confirmDeletePlayer(() => {
      if (S.profU) go('friends');
    }),
  );
  wireGroup(openDeletePlayer);
  $('#dNo').addEventListener('click', () => $<HTMLDialogElement>('#delDlg').close());
  $('#meForm').addEventListener('submit', saveMe);
  $('#meName').addEventListener('input', onNameInput);
  $('#snYes').addEventListener('click', confirmSeason);
  $('#snNo').addEventListener('click', () => $<HTMLDialogElement>('#seasonDlg').close());
  $('#homeOk').addEventListener('click', () => $<HTMLDialogElement>('#homeDlg').close());
  wireTour();

  document.addEventListener('click', (e) => {
    const t = (e.target as Element).closest('button');
    if (!t) return;
    const d = t.dataset;
    if (d.reload !== undefined) location.reload();
    else if (d.older !== undefined) {
      olderRanked = true;
      t.disabled = true;
      t.textContent = 'Loading…';
      maybeOld();
    }
    else if (d.add !== undefined) {
      $<HTMLFormElement>('#addForm').reset();
      input('#aName').value = d.add;
      $<HTMLDialogElement>('#addDlg').showModal();
      input('#aName').focus();
    } else if (d.cat) {
      S.gcat = d.cat;
      renderGames();
    } else if (d.goview) $<HTMLButtonElement>(`.ftabs [data-v=${d.goview}]`).click();
    else if (d.bgo) go('game-' + d.bgo);
    else if (d.gopen) toggleGameBoard(d.gopen);
    else if (d.rmgame) openRemoveGame(d.rmgame);
    else if (d.home) homeClick(d.home);
    else if (d.pick) pick(d.pick);
    else if (d.step) step(+d.step);
    else if (d.rank) toggleRanked(d.rank);
    else if (d.like) toggleLike(d.like);
    else if (d.icon) pickIcon(d.icon);
    else if (d.post) postFor(d.post);
    else if (d.edit) {
      const s = S.allScores.find((x) => x.id === d.edit);
      if (s) {
        startEdit(s);
        go('post');
      }
    } else if (d.del) del(t, d.del);
  });
  window.addEventListener('hashchange', route);
}

/* ---------- Start ---------- */

function showBanner(why: string, retry = false) {
  $('#banner').innerHTML = `<div class="banner">${esc(why)} You’re seeing example players and scores; anything you post here stays on this screen.${
    retry ? ' <button type="button" class="btn bretry" data-reload>Try again</button>' : ''
  }</div>`;
}

/** Run on example data. */
/** Show example data. `retry` adds a Try again button, for when the real data failed to load. */
function useSample(why: string, retry = false) {
  if (S.live) return;
  loadSample(new URLSearchParams(location.search).has('groups'));
  setBackend(localBackend(renderAll));
  showBanner(why, retry);
  renderAll();
  joinPending();
}

/* ---------- Invite links (?join=<group>.<code>) ---------- */

const JOIN_KEY = 'dgh-join';

/** Keep an invite link that was opened (through sign-in), and tidy it out of the address bar. */
function keepInvite() {
  const inv = parseInvite(location.search);
  if (!inv) return;
  sessionStorage.setItem(JOIN_KEY, inv);
  const q = location.search.replace(/([?&])join=[^&#]*&?/, '$1').replace(/[?&]$/, '');
  history.replaceState(null, '', location.pathname + q + location.hash);
}

/** Once loaded: offer to join the group from an invite link, if one was opened (only once groups are on). */
function joinPending(groupsOn = !!S.gid) {
  const code = parseInvite(sessionStorage.getItem(JOIN_KEY) || '');
  if (code && groupsOn) offerJoin(code, () => sessionStorage.removeItem(JOIN_KEY));
}

/** Netlify deploy previews aren't Firebase authorized domains, so they skip sign-in. */
const isPreview = /^deploy-preview-|--daygamehub\.netlify\.app$/.test(location.hostname) && location.hostname !== 'daygamehub.netlify.app';

async function boot() {
  if (isPreview) return useSample('This is a test copy, so there’s no sign-in.');
  if (new URLSearchParams(location.search).has('demo')) return useSample('Demo mode.');
  if (!firebaseConfig) return useSample('This copy isn’t connected to Firebase yet.');

  const { startFirebase } = await import('./data/firebase');
  let timer: ReturnType<typeof setTimeout> | undefined;
  const fb = startFirebase(
    firebaseConfig,
    {
      signedOut: () => {
        $('#gate').hidden = false;
      },
      signedIn: () => {
        $('#gate').hidden = true;
        timer ??= setTimeout(() => useSample('The scoreboard is taking too long to load. Check your connection and tap Try again.', true), 15000);
      },
      noGroup: () => {
        clearTimeout(timer);
        $('#banner').innerHTML = '';
        renderAccount();
        showWelcome();
        joinPending(true);
      },
      notice: toast,
      ready: () => {
        clearTimeout(timer);
        $('#banner').innerHTML = '';
        renderAll();
        // First visit: a quick tour, then ask for the name and icon friends will see.
        if (!S.players[S.uid]?.icon) tourForNewPlayer(() => go('me'));
        joinPending();
      },
      changed: renderAll,
      failed: (why) => {
        clearTimeout(timer);
        useSample(why, true);
      },
    },
    $('#signIn'),
    (msg) => {
      $('#gateMsg').textContent = msg;
    },
  );
  setBackend(fb.backend);
  $('#signOut').addEventListener('click', () => fb.signOut().then(() => location.reload()));
}

labelStackedTables();
keepInvite();
if (parseInvite(sessionStorage.getItem(JOIN_KEY) || '')) $('#gate .gbox p').textContent = 'You’ve been invited to a group. Sign in with Google to join it.';
wireEvents();
const note = sessionStorage.getItem('dgh-note');
if (note) {
  sessionStorage.removeItem('dgh-note');
  setTimeout(() => toast(note), 600);
}
// The long date in the sidebar, a short one in the phone's top bar so it fits on one line.
$('#today').innerHTML =
  `<span class="dlong">${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</span>` +
  `<span class="dshort">${new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</span>`;
input('#fDate').value = today();
fillSelect();
route();
boot();
