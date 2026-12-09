import { inPeriod, PERIOD_LABEL, today } from '../core/dates';
import { esc, fmt, ORD, plural } from '../core/format';
import { RANKED_POINTS, rankedAwards, rankedStandings } from '../core/scoring';
import { G, isRanked, nameOf, ownerName, S } from '../state';
import { $, plink, you } from './dom';

/** The Ranked screen: the points race across ranked games. */
export function renderRanked() {
  const rg = Object.keys(S.ours).filter(isRanked).sort((a, b) => G(a)!.name.localeCompare(G(b)!.name));
  $('#rgames').innerHTML = rg.length
    ? '<div class="rgl">' + rg.map((id) => '<span>' + esc(G(id)!.name) + '</span>').join('') + '</div>'
    : '<p class="hint">No ranked games yet. ' +
      (S.isOwner ? 'Turn on “Ranked” for any game on the Games screen.' : esc(ownerName()) + ' picks them on the Games screen.') +
      '</p>';

  const rows = rankedStandings(S.scores, isRanked, G, (s) => inPeriod(S.period, s.date));
  const max = rows[0]?.pts || 1;
  $('#pboard').innerHTML = rows.length
    ? `<div class="bhead"><b>Points</b><span>${S.period === 'today' ? 'Today' : esc(PERIOD_LABEL[S.period])}</span></div>` +
      rows
        .map(
          (r) =>
            `<div class="row${r.rank === 1 && r.pts > 0 ? ' lead' : ''}"><div class="rk">${r.rank}</div><div><div class="nm">${plink(r.id)}${you(r.id)}</div><div class="bar"><i style="width:${Math.max(2, (r.pts / max) * 100)}%"></i></div><div class="sub">${plural(r.gold, 'first place')} · ${plural(r.plays, 'ranked play')}</div></div><div class="pts">${r.pts}<small>points</small></div></div>`,
        )
        .join('')
    : '<div class="empty">' +
      (rg.length
        ? 'No points yet for this period. Points are awarded once two or more people post a score in a ranked game on the same day.'
        : 'Pick some ranked games to start the points race.') +
      '</div>';
  const [p1, p2, p3] = RANKED_POINTS;
  $('#prule').textContent = `How points work: in each ranked game, each day, 1st place earns ${p1} points, 2nd earns ${p2} and 3rd earns ${p3}. Ties share the higher place. A day only counts when at least two people played, and a miss earns nothing.`;

  const t = today();
  const td = rankedAwards(S.scores, isRanked, G, (s) => s.date === t).sort((a, b) => a.s.game.localeCompare(b.s.game) || a.place - b.place);
  $('#ptoday').innerHTML = td.length
    ? td
        .map((a) => {
          const g = G(a.s.game)!;
          return `<div class="aw"><b>${esc(nameOf(a.s.uid))}</b><span class="p">+${a.pts}</span><span class="m">${esc(ORD(a.place))} in ${esc(g.name)} with ${esc(fmt(g, a.s.value))}</span></div>`;
        })
        .join('')
    : '<p class="hint">No points awarded yet today.</p>';
}
