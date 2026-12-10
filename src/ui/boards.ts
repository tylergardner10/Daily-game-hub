import { inPeriod, PERIOD_LABEL, today } from '../core/dates';
import { esc, fmt, fmtAvg, ORD, plural } from '../core/format';
import { KIND, LOWER } from '../core/games';
import { rankRows, type RankRow } from '../core/scoring';
import type { Game } from '../core/types';
import { canChange, G, nameOf, S } from '../state';
import { $, playUrl, plink, you } from './dom';

/** The group's games, most played today first. */
function boardGames() {
  const t = today();
  const todayCount = (id: string) => S.scores.filter((s) => s.game === id && s.date === t).length;
  return Object.keys(S.ours).sort((a, b) => todayCount(b) - todayCount(a) || G(a)!.name.localeCompare(G(b)!.name));
}

export const hidNote = (id: string) => {
  const n = S.hiddenToday[id];
  return n ? `${n} ${n === 1 ? 'friend has' : 'friends have'} posted today. Post yours to see ${n === 1 ? 'it' : 'them'}.` : '';
};

const rowsFor = (id: string) => rankRows(id, S.scores, G, (s) => inPeriod(S.period, s.date), S.period === 'today');

const show = (g: Game | undefined, r: RankRow) => (S.period === 'today' ? fmt(g, r.v) : fmtAvg(g, r.v));

/** The Leaderboards screen: every game's list, or one game's full board (#game-<id>). */
export function renderBoard() {
  const day = S.period === 'today';
  const boardG = S.detailG && G(S.detailG) ? S.detailG : '';
  const ids = boardGames();
  const play = $<HTMLAnchorElement>('#bPlay');
  $('#back').hidden = !boardG;
  $('#gstats').hidden = !boardG;
  $('#bTitle').textContent = boardG ? G(boardG)!.name : 'Leaderboards';
  const url = boardG ? playUrl(G(boardG)!.url) : '';
  play.hidden = !url;
  if (url) {
    play.href = url;
    play.querySelector('span')!.textContent = 'Play ' + G(boardG)!.name;
  }
  $('#bLede').textContent = boardG
    ? KIND[G(boardG)!.type] + '. ' + (day ? 'Ranked by today’s score.' : 'Ranked by average score, ' + PERIOD_LABEL[S.period as 'week'] + '.')
    : 'Every game has its own ranked list. Tap a game’s name for its full board, stats and a link to play it.';

  const board = $('#board');
  if (!boardG) {
    if (!ids.length) {
      board.className = 'board';
      board.innerHTML = '<div class="empty">Add a game on the Games screen to start a leaderboard.</div>';
      $('#rule').textContent = '';
      return;
    }
    board.className = '';
    board.innerHTML =
      '<div class="lists">' +
      ids
        .map((id) => {
          const { g, rows } = rowsFor(id);
          const hidden = day && S.hiddenToday[id];
          const count = rows.length ? plural(rows.length, 'player') : hidden ? 'Scores hidden' : 'No scores ' + (day ? 'yet today' : 'in this period');
          return `<section class="lst"><button type="button" class="lsth" data-bgo="${esc(id)}"><b>${esc(g!.name)}</b><span>${count} · Full board and stats →</span></button>${
            hidden ? '<p class="hid">' + esc(hidNote(id)) + '</p>' : ''
          }${
            rows.length
              ? '<ol>' +
                rows
                  .map((r) => `<li class="${r.rank === 1 ? 'lead' : ''}"><span class="lr">${r.rank}</span><span class="ln">${plink(r.id)}${you(r.id)}</span><span class="lv">${esc(show(g, r))}</span></li>`)
                  .join('') +
                '</ol>'
              : ''
          }</section>`;
        })
        .join('') +
      '</div>';
    $('#rule').textContent = day ? 'Each game ranked by today’s score.' : 'Each game ranked by average score, so playing better beats playing more.';
    return;
  }

  board.className = 'board';
  const { g, rows } = rowsFor(boardG);
  const head =
    `<div class="bhead"><b>${day ? 'Today' : 'Average score'}</b><span>${day ? '' : esc(PERIOD_LABEL[S.period as 'week'])}</span></div>` +
    (S.hiddenToday[boardG] ? `<p class="hid">${esc(hidNote(boardG))}</p>` : '');
  $('#rule').textContent = day
    ? 'Ranked by today’s score. ' + KIND[g!.type] + '.'
    : 'Ranked by average score over the period, so playing more doesn’t help, playing better does. ' +
      (g!.type === 'guesses' ? 'A miss counts as ' + ((g!.max || 6) + 1) + ' guesses. ' : '') +
      'Ties go to whoever has more daily wins.';
  if (!rows.length) {
    board.innerHTML = head + `<div class="empty">No ${esc(g!.name)} scores ${day ? 'yet today' : 'in this period'}. Post your result to start the board.</div>`;
    return;
  }
  // On the Today board each row is one score: offer Edit (your own) or Fix (admin, anyone's).
  const t = today();
  const fixBtn = (uid: string) => {
    if (!day) return '';
    const s = S.scores.find((x) => x.uid === uid && x.game === boardG && x.date === t);
    return s && canChange(s) ? `<button class="lnk" type="button" data-edit="${esc(s.id)}">${uid === S.uid ? 'Edit' : 'Fix'}</button>` : '';
  };
  const lo = LOWER[g!.type], vals = rows.map((r) => r.v);
  const top = lo ? Math.min(...vals) : Math.max(...vals);
  const sub = (r: RankRow) =>
    day ? (r.fails ? 'Didn’t solve it' : '') : `${plural(r.n, 'play')} · ${plural(r.wins, 'win')} · best ${fmt(g, r.best)}`;

  // The podium holds the first three rows that placed 1st, 2nd or 3rd; everyone else is a row below it.
  const podium = rows.slice(0, 3).filter((r) => r.rank <= 3);
  const rest = rows.slice(podium.length);
  // Grow the steps only when a board first opens, not on every live update.
  const key = boardG + '|' + S.period;
  const grow = key !== lastPodium;
  lastPodium = key;

  board.innerHTML =
    head +
    podiumHtml(podium, g, sub, fixBtn, grow) +
    rest
      .map((r) => {
        const w = lo ? (r.v > 0 ? top / r.v : 1) : top > 0 ? r.v / top : 1;
        return `<div class="row"><div class="rk">${r.rank}</div><div><div class="nm">${plink(r.id)}${you(r.id)}</div><div class="bar"><i style="width:${Math.max(4, Math.min(1, w) * 100)}%"></i></div><div class="sub">${esc(sub(r))}${fixBtn(r.id)}</div></div><div class="pts">${esc(show(g, r))}<small>${day ? 'score' : 'average'}</small></div></div>`;
      })
      .join('');
}

let lastPodium = '';

const MEDAL = ['gold', 'silver', 'bronze'];
const CROWN =
  '<svg class="crown" viewBox="0 0 24 16" aria-hidden="true"><path d="M2 14 0.5 3.5l6 4.5L12 0l5.5 8 6-4.5L22 14z"/></svg>';

/** First place in the middle, second on the left, third on the right. Empty spots stay open. */
function podiumHtml(
  podium: RankRow[],
  g: Game | undefined,
  sub: (r: RankRow) => string,
  fixBtn: (uid: string) => string,
  grow: boolean,
) {
  const spot = (r: RankRow | undefined, slot: number) => {
    if (!r) return `<div class="pspot open s${slot}" role="listitem"><div class="pwho"><div class="pav">?</div><div class="pname">Open spot</div></div><div class="pstep"><span>${ORD(slot)}</span></div></div>`;
    const medal = MEDAL[r.rank - 1];
    const initial = esc((nameOf(r.id).trim()[0] || '?').toUpperCase());
    const note = sub(r);
    return `<div class="pspot s${slot} ${medal}" role="listitem"><div class="pwho">${r.rank === 1 ? CROWN : ''}<div class="pav">${initial}</div><div class="pname">${plink(r.id)}${you(r.id)}</div><div class="pval">${esc(show(g, r))}</div>${
      note ? `<div class="psub">${esc(note)}</div>` : ''
    }${fixBtn(r.id)}</div><div class="pstep"><span>${ORD(r.rank)}</span></div></div>`;
  };
  return `<div class="podium${grow ? ' grow' : ''}" role="list" aria-label="Top three">${spot(podium[1], 2)}${spot(podium[0], 1)}${spot(podium[2], 3)}</div>`;
}
