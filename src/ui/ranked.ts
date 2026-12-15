import { daysAgo, inPeriod, nice, PERIOD_LABEL, today } from '../core/dates';
import { esc, failed, fmt, fmtAvg, ORD, plural } from '../core/format';
import { inSeason, nextSeason, pastStandings, RANKED_POINTS, rankedAwards, rankedStandings, rankRows, type RaceRow } from '../core/scoring';
import type { PastSeason } from '../core/types';
import { backend } from '../data/backend';
import { loadOld } from '../data/history';
import { addDays, mondayOf, nextMonday, pastWeeks, WEEK_DAYS, weekOf, weekStandings, type Week } from '../core/weeks';
import { allIds, G, isRanked, nameOf, ownerName, rankedWeekend, S, thisWeek } from '../state';
import { $, avatar, input, nameTag, toast } from './dom';
import { medalClass, podiumHtml, splitPodium } from './podium';
import { winnerCard } from './winner';

const rankedGames = () => Object.keys(S.ours).filter(isRanked).sort((a, b) => G(a)!.name.localeCompare(G(b)!.name));

/**
 * Scores that count on the Ranked screen right now. Weekly mode: today, or this Monday to today
 * (to Friday at most: weekend scores earn no ranked points).
 * Otherwise the chosen period, inside the current season.
 */
function keep(s: { date: string }) {
  const wk = thisWeek(), t = today();
  if (wk) return s.date <= wk.end && (S.rperiod === 'today' ? s.date === t : s.date >= wk.start && s.date <= t);
  return inPeriod(S.rperiod, s.date) && inSeason(s.date, S.season);
}

/** Weekly Ranked is set up but its first week hasn't started yet. */
const weeklySoon = () => !!S.weekly && !thisWeek();

const periodLabel = () =>
  S.rperiod === 'today' ? 'Today' : thisWeek() ? (rankedWeekend() ? 'This week · final' : 'This week') : S.rperiod === 'all' ? (S.weekly ? 'So far' : 'This season') : PERIOD_LABEL[S.rperiod];

const weekDates = (w: Week) => nice(w.start) + ' – ' + nice(w.end);
const gameNames = (ids: string[]) => ids.map((id) => G(id)?.name || id).join(', ');

const seasonSince = () => (S.season.start ? 'started ' + nice(S.season.start) : 'since the first score');

/** The Ranked screen: the season's points race, each ranked game's leaders, how it works, past seasons. */
export function renderRanked() {
  const wk = thisWeek();
  const weekend = rankedWeekend();
  // Weekly mode only has Today and This week; at the weekend (no points today) only the finished week.
  if (wk && (S.rperiod === 'month' || S.rperiod === 'all' || (weekend && S.rperiod === 'today'))) S.rperiod = 'week';
  for (const b of document.querySelectorAll<HTMLButtonElement>('#rkTabs button')) {
    const p = b.dataset.rp!;
    b.hidden = !!wk && (p === 'month' || p === 'all' || (weekend && p === 'today'));
    if (p === 'week') b.textContent = wk ? 'This week' : '7 days';
    if (p === 'all') b.textContent = S.weekly ? 'So far' : 'This season';
    b.setAttribute('aria-pressed', String(p === S.rperiod));
  }
  $('#rkTabs').hidden = weekend; // only one tab left at the weekend
  const rg = rankedGames();
  const next = weeklySoon() ? weekOf(S.weekly, mondayOf(S.weekly!.start)) : null;
  $('#rkLede').textContent = wk
    ? rankedWeekend()
      ? `This week’s Ranked ended Friday night (${weekDates(wk)}). No ranked points at the weekend; the next week starts Monday with its own games.`
      : `Ranked is weekly. This week runs ${weekDates(wk)}, and the ranked games change every Monday. Points add up from Monday to Friday; the most points by Friday night wins the week.`
    : next
      ? `Ranked goes weekly on ${nice(next.start)}. Until then, points keep adding up as they do now.`
      : `Season ${S.season.n} · ${seasonSince()}. Each day, the top three in each ranked game earn points. Most points when the season ends wins.`;
  const nx = $('#rkNext');
  nx.hidden = !next;
  nx.innerHTML = next
    ? `<b>Weekly Ranked starts ${esc(nice(next.start))}.</b> Week 1 games: ${esc(gameNames(next.games))}. Each week runs Monday to Friday.`
    : '';
  $('#rgHead').textContent = wk ? 'This week’s ranked games' : 'Ranked games';
  const after = wk ? weekOf(S.weekly, addDays(wk.end, 1)) : null;
  const same = after && after.games.length === wk!.games.length && after.games.every((g) => wk!.games.includes(g));
  $('#rgames').innerHTML = rg.length
    ? '<div class="rgl">' +
      rg.map((id) => `<a href="#game-${esc(id)}">${esc(G(id)!.name)}</a>`).join('') +
      '</div>' +
      (after
        ? `<p class="rgnext"><b>Next week</b> (from ${esc(nice(after.start))}): ${same ? 'the same games.' : esc(gameNames(after.games)) + '.'}</p>`
        : '')
    : '<p class="hint">No ranked games yet. ' +
      (S.isOwner ? 'Turn on “Ranked” for any game on the Games screen.' : esc(ownerName()) + ' picks them on the Games screen.') +
      '</p>';

  // At the weekend the points board itself shows the finished week, so the card would repeat it.
  $('#rkWin').innerHTML = weekend ? '' : winnerCard(false);
  renderPoints(rg);
  renderLeaders(rg);
  renderHow(rg);
  renderToday();
  renderPast();
  $('#newSeason').hidden = !S.isOwner || !!wk;
  $('#editWeekly').hidden = !S.isOwner;
}

function renderPoints(rg: string[]) {
  const rows = rankedStandings(S.scores, isRanked, G, keep);
  const { top, rest } = splitPodium(rows.filter((r) => r.pts > 0));
  const zero = rows.filter((r) => r.pts === 0);
  const max = rows[0]?.pts || 1;
  const note = (r: (typeof rows)[number]) => `${plural(r.gold, 'first place')} · ${plural(r.plays, 'play')}`;
  $('#pboard').innerHTML = rows.length
    ? `<div class="bhead"><b>Points</b><span>${esc(periodLabel())}</span></div>` +
      (top.length
        ? podiumHtml(
            top.map((r) => ({ id: r.id, rank: r.rank, value: plural(r.pts, 'pt'), note: note(r) })),
            'ranked|' + (thisWeek()?.start || S.season.n) + '|' + S.rperiod,
            'Points leaders',
          )
        : '<p class="hint" style="text-align:center;margin:16px 0 4px">No points yet. A game-day earns points once two or more people post it.</p>') +
      raceLine(rows) +
      [...rest, ...zero]
        .map(
          (r) =>
            `<div class="row"><div class="rk">${r.rank}</div><div><div class="nm">${nameTag(r.id)}</div><div class="bar"><i style="width:${Math.max(2, (r.pts / max) * 100)}%"></i></div><div class="sub">${esc(note(r))}</div></div><div class="pts">${r.pts}<small>points</small></div></div>`,
        )
        .join('')
    : '<div class="empty">' +
      (rg.length
        ? 'No ranked scores yet for this period. Points are awarded once two or more people post a score in a ranked game on the same day.'
        : 'Pick some ranked games to start the points race.') +
      '</div>';
}

/** Days left in the week, counting today (Friday is the last day). */
function daysLeft(end: string) {
  let n = 0;
  for (let d = today(); d <= end && n < 8; d = addDays(d, 1)) n++;
  return n;
}

/** Under the podium: how long the week has left, and where you stand. */
function raceLine(rows: RaceRow[]) {
  const wk = thisWeek();
  const me = rows.find((r) => r.id === S.uid);
  const lead = rows[0];
  let mine = '';
  if (!me || !lead) mine = 'Post a ranked game to get on the board';
  else if (!lead.pts) mine = '';
  else if (wk && rankedWeekend()) {
    const tied = rows.filter((r) => r.rank === 1).length > 1;
    mine = me.rank === 1 ? (tied ? 'You tied for 1st this week' : 'You won this week') : `You finished ${ORD(me.rank)}, ${plural(lead.pts - me.pts, 'pt')} behind ${nameOf(lead.id)}`;
  } else if (me.rank === 1) {
    const tied = rows.filter((r) => r.rank === 1).length > 1;
    const next = rows.find((r) => r.rank > 1);
    mine = tied ? 'You’re tied for 1st' : next ? `You’re leading by ${plural(me.pts - next.pts, 'pt')}` : 'You’re in 1st';
  } else mine = `You’re ${plural(lead.pts - me.pts, 'pt')} behind ${nameOf(lead.id)}`;
  const n = wk ? daysLeft(wk.end) : 0;
  const days = !wk ? '' : rankedWeekend() ? 'Week over · next one starts Monday' : n <= 1 ? 'Last day: ends tonight' : `${n} days left this week`;
  if (!mine && !days) return '';
  return `<p class="rkstat">${mine ? `<span class="rkme">${esc(mine)}</span>` : ''}${days ? `<span class="rkdays">${esc(days)}</span>` : ''}</p>`;
}

/** One card per ranked game with its top three for the period. */
function renderLeaders(rg: string[]) {
  const day = S.rperiod === 'today';
  $('#gleaders').innerHTML = rg.length
    ? rg
        .map((id) => {
          const { g, rows } = rankRows(id, S.scores, G, keep, day);
          const top = rows.filter((r) => r.rank <= 3).slice(0, 3);
          const hidden = day && S.hiddenToday[id];
          const body = top.length
            ? '<ol>' +
              top
                .map(
                  (r) =>
                    day && failed(g, r.v)
                      ? `<li class="miss"><span class="mr">${r.rank}</span>${avatar(r.id)}${nameTag(r.id, false)}<span class="lv">${esc(fmt(g, r.v))}<small>Missed</small></span></li>`
                      : `<li class="${medalClass(r.rank)}"><span class="mr">${r.rank}</span>${avatar(r.id)}${nameTag(r.id, false)}<span class="lv">${esc(day ? fmt(g, r.v) : fmtAvg(g, r.v))}</span></li>`,
                )
                .join('') +
              '</ol>'
            : `<p class="hint">${hidden ? 'Post yours to see today’s scores.' : day ? 'No scores yet today.' : 'No scores in this period.'}</p>`;
          return `<a class="gl" href="#game-${esc(id)}"><b>${esc(g!.name)}</b>${body}</a>`;
        })
        .join('')
    : '';
  $('#glHead').hidden = !rg.length;
}

/** "How Ranked works" starts closed; its one-line summary shows the points. */
function renderHow(rg: string[]) {
  const [p1, p2, p3] = RANKED_POINTS;
  const wk = thisWeek();
  const first = weeklySoon() ? weekOf(S.weekly, mondayOf(S.weekly!.start)) : null;
  $('#howSum').textContent = (wk || first ? 'Weekly · ' : '') + `1st +${p1} · 2nd +${p2} · 3rd +${p3}`;
  const games = rg.map((id) => G(id)!.name);
  const points = `
  <p><b>Earning points.</b> Every day, in each ranked game:</p>
  <div class="howpts"><span class="gold">1st <b>+${p1}</b></span><span class="silver">2nd <b>+${p2}</b></span><span class="bronze">3rd <b>+${p3}</b></span></div>
  <ul>
   <li>Ties share the higher place, so two people tied for 1st both get ${p1}.</li>
   <li>A game-day only counts when <b>two or more people</b> post that game.</li>
   <li>A miss (didn’t solve it) earns nothing.</li>
   <li>You can post or change today’s and yesterday’s scores, so points can still move until the day after.</li>
  </ul>`;
  const cur = wk || first;
  if (cur && S.weekly) {
    const slots = S.weekly.rot.map((g, i) => ({ g, i })).filter((x) => x.g.length);
    $('#howBody').innerHTML = `
  <p><b>Ranked is weekly.</b> Each week, Monday to Friday, has its own set of ranked games, and the games change every Monday. Saturday and Sunday earn no ranked points (scores still go on each game’s board).${wk ? '' : ` The first week starts ${esc(nice(first!.start))}.`}</p>
  <p><b>${wk ? 'This week’s games.' : 'Week 1 games.'}</b> ${esc(wk ? games.join(', ') : gameNames(first!.games)) || 'None'}.</p>${points.replace('Every day, in each ranked game:', 'Every weekday (Monday to Friday), in each ranked game:')}
  <p><b>Each day</b> starts at 0: the Today tab shows the points earned today.</p>
  <p><b>Each week</b> your daily points add up from Monday to Friday. The <b>most points by Friday night wins the week</b>; if points are tied, more first places wins. The winner is shown as <b>Last week’s winner</b> until the next week ends. Every Monday the totals reset to 0 and the next week’s games take over.</p>
  <p><b>Which games, which week.</b> The games follow a rotation that ${esc(ownerName())} sets:</p>
  <ol class="rot">${slots
    .map((x) => `<li class="${wk && x.i === wk.slot ? 'on' : ''}"><b>Week ${x.i + 1}${wk && x.i === wk.slot ? ' · this week' : ''}</b><span>${esc(gameNames(x.g))}</span></li>`)
    .join('')}</ol>
  <p class="hint">After the last week the rotation starts again from week 1. Past weeks and their winners are listed under Past weeks.</p>`;
    return;
  }
  $('#howBody').innerHTML = `
  <p><b>The games.</b> ${games.length ? plural(games.length, 'game') + ' count this season: ' + esc(games.join(', ')) + '.' : 'No games are ranked yet.'}</p>${points}
  <p><b>Winning.</b> Whoever has the <b>most points when the season ends</b> is the Season Champion. If points are tied, more first places wins.</p>
  <p><b>Seasons.</b> This is Season ${S.season.n} (${esc(seasonSince())}). ${esc(ownerName())} ends a season and starts the next one; finished seasons stay below under Past seasons.</p>`;
}

function renderToday() {
  const t = today();
  if (rankedWeekend()) {
    $('#ptoday').innerHTML = '<p class="hint">No ranked points at the weekend. They start again on Monday.</p>';
    return;
  }
  const td = rankedAwards(S.scores, isRanked, G, (s) => s.date === t).sort((a, b) => a.s.game.localeCompare(b.s.game) || a.place - b.place);
  $('#ptoday').innerHTML = td.length
    ? td
        .map((a) => {
          const g = G(a.s.game)!;
          return `<div class="aw ${medalClass(a.place)}"><b>${esc(nameOf(a.s.uid))}</b><span class="p">+${a.pts}</span><span class="m">${esc(ORD(a.place))} in ${esc(g.name)} with ${esc(fmt(g, a.s.value))}</span></div>`;
        })
        .join('')
    : '<p class="hint">No points awarded yet today.</p>';
}

const seasonDates = (p: PastSeason) => (p.start ? nice(p.start) + ' – ' : 'Until ') + nice(p.end);

/** A champion line and top three, for a finished week or season. */
function pastCard(title: string, dates: string, rows: RaceRow[], champ: string, games: string[], won = 'Champion') {
  const top = rows.filter((r) => r.pts > 0).slice(0, 3);
  const who = champ || top[0]?.id || '';
  return `<details class="ps"><summary><span class="psn">${esc(title)}</span><span class="psd">${esc(dates)}</span>${
    who ? `<span class="psc">${avatar(who)}<span>${esc(nameOf(who))}</span> <em>${esc(won)}</em></span>` : `<span class="psc">No ${esc(won.toLowerCase())}</span>`
  }</summary>${
    top.length
      ? '<ol>' + top.map((r) => `<li class="${medalClass(r.rank)}"><span class="mr">${r.rank}</span><span class="ln">${esc(nameOf(r.id))}</span><span class="lv">${plural(r.pts, 'pt')}</span></li>`).join('') + '</ol>'
      : '<p class="hint">No points were scored.</p>'
  }<p class="hint">Ranked games: ${esc(gameNames(games) || 'none')}</p></details>`;
}

function renderPast() {
  const wk = thisWeek();
  // Until older scores are loaded, only the weeks inside the live window are shown, with a button for the rest.
  const loaded = !S.liveFrom || S.oldState === 'done';
  const all = pastWeeks(S.weekly, today());
  const shown = loaded ? all : all.filter((w) => w.start >= S.liveFrom);
  const weeks = shown.map((w) =>
    pastCard(`Week of ${nice(w.start)}`, weekDates(w) + ' · rotation week ' + (w.slot + 1), weekStandings(w, S.scores, G), '', w.games, 'Winner'),
  );
  // Once weekly Ranked is running, the season that was going when it started is finished too.
  const seasons: PastSeason[] = [...S.past];
  if (wk && S.weekly) seasons.push({ n: S.season.n, start: S.season.start, end: addDays(S.weekly.start, -1), ranked: S.rankedIds, champ: '' });
  const ss = (loaded ? seasons : [])
    .filter((p) => !p.start || p.start <= p.end)
    .reverse()
    .map((p) => pastCard(`Season ${p.n}`, seasonDates(p), pastStandings(p, S.scores, G), p.champ, p.ranked));
  const more = !loaded && (all.length > shown.length || seasons.some((p) => !p.start || p.start <= p.end));
  $('#pastHead').hidden = !weeks.length && !ss.length && !more;
  $('#pastHead').textContent = weeks.length || (more && wk) ? 'Past weeks' : S.weekly ? 'Before weekly Ranked' : 'Past seasons';
  $('#pseasons').innerHTML =
    weeks.join('') +
    (weeks.length && ss.length ? '<h3 class="pss">Before weekly Ranked</h3>' : '') +
    ss.join('') +
    (more ? `<button type="button" class="btn ghost older" data-older>Show older ${wk ? 'weeks and seasons' : 'seasons'}</button>` : '');
}

/* ---------- Admin: start a new season ---------- */

/** Open the "Start a new season" box with the current ranked games ticked. */
export function openSeasonDialog() {
  const cur = new Set(S.rankedIds);
  const ids = allIds()
    .filter((id) => G(id))
    .sort((a, b) => +cur.has(b) - +cur.has(a) || G(a)!.name.localeCompare(G(b)!.name));
  $('#snTitle').textContent = `Start Season ${S.season.n + 1}?`;
  $('#snNote').textContent = `Season ${S.season.n} ends with yesterday’s scores and its standings are saved under Past seasons. Season ${S.season.n + 1} starts today with the games ticked below, and everyone starts at 0 points.`;
  $('#snGames').innerHTML = ids
    .map((id) => `<label class="sng"><input type="checkbox" value="${esc(id)}"${cur.has(id) ? ' checked' : ''}><span>${esc(G(id)!.name)}</span></label>`)
    .join('');
  $('#snHint').textContent = '';
  $<HTMLDialogElement>('#seasonDlg').showModal();
}

export async function confirmSeason() {
  const ranked = [...document.querySelectorAll<HTMLInputElement>('#snGames input:checked')].map((x) => x.value);
  const h = $('#snHint');
  if (!ranked.length) {
    h.textContent = 'Tick at least one game.';
    return;
  }
  const btn = $<HTMLButtonElement>('#snYes');
  btn.disabled = true;
  try {
    for (const id of ranked) if (!S.ours[id]) await backend().adoptGame(id);
    await loadOld(); // the champion is worked out from every score in the season
    if (S.liveFrom && S.oldState !== 'done') throw new Error('older scores couldn’t load');
    const change = nextSeason(S.season, S.past, S.rankedIds, ranked, S.allScores, G, today(), daysAgo(1));
    await backend().startSeason(change);
    $<HTMLDialogElement>('#seasonDlg').close();
    toast(`Season ${change.season.n} has started`);
  } catch (err) {
    h.textContent = 'Couldn’t start it: ' + ((err as Error)?.message || 'no permission') + '. Has the new firestore.rules been published?';
  } finally {
    btn.disabled = false;
  }
}

/* ---------- Admin: weekly rotation ---------- */

const WEEKS = 5;
/** The rotation being edited, one list of game ids per week. */
let draft: string[][] = [];
let draftWeek = 0;

/** Open the rotation editor. Week 1 starts from the current ranked games if nothing is set yet. */
export function openWeekly() {
  const w = S.weekly;
  draft = Array.from({ length: Math.max(WEEKS, w?.rot.length || 0) }, (_, i) => [...(w?.rot[i] || (i === 0 ? S.rankedIds : []))]);
  draftWeek = thisWeek()?.slot ?? 0;
  input('#wStart').value = w?.start || nextMonday(today());
  $('#wOff').hidden = !w;
  $('#wHint').textContent = '';
  drawWeekly();
  $<HTMLDialogElement>('#weekDlg').showModal();
}

/** Redraw the editor. `list` false keeps the game list (and its scroll position) as it is. */
function drawWeekly(list = true) {
  const start = input('#wStart').value;
  $('#wStartNote').textContent = start ? 'Week 1 runs ' + nice(mondayOf(start)) + ' – ' + nice(addDays(mondayOf(start), WEEK_DAYS - 1)) + '.' : '';
  $('#wTabs').innerHTML = draft
    .map(
      (g, i) =>
        `<button type="button" role="tab" data-wk="${i}" aria-selected="${i === draftWeek}" class="${g.length ? '' : 'empty'}">Week ${i + 1}<small>${g.length ? plural(g.length, 'game') : 'skipped'}</small></button>`,
    )
    .join('');
  const on = new Set(draft[draftWeek]);
  $('#wCount').textContent = `Week ${draftWeek + 1}: ` + (on.size ? gameNames([...on]) : 'no games (this week is skipped)');
  if (!list) return;
  // This week's games first, then everything else A to Z.
  const ids = allIds()
    .filter((id) => G(id))
    .sort((a, b) => +on.has(b) - +on.has(a) || G(a)!.name.localeCompare(G(b)!.name));
  $('#wGames').scrollTop = 0;
  $('#wGames').innerHTML = ids
    .map((id) => `<label class="sng"><input type="checkbox" value="${esc(id)}"${on.has(id) ? ' checked' : ''}><span>${esc(G(id)!.name)}</span></label>`)
    .join('');
}

/** Clicks and ticks inside the rotation editor. */
export function weeklyClick(e: Event) {
  const t = e.target as HTMLElement;
  const tab = t.closest<HTMLButtonElement>('[data-wk]');
  if (tab && e.type === 'click') {
    draftWeek = +tab.dataset.wk!;
    drawWeekly();
  } else if (t instanceof HTMLInputElement && t.type === 'checkbox' && e.type === 'change') {
    draft[draftWeek] = [...document.querySelectorAll<HTMLInputElement>('#wGames input:checked')].map((x) => x.value);
    drawWeekly(false);
  } else if (t.id === 'wStart' && e.type === 'change') drawWeekly(false);
}

export async function saveWeekly(off: boolean) {
  const h = $('#wHint');
  const start = input('#wStart').value;
  if (!off) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) {
      h.textContent = 'Pick the date the first week starts.';
      return;
    }
    if (!draft.some((g) => g.length)) {
      h.textContent = 'Give at least one week some games.';
      return;
    }
  }
  // Leave off empty weeks at the end, so the rotation is as long as what was filled in.
  let last = draft.length;
  while (last > 0 && !draft[last - 1].length) last--;
  const rot = draft.slice(0, last).map((g) => [...g]);
  try {
    if (!off) for (const id of new Set(rot.flat())) if (!S.ours[id]) await backend().adoptGame(id);
    await backend().setWeekly(off ? null : { start: mondayOf(start), rot });
    $<HTMLDialogElement>('#weekDlg').close();
    toast(off ? 'Weekly Ranked is off' : 'Weekly rotation saved');
  } catch (err) {
    h.textContent = 'Couldn’t save: ' + ((err as Error)?.message || 'no permission') + '. Has the new firestore.rules been published?';
  }
}
