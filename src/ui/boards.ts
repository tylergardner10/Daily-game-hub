import { daysAgo, inPeriod, nice, PERIOD_LABEL, today } from '../core/dates';
import { esc, fmt, fmtAvg, plural } from '../core/format';
import { KIND, LOWER } from '../core/games';
import { dayRecap } from '../core/recap';
import { rankRows, type RankRow } from '../core/scoring';
import type { Game } from '../core/types';
import { canChange, G, nameOf, rankedOn, S } from '../state';

/** The Back button's text on a game's board: the screen it was opened from. */
const BACK: Record<string, string> = { boards: 'All leaderboards', ranked: 'Ranked', games: 'Games', stats: 'Stats', friends: 'Friends' };
const backLabel = () => (S.backTo.startsWith('player-') ? nameOf(S.backTo.slice(7)) : BACK[S.backTo] || BACK.boards);
import { $, avatar, playUrl, plink, you } from './dom';
import { medalClass, podiumHtml, splitPodium } from './podium';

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
  $('#back').textContent = '← ' + backLabel();
  $('#bActs').hidden = !boardG;
  if (boardG) {
    const mine = S.scores.some((s) => s.uid === S.uid && s.game === boardG && s.date === today());
    const post = $<HTMLButtonElement>('#bPost');
    post.dataset.post = boardG;
    post.querySelector('span')!.textContent = mine ? 'Edit my score' : 'Post a score';
  }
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
      recapHtml() +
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
                  .map((r) => `<li class="${medalClass(r.rank)}"><span class="lr">${r.rank}</span><span class="ln">${plink(r.id)}${you(r.id)}</span><span class="lv">${esc(show(g, r))}</span></li>`)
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

  const { top: podium, rest } = splitPodium(rows);

  board.innerHTML =
    head +
    podiumHtml(
      podium.map((r) => ({ id: r.id, rank: r.rank, value: show(g, r), note: sub(r), extra: fixBtn(r.id) })),
      'game|' + boardG + '|' + S.period,
    ) +
    rest
      .map((r) => {
        const w = lo ? (r.v > 0 ? top / r.v : 1) : top > 0 ? r.v / top : 1;
        return `<div class="row"><div class="rk">${r.rank}</div><div><div class="nm">${plink(r.id)}${you(r.id)}</div><div class="bar"><i style="width:${Math.max(4, Math.min(1, w) * 100)}%"></i></div><div class="sub">${esc(sub(r))}${fixBtn(r.id)}</div></div><div class="pts">${esc(show(g, r))}<small>${day ? 'score' : 'average'}</small></div></div>`;
      })
      .join('');
}

/** "Yesterday" card at the top of the Leaderboards overview: each game's winner and the ranked points. */
function recapHtml() {
  const y = daysAgo(1);
  const r = dayRecap(S.scores, G, rankedOn(y), y);
  if (!r.games.length) return '';
  const who = (ids: string[]) => ids.map((id) => `${avatar(id)}<span>${esc(nameOf(id))}</span>${you(id)}`).join('<i class="amp">&amp;</i>');
  const games = r.games
    .map((x) => {
      const g = G(x.id)!;
      const lead = x.winners.length
        ? `<span class="rcw">${who(x.winners.map((e) => e.s.uid))}<b>${esc(fmt(g, x.winners[0].s.value))}</b></span>`
        : `<span class="rcw muted">${x.order.length === 1 ? 'Only ' + esc(nameOf(x.order[0].s.uid)) + ' played' : 'No winner'}</span>`;
      const order = x.order
        .map(
          (e) =>
            `<li class="${e.missed ? '' : medalClass(e.place)}"><span class="mr">${e.place}</span>${avatar(e.s.uid)}<span class="ln">${esc(nameOf(e.s.uid))}${you(e.s.uid)}</span><span class="lv">${esc(fmt(g, e.s.value))}</span>${
              e.pts ? `<span class="rpts">+${e.pts}</span>` : x.ranked ? '<span class="rpts none"></span>' : ''
            }</li>`,
        )
        .join('');
      return `<details class="rcg"><summary><span class="rcn">${esc(g.name)}${x.ranked ? '<i class="rtag">Ranked</i>' : ''}</span>${lead}<span class="rcc">${x.order.length} played</span></summary><ol>${order}</ol><button type="button" class="lnk" data-bgo="${esc(x.id)}">${esc(g.name)} board →</button></details>`;
    })
    .join('');
  const top = r.topIds.length
    ? `<p class="rctop">Most ranked points: ${who(r.topIds)} <b>+${r.topPts}</b></p>`
    : '';
  return `<section class="recap" aria-label="Yesterday’s results"><div class="rch"><b>Yesterday</b><span>${esc(nice(y))} · ${r.games.length} ${r.games.length === 1 ? 'game' : 'games'} played</span></div>${top}<div class="rcgames">${games}</div></section>`;
}

/**
 * One game's compact leaderboard, for the dropdown on the Games tab: today's order,
 * or the last 7 days' averages when nobody has posted today.
 */
export function miniBoard(id: string) {
  const t = today();
  let day = true;
  let { g, rows } = rankRows(id, S.scores, G, (s) => s.date === t, true);
  const hidden = S.hiddenToday[id];
  if (!rows.length && !hidden) {
    const week = rankRows(id, S.scores, G, (s) => inPeriod('week', s.date), false);
    if (week.rows.length) {
      day = false;
      ({ g, rows } = week);
    }
  }
  const any = S.scores.some((s) => s.game === id);
  const val = (r: RankRow) => (day ? fmt(g, r.v) : fmtAvg(g, r.v));
  const title = day ? 'Today' : 'Nobody has posted today. Last 7 days, average score';
  return `<p class="gdh">${esc(title)}</p>${hidden ? '<p class="hid">' + esc(hidNote(id)) + '</p>' : ''}${
    rows.length
      ? '<ol>' +
        rows
          .map((r) => `<li class="${medalClass(r.rank)}"><span class="lr">${r.rank}</span><span class="ln">${plink(r.id)}${you(r.id)}</span><span class="lv">${esc(val(r))}</span></li>`)
          .join('') +
        '</ol>'
      : hidden
        ? ''
        : `<p class="hint">${any ? 'Nobody has posted in the last 7 days.' : 'No scores yet. Post one to start this leaderboard.'}</p>`
  }${any ? `<a class="gfull" href="#game-${esc(id)}">Full board and stats →</a>` : ''}`;
}
