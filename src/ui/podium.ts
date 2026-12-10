import { esc, ORD } from '../core/format';
import { avatar, plink, you } from './dom';

/** One player on the podium. */
export interface PodiumItem {
  id: string;
  /** 1, 2 or 3. Ties share a place. */
  rank: number;
  /** The big number, already formatted. */
  value: string;
  /** Small text under the value, if any. */
  note: string;
  /** Extra HTML under the note, such as an Edit or Fix button. */
  extra?: string;
}

const MEDAL = ['gold', 'silver', 'bronze'];
const CROWN =
  '<svg class="crown" viewBox="0 0 24 16" aria-hidden="true"><path d="M2 14 0.5 3.5l6 4.5L12 0l5.5 8 6-4.5L22 14z"/></svg>';

export const medalClass = (rank: number) => MEDAL[rank - 1] || '';

/** The first up-to-three rows that placed 1st, 2nd or 3rd go on the podium; the rest are listed below it. */
export function splitPodium<T extends { rank: number }>(rows: T[]) {
  const top = rows.slice(0, 3).filter((r) => r.rank <= 3);
  return { top, rest: rows.slice(top.length) };
}

const grown = new Set<string>();

/**
 * First place in the middle, second on the left, third on the right. Empty spots stay open.
 * The steps grow in only the first time a podium with this `key` is shown.
 */
export function podiumHtml(items: PodiumItem[], key: string, label = 'Top three') {
  const grow = !grown.has(key);
  grown.add(key);
  const spot = (r: PodiumItem | undefined, slot: number) => {
    if (!r)
      return `<div class="pspot open s${slot}" role="listitem"><div class="pwho"><span class="pav">?</span><div class="pname">Open spot</div></div><div class="pstep"><span>${ORD(slot)}</span></div></div>`;
    return `<div class="pspot s${slot} ${medalClass(r.rank)}" role="listitem"><div class="pwho">${r.rank === 1 ? CROWN : ''}${avatar(r.id, 'pav')}<div class="pname">${plink(r.id)}${you(r.id)}</div><div class="pval">${esc(r.value)}</div>${
      r.note ? `<div class="psub">${esc(r.note)}</div>` : ''
    }${r.extra || ''}</div><div class="pstep"><span>${ORD(r.rank)}</span></div></div>`;
  };
  return `<div class="podium${grow ? ' grow' : ''}" role="list" aria-label="${esc(label)}">${spot(items[1], 2)}${spot(items[0], 1)}${spot(items[2], 3)}</div>`;
}
