import { dayLabel, inPeriod, nice } from '../core/dates';
import { better, esc, failed, fmt, fmtAvg, ORD, plural } from '../core/format';
import { gameStats, leader, placesFor, type Place } from '../core/scoring';
import type { Score } from '../core/types';
import { canChange, G, isRanked, nameOf, S } from '../state';
import { $, avatar, nameTag, plink, RANK_CHIP } from './dom';
import { medalClass } from './podium';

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

/**
 * One line of a record card: the holder's icon and name, what the record is, and the number.
 * Holders get a gold ring: they are 1st in that record. No holder yet shows why, greyed out.
 */
function recordRow(label: string, holder: string | null, value: string, note = '') {
  if (!holder)
    return `<li class="srrow none"><span class="av" aria-hidden="true">–</span><span class="srwho"><span class="srname">${esc(note)}</span><small>${esc(label)}</small></span><span class="srval"></span></li>`;
  return `<li class="srrow gold">${avatar(holder)}<span class="srwho">${nameTag(holder, false)}<small>${esc(label)}${note ? ' · ' + esc(note) : ''}</small></span><span class="srval">${esc(value)}</span></li>`;
}

/** The strip at the top of Stats: the last 7 days at a glance. Empty when nobody posted. */
function weekStrip() {
  const week = S.scores.filter((s) => inPeriod('week', s.date));
  if (!week.length) return '';
  const count: Record<string, number> = {}, wins: Record<string, number> = {};
  const places = placesFor(week, G);
  for (const s of week) {
    count[s.uid] = (count[s.uid] || 0) + 1;
    if (places[s.id]?.win) wins[s.uid] = (wins[s.uid] || 0) + 1;
  }
  const top = (m: Record<string, number>) => Object.entries(m).sort((a, b) => b[1] - a[1] || nameOf(a[0]).localeCompare(nameOf(b[0])))[0];
  const act = top(count), win = top(wins);
  const players = Object.keys(count).length, games = new Set(week.map((s) => s.game)).size;
  const who = (id: string, ring = '') => `<span class="swho${ring}">${avatar(id)}${nameTag(id)}</span>`;
  return `<p class="swh">Last 7 days</p><div class="swgrid">
  <div class="swt"><span>Scores posted</span><b>${week.length}</b><small>${plural(players, 'player')} · ${plural(games, 'game')}</small></div>
  <div class="swt"><span>Most active</span>${who(act[0])}<small>${plural(act[1], 'score')}</small></div>
  <div class="swt"><span>Most daily wins</span>${win ? who(win[0], ' gold') + `<small>${plural(win[1], 'win')}</small>` : '<b class="swnone">None yet</b><small>A win needs 2+ players that day</small>'}</div>
 </div>`;
}

/** Stats screen: the last 7 days, a record card per game, plus the stats under one game's board. */
export function renderStats() {
  $('#sWeek').innerHTML = weekStrip();
  // Busiest games first, so the ones the group plays most are at the top.
  const played = [...new Set(S.scores.map((s) => s.game))]
    .filter((id) => G(id))
    .map((id) => ({ id, ...bestOf(id) }))
    .sort((a, b) => b.list.length - a.list.length || a.g!.name.localeCompare(b.g!.name));
  $('#best').innerHTML = played.length
    ? played
        .map(({ id, g, list, pl, hi, w, av }) => {
          const unit = g!.type === 'guesses' ? ' guesses' : '';
          return `<a class="srcard" href="#game-${encodeURIComponent(id)}"><div class="srhead"><b>${esc(g!.name)}</b>${isRanked(id) ? RANK_CHIP : ''}<span>${plural(list.length, 'score')} · ${plural(Object.keys(pl).length, 'player')}</span></div><ul>${
            recordRow('High score', hi?.uid || null, hi ? fmt(g, hi.value) : '', hi ? nice(hi.date) : 'No scores yet')
          }${recordRow('Most daily wins', w?.id || null, w ? plural(w.v, 'win') : '', w ? '' : 'No daily wins yet')}${recordRow(
            'Best average',
            av?.id || null,
            av ? fmtAvg(g, av.v) + unit : '',
            av ? '' : 'Needs 2+ plays each',
          )}</ul><span class="srgo">Full board →</span></a>`;
        })
        .join('')
    : '<p class="empty">Records appear once scores are posted.</p>';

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

/** Edit/Fix and Delete as 44px pills for the Recent scores feed. Same data-edit / data-del as everywhere else. */
const feedActions = (s: Score) =>
  canChange(s)
    ? `<span class="sfacts"><button type="button" class="sfbtn" data-edit="${esc(s.id)}">${s.uid === S.uid ? 'Edit' : 'Fix'}</button><button type="button" class="sfbtn del" data-del="${esc(s.id)}">Delete</button></span>`
    : '';

/** Stats screen "Recent scores": the last 40 you can see, one line each, grouped by day. */
export function renderRecent() {
  const places = placesFor(S.scores, G);
  const list = [...S.scores].sort((a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0)).slice(0, 40);
  const days: { date: string; items: Score[] }[] = [];
  for (const s of list) {
    if (days[days.length - 1]?.date !== s.date) days.push({ date: s.date, items: [] });
    days[days.length - 1].items.push(s);
  }
  $('#recent').innerHTML = days.length
    ? days
        .map(
          (d) =>
            `<section class="sfday"><h3>${esc(dayLabel(d.date))}<small>${plural(d.items.length, 'score')}</small></h3><ol>${d.items
              .map((s) => {
                const g = G(s.game), p = places[s.id];
                const miss = failed(g, s.value);
                // Medal colors only for a real 1st–3rd: two or more played and not a miss.
                const cls = !p || miss ? 'miss' : p.field > 1 ? medalClass(p.place) : '';
                return `<li class="sfrow">${avatar(s.uid)}<span class="sfwho">${nameTag(s.uid)}<a class="sfgame" href="#game-${encodeURIComponent(s.game)}">${esc(g?.name || s.game)}</a></span><span class="sfscore${
                  miss ? ' miss' : ''
                }">${esc(fmt(g, s.value))}</span><span class="sfplace ${cls}">${esc(placeText(p))}</span>${feedActions(s)}</li>`;
              })
              .join('')}</ol></section>`,
        )
        .join('')
    : '<p class="empty">No scores posted yet.</p>';
}
