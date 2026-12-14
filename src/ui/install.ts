import { $ } from './dom';

/**
 * "Add to home screen" help. Phones don't let a website add itself to the home screen
 * (iPhone has no way at all), so this shows the few taps for the phone being used:
 * a button on the profile page and a one-time tip on the Leaderboards overview.
 */

type Kind = 'iphone-safari' | 'iphone-other' | 'android' | 'desktop';

function kind(): Kind {
  const ua = navigator.userAgent;
  // iPads report themselves as a Mac, but have a touch screen.
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (ios) return /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua) ? 'iphone-other' : 'iphone-safari';
  if (/Android/.test(ua)) return 'android';
  return 'desktop';
}

/** Already opened from the home screen as an app. */
const fromHome = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

/** Worth offering: a phone or tablet, not already opened from its home screen. */
export const canAddToHome = () => kind() !== 'desktop' && !fromHome();

const TIP_KEY = 'dgh.homeTipHidden';

/** The one-time tip on the Leaderboards overview (phones only, until closed). */
export function homeTip() {
  if (!canAddToHome() || localStorage.getItem(TIP_KEY) === '1') return '';
  return `<div class="hometip" id="homeTip"><img src="/apple-touch-icon.png" alt="" width="40" height="40"><p><b>Put Daily Scoreboard on your home screen</b><span>One tap to open it, like an app.</span></p><button type="button" class="btn ghost" data-home="open">Show me how</button><button type="button" class="htx" data-home="hide" aria-label="Hide this tip">✕</button></div>`;
}

const SHARE = `<svg class="shico" viewBox="0 0 24 24" aria-label="Share"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5"/><path d="M8 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2"/></svg>`;
const DOTS = `<b class="key">⋮</b>`;

function steps(k: Kind) {
  if (k === 'iphone-safari')
    return [
      `Tap the <b>Share</b> button ${SHARE} at the bottom of Safari. If you don’t see it, tap <b class="key">⋯</b> first.`,
      'Scroll down and tap <b>Add to Home Screen</b>.',
      'Tap <b>Add</b> in the top corner.',
    ];
  if (k === 'iphone-other')
    return [
      `Tap the <b>Share</b> button ${SHARE} next to the address bar (or in the <b class="key">⋯</b> menu).`,
      'Scroll down and tap <b>Add to Home Screen</b>.',
      'Tap <b>Add</b> in the top corner.',
    ];
  return [`Tap the menu ${DOTS} at the top right of Chrome.`, 'Tap <b>Add to Home screen</b> (or <b>Install app</b>).', 'Tap <b>Add</b> (or <b>Install</b>).'];
}

/** Open the step-by-step box for this phone. */
export function openHomeHelp() {
  $('#homeSteps').innerHTML = steps(kind())
    .map((s) => `<li>${s}</li>`)
    .join('');
  $<HTMLDialogElement>('#homeDlg').showModal();
}

/** Clicks on [data-home] buttons: open the help, or hide the tip for good on this device. */
export function homeClick(what: string) {
  if (what === 'open') openHomeHelp();
  else if (what === 'hide') {
    localStorage.setItem(TIP_KEY, '1');
    $('#homeTip')?.remove();
  }
}

/** The profile page button, shown only where it helps. */
export function renderHomeButton() {
  $('#homeBtn').hidden = !canAddToHome();
}
