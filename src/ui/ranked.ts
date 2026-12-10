import { daysAgo, inPeriod, nice, PERIOD_LABEL, today } from '../core/dates';
import { esc, fmt, fmtAvg, ORD, plural } from '../core/format';
import { inSeason, nextSeason, pastStandings, RANKED_POINTS, rankedAwards, rankedStandings, rankRows } from '../core/scoring';
import type { PastSeason } from '../core/types';
import { backend } from '../data/backend';
import { allIds, G, isRanked, nameOf, ownerName, S } from '../state';
import { $, avatar, plink, toast, you } from './dom';
import { medalClass, podiumHtml, splitPodium } from './podium';

const rankedGames = () => Object.keys(S.ours).filter(isRanked).sort((a, b) => G(a)!.name.localeCompare(G(b)!.name));

/** Scores that count on the Ranked screen right now: the chosen period, inside the current season. */
const keep = (s: { date: string }) => inPeriod(S.period, s.date) && inSeason(s.date, S.season);

const periodLabel = () => (S.period === 'today' ? 'Today' : S.period === 'all' ? 'This season' : PERIOD_LABEL[S.period]);

const seasonSince = () => (S.season.start ? 'started ' + nice(S.season.start) : 'since the first score');

/** The Ranked screen: the season's points race, each ranked game's leaders, how it works, past seasons. */
export function renderRanked() {
  const rg = rankedGames();
  $('#rkLede').textContent = `Season ${S.season.n} · ${seasonSince()}. Each day, the top three in each ranked game earn points. Most points when the season ends wins.`;
  $('#rgames').innerHTML = rg.length
    ? '<div class="rgl">' + rg.map((id) => `<a href="#game-${esc(id)}">${esc(G(id)!.name)}</a>`).join('') + '</div>'
    : '<p class="hint">No ranked games yet. ' +
      (S.isOwner ? 'Turn on “Ranked” for any game on the Games screen.' : esc(ownerName()) + ' picks them on the Games screen.') +
      '</p>';

  renderPoints(rg);
  renderLeaders(rg);
  renderHow(rg);
  renderToday();
  renderPast();
  $('#newSeason').hidden = !S.isOwner;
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
            'ranked|' + S.season.n + '|' + S.period,
            'Points leaders',
          )
        : '<p class="hint" style="text-align:center;margin:16px 0 4px">No points yet. A game-day earns points once two or more people post it.</p>') +
      [...rest, ...zero]
        .map(
          (r) =>
            `<div class="row"><div class="rk">${r.rank}</div><div><div class="nm">${plink(r.id)}${you(r.id)}</div><div class="bar"><i style="width:${Math.max(2, (r.pts / max) * 100)}%"></i></div><div class="sub">${esc(note(r))}</div></div><div class="pts">${r.pts}<small>points</small></div></div>`,
        )
        .join('')
    : '<div class="empty">' +
      (rg.length
        ? 'No ranked scores yet for this period. Points are awarded once two or more people post a score in a ranked game on the same day.'
        : 'Pick some ranked games to start the points race.') +
      '</div>';
}

/** One card per ranked game with its top three for the period. */
function renderLeaders(rg: string[]) {
  const day = S.period === 'today';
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
                    `<li class="${medalClass(r.rank)}"><span class="mr">${r.rank}</span>${avatar(r.id)}<span class="ln">${esc(nameOf(r.id))}${you(r.id)}</span><span class="lv">${esc(day ? fmt(g, r.v) : fmtAvg(g, r.v))}</span></li>`,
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

const HOW_SEEN = 'dgh.rankedHowSeen';

function renderHow(rg: string[]) {
  const [p1, p2, p3] = RANKED_POINTS;
  const how = $<HTMLDetailsElement>('#how');
  if (!how.dataset.init) {
    how.dataset.init = '1';
    how.open = !localStorage.getItem(HOW_SEEN);
    how.addEventListener('toggle', () => {
      if (!how.open) localStorage.setItem(HOW_SEEN, '1');
    });
  }
  const games = rg.map((id) => G(id)!.name);
  $('#howBody').innerHTML = `
  <p><b>The games.</b> ${games.length ? plural(games.length, 'game') + ' count this season: ' + esc(games.join(', ')) + '.' : 'No games are ranked yet.'}</p>
  <p><b>Earning points.</b> Every day, in each ranked game:</p>
  <div class="howpts"><span class="gold">1st <b>+${p1}</b></span><span class="silver">2nd <b>+${p2}</b></span><span class="bronze">3rd <b>+${p3}</b></span></div>
  <ul>
   <li>Ties share the higher place, so two people tied for 1st both get ${p1}.</li>
   <li>A game-day only counts when <b>two or more people</b> post that game.</li>
   <li>A miss (didn’t solve it) earns nothing.</li>
   <li>You can post or change today’s and yesterday’s scores, so points can still move until the day after.</li>
  </ul>
  <p><b>Winning.</b> Whoever has the <b>most points when the season ends</b> is the Season Champion. If points are tied, more first places wins.</p>
  <p><b>Seasons.</b> This is Season ${S.season.n} (${esc(seasonSince())}). ${esc(ownerName())} ends a season and starts the next one; finished seasons stay below under Past seasons.</p>`;
}

function renderToday() {
  const t = today();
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

function renderPast() {
  $('#pastHead').hidden = !S.past.length;
  $('#pseasons').innerHTML = [...S.past]
    .reverse()
    .map((p) => {
      const rows = pastStandings(p, S.scores, G).filter((r) => r.pts > 0).slice(0, 3);
      const champ = p.champ || rows[0]?.id || '';
      return `<details class="ps"><summary><span class="psn">Season ${p.n}</span><span class="psd">${esc(seasonDates(p))}</span>${
        champ ? `<span class="psc">${avatar(champ)}<span>${esc(nameOf(champ))}</span> <em>Champion</em></span>` : '<span class="psc">No champion</span>'
      }</summary>${
        rows.length
          ? '<ol>' + rows.map((r) => `<li class="${medalClass(r.rank)}"><span class="mr">${r.rank}</span><span class="ln">${esc(nameOf(r.id))}</span><span class="lv">${plural(r.pts, 'pt')}</span></li>`).join('') + '</ol>'
          : '<p class="hint">No points were scored.</p>'
      }<p class="hint">Ranked games: ${esc(p.ranked.map((id) => G(id)?.name || id).join(', ') || 'none')}</p></details>`;
    })
    .join('');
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
