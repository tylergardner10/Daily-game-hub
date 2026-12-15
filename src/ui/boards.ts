import { daysAgo, inPeriod, nice, PERIOD_LABEL, today } from '../core/dates';
import { esc, failed, fmt, fmtAvg, ORD, plural } from '../core/format';
import { KIND, LOWER } from '../core/games';
import { dayRecap } from '../core/recap';
import { RANKED_POINTS, rankedAwards, rankRows, type RankRow } from '../core/scoring';
import type { Game } from '../core/types';
import { canChange, G, isRanked, nameOf, rankedOn, rankedWeekend, S, thisWeek } from '../state';
import { winnerCard } from './winner';

/** The Back button's text on a game's board: the screen it was opened from. */
const BACK: Record<string, string> = { boards: 'All leaderboards', ranked: 'Ranked', games: 'Games', stats: 'Stats', friends: 'Friends' };
const backLabel = () =>
  S.backTo.startsWith('player-')
    ? nameOf(S.backTo.slice(7))
    : S.backTo.startsWith('stats-')
      ? (G(S.backTo.slice(6))?.name || 'Game') + ' stats'
      : BACK[S.backTo] || BACK.boards;
import { $, avatar, nameTag, playUrl, RANK_CHIP } from './dom';
import { homeTip } from './install';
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

/** The "N friends have posted today" note as a button that opens Post with that game picked. */
export const hidBtn = (id: string) =>
  S.hiddenToday[id] ? `<button type="button" class="hid" data-post="${esc(id)}">${esc(hidNote(id))}<span aria-hidden="true"> →</span></button>` : '';

/** A score that is a miss (didn't solve it) on the Today board. */
const isMiss = (g: Game | undefined, r: RankRow, day: boolean) => day && failed(g, r.v);

/** One row of a compact ranked list. Misses are greyed out instead of medal-colored. */
export const listRow = (g: Game | undefined, r: RankRow, day: boolean, value: string) =>
  isMiss(g, r, day)
    ? `<li class="miss"><span class="lr">${r.rank}</span>${nameTag(r.id)}<span class="lv">${esc(value)}<small>Missed</small></span></li>`
    : `<li class="${medalClass(r.rank)}"><span class="lr">${r.rank}</span>${nameTag(r.id)}<span class="lv">${esc(value)}</span></li>`;

/* ---------- "Saved. You're 2nd in Globle." after posting a score ---------- */

let justPosted: { game: string; date: string; dropped?: boolean } | null = null;

/** Show the result line at the top of this game's board the next time it is drawn. */
export function showResult(game: string, date: string) {
  justPosted = { game, date };
}

/** How far a score is behind the leader, in the game's own units. */
function gap(g: Game, top: number, mine: number) {
  const d = Math.abs(top - mine);
  if (g.type === 'time') return fmt(g, d);
  if (g.type === 'guesses') return plural(d, 'guess', 'guesses');
  if (g.type === 'mistakes') return plural(d, 'mistake');
  return d.toLocaleString();
}

/** The result line, and whether your crown should drop in (you just took 1st). */
function resultFor(id: string): { html: string; drop: boolean } {
  if (!justPosted || justPosted.game !== id) {
    justPosted = null;
    return { html: '', drop: false };
  }
  const g = G(id)!, t = today();
  const saved = S.live ? 'Saved.' : 'Saved on this screen only.';
  const box = (line: string) => `<p class="result" id="result" role="status"><b>${saved}</b> ${esc(line)}</p>`;
  if (justPosted.date !== t) return { html: box(`Your ${g.name} score for ${nice(justPosted.date)} is in.`), drop: false };
  const { rows } = rankRows(id, S.scores, G, (s) => s.date === t, true);
  const me = rows.find((r) => r.id === S.uid);
  if (!me) return { html: '', drop: false };
  if (failed(g, me.v)) return { html: box(`You didn’t solve ${g.name} today.`), drop: false };
  if (rows.length === 1) return { html: box(`You’re the first to post ${g.name} today.`), drop: false };
  const tied = rows.filter((r) => r.rank === me.rank).length > 1;
  const place = (tied ? 'tied for ' : '') + ORD(me.rank);
  const on = rankedOn(t);
  const award = on(id) ? rankedAwards(S.scores, on, G, (s) => s.date === t && s.game === id).find((a) => a.s.uid === S.uid) : undefined;
  const pts = award ? ` · +${plural(award.pts, 'ranked point')}` : '';
  const lead = rows[0];
  const line = me.rank === 1 ? `You’re ${place} in ${g.name}${pts}` : `You’re ${place} in ${g.name}, ${gap(g, lead.v, me.v)} behind ${nameOf(lead.id)}${pts}`;
  const drop = me.rank === 1 && !justPosted.dropped;
  justPosted.dropped = true;
  return { html: box(line), drop };
}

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
  const sl = $<HTMLAnchorElement>('#bStats');
  sl.hidden = !boardG;
  if (boardG) {
    sl.href = '#stats-' + encodeURIComponent(boardG);
    sl.textContent = `See ${G(boardG)!.name} stats →`;
  }
  $('#bTitle').textContent = boardG ? G(boardG)!.name : 'Leaderboards';
  const rank = $('#bRank');
  rank.hidden = !boardG || !isRanked(boardG);
  rank.innerHTML = rank.hidden
    ? ''
    : rankedWeekend()
      ? `${RANK_CHIP} this week · no ranked points at the weekend`
      : `${RANK_CHIP} ${thisWeek() ? 'this week · ' : S.weekly ? '' : 'this season · '}1st earns ${RANKED_POINTS[0]} pts a day`;
  const url = boardG ? playUrl(G(boardG)!.url) : '';
  play.hidden = !url;
  if (url) {
    play.href = url;
    play.querySelector('span')!.textContent = 'Play ' + G(boardG)!.name;
  }
  $('#bLede').textContent = boardG
    ? KIND[G(boardG)!.type] + '. ' + (day ? 'Ranked by today’s score.' : 'Ranked by average score, ' + PERIOD_LABEL[S.period as 'week'] + '.')
    : (S.groupName ? S.groupName + '. ' : '') + 'Every game has its own ranked list. Tap a game’s name for its full board, stats and a link to play it.';

  const board = $('#board');
  if (!boardG) {
    resultFor('');
    if (!ids.length) {
      board.className = 'board';
      board.innerHTML = '<div class="empty">Add a game on the Games screen to start a leaderboard.</div>';
      $('#rule').textContent = '';
      return;
    }
    board.className = '';
    board.innerHTML =
      homeTip() +
      winnerCard() +
      recapHtml() +
      '<div class="lists">' +
      ids
        .map((id) => {
          const { g, rows } = rowsFor(id);
          const hidden = day && S.hiddenToday[id];
          const count = rows.length ? plural(rows.length, 'player') : hidden ? 'Scores hidden' : 'No scores ' + (day ? 'yet today' : 'in this period');
          return `<section class="lst"><button type="button" class="lsth" data-bgo="${esc(id)}"><b>${esc(g!.name)}${isRanked(id) ? RANK_CHIP : ''}</b><span>${count} · Full board and stats →</span></button>${
            hidden ? hidBtn(id) : ''
          }${rows.length ? '<ol>' + rows.map((r) => listRow(g, r, day, show(g, r))).join('') + '</ol>' : ''}</section>`;
        })
        .join('') +
      '</div>';
    $('#recap')?.addEventListener('toggle', (e) => {
      recapOpen = (e.target as HTMLDetailsElement).open;
      localStorage.setItem(RECAP_OPEN, recapOpen ? '1' : '0');
    });
    $('#rule').textContent = day ? 'Each game ranked by today’s score.' : 'Each game ranked by average score, so playing better beats playing more.';
    return;
  }

  board.className = 'board';
  const { g, rows } = rowsFor(boardG);
  const head =
    `<div class="bhead"><b>${day ? 'Today' : 'Average score'}</b><span>${day ? '' : esc(PERIOD_LABEL[S.period as 'week'])}</span></div>` +
    hidBtn(boardG);
  $('#rule').textContent = day
    ? 'Ranked by today’s score. ' + KIND[g!.type] + '.'
    : 'Ranked by average score over the period, so playing more doesn’t help, playing better does. ' +
      (g!.type === 'guesses' ? 'A miss counts as ' + ((g!.max || 6) + 1) + ' guesses. ' : '') +
      'Ties go to whoever has more daily wins.';
  if (!rows.length) {
    resultFor('');
    board.innerHTML = day
      ? head +
        podiumHtml([], 'game|' + boardG + '|' + S.period) +
        (S.hiddenToday[boardG]
          ? ''
          : `<div class="pempty"><p>No ${esc(g!.name)} scores yet today.</p><button type="button" class="btn" data-post="${esc(boardG)}">Post a score</button></div>`)
      : head + `<div class="empty">No ${esc(g!.name)} scores in this period.</div>`;
    return;
  }
  // On the Today board each row is one score: offer Edit (your own) or Fix (admin, anyone's).
  const t = today();
  const fixBtn = (uid: string) => {
    if (!day) return '';
    const s = S.scores.find((x) => x.uid === uid && x.game === boardG && x.date === t);
    return s && canChange(s) ? `<button class="lnk pill" type="button" data-edit="${esc(s.id)}">${uid === S.uid ? 'Edit' : 'Fix'}</button>` : '';
  };
  const lo = LOWER[g!.type], vals = rows.map((r) => r.v);
  const top = lo ? Math.min(...vals) : Math.max(...vals);
  const sub = (r: RankRow) =>
    day ? (isMiss(g, r, day) ? 'Missed' : '') : `${plural(r.n, 'play')} · ${plural(r.wins, 'win')} · best ${fmt(g, r.best)}`;

  const { top: podium, rest } = splitPodium(rows);
  const result = day ? resultFor(boardG) : resultFor('');

  board.innerHTML =
    result.html +
    head +
    podiumHtml(
      podium.map((r) => ({ id: r.id, rank: r.rank, value: show(g, r), note: sub(r), extra: fixBtn(r.id), miss: isMiss(g, r, day) })),
      'game|' + boardG + '|' + S.period,
      'Top three',
      result.drop ? S.uid : '',
    ) +
    rest
      .map((r) => {
        const w = lo ? (r.v > 0 ? top / r.v : 1) : top > 0 ? r.v / top : 1;
        return `<div class="row${isMiss(g, r, day) ? ' miss' : ''}"><div class="rk">${r.rank}</div><div><div class="nm">${nameTag(r.id)}</div><div class="bar"><i style="width:${Math.max(4, Math.min(1, w) * 100)}%"></i></div><div class="sub">${esc(sub(r))}${fixBtn(r.id)}</div></div><div class="pts">${esc(show(g, r))}<small>${day ? 'score' : 'average'}</small></div></div>`;
      })
      .join('');
}

/** "Yesterday" card at the top of the Leaderboards overview: each game's winner and the ranked points. */
/** Whether the Yesterday recap is open. It starts folded up; your choice is remembered on this device. */
const RECAP_OPEN = 'dgh.recapOpen';
let recapOpen = localStorage.getItem(RECAP_OPEN) === '1';

function recapHtml() {
  const y = daysAgo(1);
  const r = dayRecap(S.scores, G, rankedOn(y), y);
  if (!r.games.length) return '';
  const who = (ids: string[]) => ids.map((id) => `${avatar(id)}${nameTag(id, false)}`).join('<i class="amp">&amp;</i>');
  const games = r.games
    .map((x) => {
      const g = G(x.id)!;
      const lead = x.winners.length
        ? `<span class="rcw">${who(x.winners.map((e) => e.s.uid))}<b>${esc(fmt(g, x.winners[0].s.value))}</b></span>`
        : `<span class="rcw muted">${x.order.length === 1 ? 'Only ' + esc(nameOf(x.order[0].s.uid)) + ' played' : 'No winner'}</span>`;
      const order = x.order
        .map(
          (e) =>
            `<li class="${e.missed ? 'miss' : medalClass(e.place)}"><span class="mr">${e.place}</span>${avatar(e.s.uid)}${nameTag(e.s.uid, false)}<span class="lv">${esc(fmt(g, e.s.value))}${e.missed ? '<small>Missed</small>' : ''}</span>${
              e.pts ? `<span class="rpts">+${e.pts}</span>` : x.ranked ? '<span class="rpts none"></span>' : ''
            }</li>`,
        )
        .join('');
      return `<details class="rcg"><summary><span class="rcn">${esc(g.name)}${x.ranked ? RANK_CHIP : ''}<small>${x.order.length} played</small></span>${lead}<span class="rcmore">Full order<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></span></summary><ol>${order}</ol><button type="button" class="lnk" data-bgo="${esc(x.id)}">${esc(g.name)} board →</button></details>`;
    })
    .join('');
  const top = r.topIds.length
    ? `<p class="rctop">Most ranked points: ${who(r.topIds)} <b>+${r.topPts}</b></p>`
    : '';
  return `<details class="recap" id="recap" aria-label="Yesterday’s results"${recapOpen ? ' open' : ''}><summary class="rch"><b>Yesterday</b><span>${esc(nice(y))} · ${r.games.length} ${r.games.length === 1 ? 'game' : 'games'} played</span><span class="rctog"><i class="rcshow">Show</i><i class="rchide">Hide</i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></span></summary>${top}<div class="rcgames">${games}</div></details>`;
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
  return `<p class="gdh">${esc(title)}</p>${hidden ? hidBtn(id) : ''}${
    rows.length
      ? '<ol>' + rows.map((r) => listRow(g, r, day, val(r))).join('') + '</ol>'
      : hidden
        ? ''
        : `<p class="hint">${any ? 'Nobody has posted in the last 7 days.' : 'No scores yet. Post one to start this leaderboard.'}</p>`
  }${any ? `<a class="gfull" href="#game-${esc(id)}">Full board and stats →</a>` : ''}`;
}
