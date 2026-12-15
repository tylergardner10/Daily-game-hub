import { nice, today } from '../core/dates';
import { esc, plural } from '../core/format';
import { addDays, lastWeek, weekStandings } from '../core/weeks';
import { G, S } from '../state';
import { avatar, nameTag } from './dom';
import { CROWN, medalClass } from './podium';

/**
 * "Last week's winner": the most recently finished Ranked week (Monday to Friday), shown from
 * Saturday until the next week ends. Empty before the first week finishes or if nobody scored points.
 * `link` adds a link to the Ranked tab (used on the Leaderboards overview).
 */
export function winnerCard(link = true) {
  const t = today();
  const wk = lastWeek(S.weekly, t);
  if (!wk) return '';
  const rows = weekStandings(wk, S.scores, G).filter((r) => r.pts > 0);
  if (!rows.length) return '';
  const won = rows.filter((r) => r.rank === 1);
  const rest = rows.filter((r) => r.rank > 1 && r.rank <= 3).slice(0, 2);
  const lead = won[0];
  const names = won.map((r) => nameTag(r.id, false)).join('<i class="amp">&amp;</i>');
  const firsts = won.length === 1 ? ' · ' + plural(lead.gold, 'first place') : '';
  // On Saturday, Friday's scores can still be posted, so the result can still change.
  const open = t === addDays(wk.end, 1) ? '<p class="wkopen">Friday’s scores can still be posted today, so this can change until tonight.</p>' : '';
  return `<section class="wkwin" aria-label="Last week’s Ranked winner">
  <div class="wkwt"><b>Last week’s winner</b><span>Ranked · ${esc(nice(wk.start))} – ${esc(nice(wk.end))}</span></div>
  <div class="wkwm"><div class="wkavs">${CROWN}<span class="wkav">${won.map((r) => avatar(r.id, 'pav')).join('')}</span></div><div class="wkwn"><span class="wkname">${names}${won.length > 1 ? ' <small>tied</small>' : ''}</span><span class="wkpts"><b>${plural(lead.pts, 'pt')}</b>${esc(firsts)}</span></div></div>${
    rest.length
      ? `<ol class="wkru">${rest.map((r) => `<li class="${medalClass(r.rank)}"><span class="mr">${r.rank}</span>${avatar(r.id)}${nameTag(r.id, false)}<span class="lv">${plural(r.pts, 'pt')}</span></li>`).join('')}</ol>`
      : ''
  }${open}${link ? '<a class="wkgo" href="#ranked">See Ranked →</a>' : ''}</section>`;
}

