import { nice } from '../core/dates';
import { renderHomeButton } from './install';
import { better, esc, fmt, fmtAvg, plural } from '../core/format';
import { streakOf } from '../core/profile';
import { backend } from '../data/backend';
import { G, nameOf, S } from '../state';
import { $, avatar, initialOf, input, isEmojiIcon, toast } from './dom';

/** Emoji a player can pick as their icon. */
export const EMOJI = [
  '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐸', '🐵', '🦉', '🦄', '🐙', '🦈', '🐢', '🦖', '🐝', '🦋',
  '🌵', '🍕', '🍩', '🌮', '☕', '🎯', '🎲', '🧩', '🎮', '🏆', '⚡', '🔥', '🌈', '🌙', '⭐', '🚀',
  '🛸', '🎸', '🧠', '👑', '💎', '🍀', '🏀', '⚽',
];

/** The icon picked on the form, before it's saved. */
let picked = '';
/** Keep the form as the player left it while live updates come in. */
let dirty = false;

/** The icon to show when a player hasn't picked one: their Google photo if they have one, else their initial. */
const defaultIcon = () => (S.players[S.uid]?.photo ? 'photo' : 'initial');

/** Show the signed-in player's name and icon in the sidebar and phone top bar. */
export function renderAccount() {
  const on = !!S.uid;
  $('#acct').hidden = !on;
  $('#topMe').hidden = !on;
  if (!on) return;
  $('#acctAv').innerHTML = avatar(S.uid);
  $('#acctName').textContent = nameOf(S.uid);
  $('#topMe').innerHTML = avatar(S.uid);
}

/** The profile screen (#me). */
export function renderMe(force = false) {
  if (!S.uid) return;
  const me = S.players[S.uid] || {};
  if (force || !dirty) {
    input('#meName').value = nameOf(S.uid);
    picked = me.icon || defaultIcon();
    $('#meHint').textContent = '';
  }
  $('#meWelcome').hidden = !!me.icon;
  $<HTMLAnchorElement>('#meScores').href = '#player-' + encodeURIComponent(S.uid);
  $('#signOut').hidden = !S.live;
  renderHomeButton();

  const opt = (val: string, face: string, label: string) =>
    `<button type="button" role="radio" class="iopt${val === picked ? ' on' : ''}" data-icon="${esc(val)}" aria-checked="${val === picked}" aria-label="${esc(label)}">${face}</button>`;
  const photo = me.photo && /^https:\/\//.test(me.photo) ? me.photo : '';
  $('#meIcons').innerHTML =
    '<div class="iorow">' +
    (photo
      ? opt('photo', `<span class="av big"><img src="${esc(photo)}" alt="" referrerpolicy="no-referrer"></span><small>Google photo</small>`, 'Google photo')
      : '') +
    opt('initial', `<span class="av big">${esc(initialOf(S.uid))}</span><small>Initial</small>`, 'Initial') +
    '</div><div class="egrid">' +
    EMOJI.map((e) => opt(e, `<span class="emo">${e}</span>`, e)).join('') +
    '</div>';
  preview();
}

/** Update the preview from what's on the form. */
function preview() {
  const name = input('#meName').value.trim() || nameOf(S.uid);
  const p = S.players[S.uid] || {};
  // Show the form's choice without saving it.
  const was = { ...p };
  S.players[S.uid] = { ...p, icon: picked };
  $('#mePrev').innerHTML = avatar(S.uid, 'pav');
  S.players[S.uid] = was;
  $('#mePrevName').textContent = name;
}

export function pickIcon(val: string) {
  if (!(val === 'photo' || val === 'initial' || isEmojiIcon(val))) return;
  picked = val;
  dirty = true;
  for (const b of document.querySelectorAll<HTMLButtonElement>('#meIcons .iopt')) {
    const on = b.dataset.icon === val;
    b.classList.toggle('on', on);
    b.setAttribute('aria-checked', String(on));
  }
  preview();
}

export function onNameInput() {
  dirty = true;
  preview();
}

export async function saveMe(e: Event) {
  e.preventDefault();
  const h = $('#meHint');
  const name = input('#meName').value.trim().replace(/\s+/g, ' ').slice(0, 30);
  if (!name) {
    h.textContent = 'Enter a name.';
    return;
  }
  const btn = $<HTMLButtonElement>('#meSave');
  btn.disabled = true;
  try {
    await backend().setProfile({ name, icon: picked });
    dirty = false;
    h.textContent = '';
    toast('Profile saved');
    renderMe(true);
    renderAccount();
  } catch (err) {
    h.textContent = 'Couldn’t save: ' + ((err as Error)?.message || 'no permission') + '.';
  } finally {
    btn.disabled = false;
  }
}

/** "Your history" on the profile screen: every score you've posted, in any group. */
export function renderHistory() {
  // Only once groups are on: before that, the Friends screen already shows all of your scores.
  $('.mehist').hidden = !S.gid;
  if (!S.gid) return;
  const list = S.mine.filter((s) => G(s.game));
  const per: Record<string, { n: number; best: number; sum: number; first: string }> = {};
  for (const s of list) {
    const g = G(s.game), r = per[s.game];
    if (!r) per[s.game] = { n: 1, best: s.value, sum: s.value, first: s.date };
    else {
      r.n++;
      r.sum += s.value;
      if (better(g, s.value, r.best) < 0) r.best = s.value;
      if (s.date < r.first) r.first = s.date;
    }
  }
  const rows = Object.entries(per).sort((a, b) => b[1].n - a[1].n || G(a[0])!.name.localeCompare(G(b[0])!.name));
  const days = new Set(list.map((s) => s.date));
  const first = [...days].sort()[0];
  $('#mhTop').innerHTML = `<div class="stat hi"><span>Scores posted</span><b>${list.length}</b><span>${plural(rows.length, 'game')}</span></div>
  <div class="stat"><span>Days played</span><b>${days.size}</b><span>${first ? 'Since ' + esc(nice(first)) : 'Post a score to start'}</span></div>
  <div class="stat"><span>Current streak</span><b>${plural(streakOf(days), 'day')}</b><span>Days in a row with a score</span></div>`;
  $('#mhGames tbody').innerHTML = rows.length
    ? rows
        .map(([gid, r]) => {
          const g = G(gid)!;
          return `<tr><td><b>${esc(g.name)}</b></td><td class="n">${r.n}</td><td class="n">${esc(fmt(g, r.best))}</td><td class="n">${esc(fmtAvg(g, r.sum / r.n))}</td><td class="n">${esc(nice(r.first))}</td></tr>`;
        })
        .join('')
    : '<tr><td colspan="5">No scores yet.</td></tr>';
}
