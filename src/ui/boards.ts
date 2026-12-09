import { inPeriod, PERIOD_LABEL, today } from '../core/dates';
import { esc, fmt, fmtAvg, plural } from '../core/format';
import { KIND, LOWER } from '../core/games';
import { rankRows, type RankRow } from '../core/scoring';
import type { Game } from '../core/types';
import { G, S } from '../state';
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
  const lo = LOWER[g!.type], vals = rows.map((r) => r.v);
  const top = lo ? Math.min(...vals) : Math.max(...vals);
  const sub = (r: RankRow) =>
    day ? (r.fails ? 'Didn’t solve it' : '') : `${plural(r.n, 'play')} · ${plural(r.wins, 'win')} · best ${fmt(g, r.best)}`;
  board.innerHTML =
    head +
    rows
      .map((r) => {
        const w = lo ? (r.v > 0 ? top / r.v : 1) : top > 0 ? r.v / top : 1;
        return `<div class="row${r.rank === 1 ? ' lead' : ''}"><div class="rk">${r.rank}</div><div><div class="nm">${plink(r.id)}${you(r.id)}</div><div class="bar"><i style="width:${Math.max(4, Math.min(1, w) * 100)}%"></i></div><div class="sub">${esc(sub(r))}</div></div><div class="pts">${esc(show(g, r))}<small>${day ? 'score' : 'average'}</small></div></div>`;
      })
      .join('');
}
