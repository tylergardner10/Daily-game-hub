import { esc } from '../core/format';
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
