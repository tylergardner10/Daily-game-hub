import { nice } from '../core/dates';
import { better, esc, fmt, fmtAvg, ORD, plural } from '../core/format';
import { gameStats, leader, placesFor, type Place } from '../core/scoring';
import type { Score } from '../core/types';
import { canChange, G, nameOf, S } from '../state';
import { $, plink } from './dom';

/** "2nd of 5", or "Missed". */
export const placeText = (p: Place | undefined) => (!p ? '' : p.missed ? 'Missed' : ORD(p.place) + ' of ' + p.field);

const bestOf = (id: string) => {
  const st = gameStats(id, S.scores, G);
  const g = st.g;
  return {
    ...st,
    w: leader(st.pl, (p) => p.wins || null, (a, b) => b - a),
    av: leader(st.pl, (p) => (p.n >= 2 ? p.avg : null), (a, b) => better(g, a, b)),
  };
};

/** Stats screen "Who's best at each game", plus the stats under one game's board. */
export function renderStats() {
  const played = [...new Set(S.scores.map((s) => s.game))].filter((id) => G(id)).sort((a, b) => G(a)!.name.localeCompare(G(b)!.name));
  $('#best tbody').innerHTML = played.length
    ? played
        .map((id) => {
          const { g, list, hi, w, av } = bestOf(id);
          // Each cell is one block (value + who), so the phone layout keeps label left, value right.
          const cell = (v: string, who: string) => `<td><span class="cv"><b>${esc(v)}</b> <span class="who">${esc(who)}</span></span></td>`;
          const none = (t: string) => `<td><span class="cv"><span class="who">${esc(t)}</span></span></td>`;
          return `<tr><td><a class="plink" href="#game-${encodeURIComponent(id)}"><b>${esc(g!.name)}</b></a></td>${hi ? cell(fmt(g, hi.value), nameOf(hi.uid)) : none('')}${
            w ? cell(String(w.v), nameOf(w.id)) : none('No wins yet')
          }${av ? cell(fmtAvg(g, av.v), nameOf(av.id)) : none('Needs 2+ plays')}<td class="n">${list.length}</td></tr>`;
        })
        .join('')
    : '<tr><td colspan="5">Stats appear once scores are posted.</td></tr>';

  const statG = S.detailG && G(S.detailG) ? S.detailG : '';
  if (!statG) {
    $('#sTop').innerHTML = '';
    $('#sTable tbody').innerHTML = '';
    return;
  }
  const { g, list, pl, hi, w, av } = bestOf(statG);
  const nPlayers = Object.keys(pl).length;
  $('#sTop').innerHTML =
    list.length && hi
      ? `<div class="stat hi"><span>High score</span><b>${esc(fmt(g, hi.value))}</b><span>${esc(nameOf(hi.uid))}, ${esc(nice(hi.date))}</span></div>
  <div class="stat"><span>Most wins</span><b>${w ? esc(nameOf(w.id)) : 'None yet'}</b><span>${w ? plural(w.v, 'win') : 'A win needs 2+ players that day'}</span></div>
  <div class="stat"><span>Best average</span><b>${av ? esc(nameOf(av.id)) : 'Not yet'}</b><span>${av ? esc(fmtAvg(g, av.v)) + (g!.type === 'guesses' ? ' guesses' : '') : 'Needs 2+ plays each'}</span></div>
  <div class="stat"><span>Scores posted</span><b>${list.length}</b><span>${plural(nPlayers, 'player')}</span></div>`
      : '<p class="hint">No scores for this game yet.</p>';
  const rows = Object.entries(pl).sort((a, b) => b[1].wins - a[1].wins || better(g, a[1].avg, b[1].avg));
  $('#sTable tbody').innerHTML = rows
    .map(
      ([id, p]) =>
        `<tr><td>${plink(id)}</td><td class="n">${p.n}</td><td class="n">${p.wins}</td><td class="n">${Math.round((p.wins / p.n) * 100)}%</td><td class="n">${esc(fmtAvg(g, p.avg))}</td><td class="n">${esc(fmt(g, p.best))}</td></tr>`,
    )
    .join('');
}

/** Edit and Delete for your own open scores; Fix and Delete on any score for the admin. */
export const scoreActions = (s: Score) =>
  canChange(s) ? `<button class="lnk" data-edit="${esc(s.id)}">${s.uid === S.uid ? 'Edit' : 'Fix'}</button><button class="lnk" data-del="${esc(s.id)}">Delete</button>` : '';

/** Stats screen "Recent scores": the last 40 posted. */
export function renderRecent() {
  const places = placesFor(S.scores, G);
  const list = [...S.scores].sort((a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0)).slice(0, 40);
  $('#recent tbody').innerHTML = list.length
    ? list
        .map((s) => {
          const g = G(s.game);
          return `<tr><td>${esc(nice(s.date))}</td><td>${plink(s.uid)}</td><td>${esc(g?.name || s.game)}</td><td class="n">${esc(fmt(g, s.value))}</td><td class="n">${esc(placeText(places[s.id]))}</td><td>${scoreActions(s)}</td></tr>`;
        })
        .join('')
    : '<tr><td colspan="6">No scores posted yet.</td></tr>';
}
