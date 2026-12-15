import { RANKED_POINTS } from '../core/scoring';
import { S, thisWeek } from '../state';
import { esc } from '../core/format';
import { $ } from './dom';
import { canAddToHome } from './install';

/**
 * The welcome tour: a few short cards on what each screen is for. New players see it once,
 * the first time they sign in (before setting up their profile). Anyone can replay it from
 * the profile page with "Give me a tour".
 */

const SEEN = 'dgh.tourSeen';

interface Step {
  /** Which nav icon to show (its href), or '' for the site icon. */
  nav: string;
  title: string;
  body: string;
}

function steps(): Step[] {
  const [p1, p2, p3] = RANKED_POINTS;
  const weekly = !!thisWeek() || !!S.weekly;
  return [
    {
      nav: '',
      title: 'Welcome to Daily Scoreboard',
      body:
        'Play your daily puzzle games, post your scores here, and see how you stack up against your friends.' +
        (S.groupName ? ` Everything here is shared with your group, <b>${esc(S.groupName)}</b>.` : ''),
    },
    {
      nav: '#post',
      title: 'Post a score',
      body: 'After you play, tap <b>Post</b>. Paste the game’s Share text and the score is read for you, or type it in. You can fix today’s or yesterday’s score if you make a mistake.',
    },
    {
      nav: '#boards',
      title: 'Leaderboards',
      body: 'Every game has its own leaderboard: today’s scores, or each person’s average over 7 days, 30 days or all time. Friends’ scores for today stay hidden until you post yours, so nobody gets a head start.',
    },
    {
      nav: '#ranked',
      title: 'Ranked',
      body: weekly
        ? `Each week a few games are ranked. Every day, the top three in each one earn <b>${p1}, ${p2} and ${p3} points</b>. Weeks run Monday to Friday: most points by Friday night wins the week, then the games change on Monday.`
        : `A few games are ranked. Every day, the top three in each one earn <b>${p1}, ${p2} and ${p3} points</b>, and the points add up in one race.`,
    },
    {
      nav: '#stats',
      title: 'Stats and games',
      body: 'Stats shows who holds the records in each game and how your scores compare with the group’s. Games lists daily puzzles to try; post a score in any of them and it gets a leaderboard.',
    },
    {
      nav: '#me',
      title: 'Make it yours',
      body:
        'Pick the name and icon your friends will see next to your scores.' +
        (canAddToHome() ? ' Tip: add Daily Scoreboard to your home screen so it’s one tap away (your profile page shows how).' : ''),
    },
  ];
}

let at = 0;
let list: Step[] = [];
let after: (() => void) | null = null;

function icon(nav: string) {
  if (!nav) return '<img src="/apple-touch-icon.png" alt="" width="72" height="72">';
  // The profile link shows your own avatar, so it has no outline icon to borrow.
  if (nav === '#me')
    return '<span class="tico"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg></span>';
  const svg = document.querySelector(`.nav a[href="${nav}"] svg`) || document.querySelector(`.nav [href="${nav}"] svg`);
  return `<span class="tico">${svg ? svg.outerHTML : ''}</span>`;
}

function draw() {
  const s = list[at];
  const last = at === list.length - 1;
  $('#tourArt').innerHTML = icon(s.nav);
  $('#tourTitle').textContent = s.title;
  $('#tourBody').innerHTML = s.body;
  $('#tourDots').innerHTML = list.map((_, i) => `<i class="${i === at ? 'on' : ''}"></i>`).join('');
  $('#tourStep').textContent = `${at + 1} of ${list.length}`;
  $('#tourBack').hidden = at === 0;
  $('#tourSkip').hidden = last;
  $('#tourNext').textContent = last ? (after ? 'Set up my profile' : 'Done') : at === 0 ? 'Give me a tour' : 'Next';
}

/** Open the tour. `then` runs when it closes (used to go on to the profile page for new players). */
export function openTour(then: (() => void) | null = null) {
  list = steps();
  at = 0;
  after = then;
  draw();
  const dlg = $<HTMLDialogElement>('#tourDlg');
  if (!dlg.open) dlg.showModal();
}

function close() {
  localStorage.setItem(SEEN, '1');
  const dlg = $<HTMLDialogElement>('#tourDlg');
  if (dlg.open) dlg.close();
  const then = after;
  after = null;
  then?.();
}

/** New players see the tour once on this device, the first time they sign in. */
export function tourForNewPlayer(then: () => void) {
  if (localStorage.getItem(SEEN) === '1') return then();
  openTour(then);
}

export function wireTour() {
  $('#tourNext').addEventListener('click', () => {
    if (at === list.length - 1) close();
    else {
      at++;
      draw();
    }
  });
  $('#tourBack').addEventListener('click', () => {
    at = Math.max(0, at - 1);
    draw();
  });
  $('#tourSkip').addEventListener('click', close);
  // Esc or the browser closing the box counts as finishing it.
  $<HTMLDialogElement>('#tourDlg').addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });
  $('#tourBtn').addEventListener('click', () => openTour());
  document.addEventListener('keydown', (e) => {
    if (!$<HTMLDialogElement>('#tourDlg').open) return;
    if (e.key === 'ArrowRight') $('#tourNext').click();
    else if (e.key === 'ArrowLeft' && at > 0) $('#tourBack').click();
  });
}
