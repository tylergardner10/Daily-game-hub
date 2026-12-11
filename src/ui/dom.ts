import { esc } from '../core/format';
import type { Player } from '../core/types';
import { nameOf, S } from '../state';

/** The first element matching a selector. Every selector used here exists in index.html. */
export const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
export const $$ = <T extends HTMLElement = HTMLElement>(sel: string) => [...document.querySelectorAll<T>(sel)];

export const input = (sel: string) => $<HTMLInputElement>(sel);

let toastTimer: ReturnType<typeof setTimeout> | undefined;
export function toast(msg: string) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 2200);
}

export const HEART =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-9.2-8.6C1.3 8.3 3.2 5 6.4 5c2 0 3.6 1.2 4.4 2.6h2.4C14 6.2 15.6 5 17.6 5c3.2 0 5.1 3.3 3.6 6.4C19 15.6 12 20 12 20z"/></svg>';

/** A "you" tag after your own name. */
export const you = (id: string) => (id === S.uid ? '<span class="you">you</span>' : '');

/** A player's name linking to their profile. */
export const plink = (id: string) => `<a class="plink" href="#player-${encodeURIComponent(id)}">${esc(nameOf(id))}</a>`;

/**
 * A name plus the "you" tag, in a row where the name shortens with "…" and the tag always shows.
 * `link` false shows the plain name instead of a link to the profile.
 */
export const nameTag = (id: string, link = true) =>
  `<span class="ln lnf">${link ? plink(id) : `<span class="lnn">${esc(nameOf(id))}</span>`}${you(id)}</span>`;

/** The one "Ranked" chip used everywhere a game is ranked. */
export const RANK_CHIP = '<i class="rtag">Ranked</i>';

/** True when the phone wants less motion. */
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A game's link if it is a safe https address. */
export const playUrl = (url?: string) => (url && /^https:\/\//.test(url) ? url : '');

/** On phones, tables with class "stack" show each cell's column name beside it. */
export function labelStackedTables() {
  new MutationObserver(() => {
    for (const c of document.querySelectorAll<HTMLTableCellElement>('.stack td:not([data-l])')) {
      let i = 0, p: Element | null = c;
      while ((p = p.previousElementSibling)) i += (p as HTMLTableCellElement).colSpan;
      c.dataset.l = c.closest('table')?.rows[0]?.cells[i]?.textContent || '';
    }
  }).observe(document, { childList: true, subtree: true });
}

/** The first letter of a player's name, for avatars. */
export const initialOf = (id: string) => (nameOf(id).trim()[0] || '?').toUpperCase();

/** True when an icon value is an emoji the player picked (not 'photo' or 'initial'). */
export const isEmojiIcon = (icon?: string) => !!icon && icon !== 'photo' && icon !== 'initial';

/**
 * A player's round icon: their Google photo, the emoji they picked, or their initial.
 * The photo sits over the initial, so the initial shows if the photo can't load.
 */
export function avatar(id: string, cls = 'av') {
  return avatarOf(S.players[id], initialOf(id), cls);
}

/** The same round icon for someone who isn't in the group (for example, people the admin can add). */
export function avatarOf(p: Pick<Player, 'icon' | 'photo'> | undefined, initial: string, cls = 'av') {
  const icon = p?.icon;
  if (isEmojiIcon(icon)) return `<span class="${cls} emo" aria-hidden="true">${esc(icon)}</span>`;
  const photo = icon !== 'initial' && p?.photo && /^https:\/\//.test(p.photo) ? p.photo : '';
  return `<span class="${cls}" aria-hidden="true">${esc(initial)}${
    photo ? `<img src="${esc(photo)}" alt="" referrerpolicy="no-referrer" loading="lazy" onerror="this.remove()">` : ''
  }</span>`;
}
