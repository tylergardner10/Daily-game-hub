import { daysAgo, inPeriod, nice, PERIOD_LABEL } from '../core/dates';
import { esc, fmt, fmtAvg } from '../core/format';
import { LOWER } from '../core/games';
import { rankRows } from '../core/scoring';
import type { Game, Period, Score } from '../core/types';
import { G, nameOf, S } from '../state';
import { $ } from './dom';

/**
 * "You vs the group" on a game's own board:
 * 1. Where you land: every player's score (Today) or average (longer periods) on one line,
 *    worse on the left and better on the right, with the group average marked and you highlighted.
 * 2. Last 14 days: your daily score against the group's daily average, better at the top.
 * Uses S.scores, so the hide-until-you-post rule still applies.
 */

const DAYS = 14;
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

/** One number the way this game shows it: a score on the Today board, an average otherwise. */
const show = (g: Game, v: number, avg: boolean) => (avg ? fmtAvg(g, v) : fmt(g, v)) + (g.type === 'guesses' && avg ? ' guesses' : '');

/** How far apart two values are, in the game's own units. */
function gapText(g: Game, d: number) {
  if (g.type === 'time') return fmt(g, Math.round(d));
  const n = Math.round(d * 10) / 10;
  if (g.type === 'guesses') return n + (n === 1 ? ' guess' : ' guesses');
  if (g.type === 'mistakes') return n + (n === 1 ? ' mistake' : ' mistakes');
  if (g.type === 'correct') return n + (n === 1 ? ' answer' : ' answers');
  return n.toLocaleString() + (g.type === 'points' ? ' points' : '');
}

let current = '';

let period: Period = 'week';

/** Draw (or hide) the comparison on this game's stats page, for the period picked there. */
export function renderCompare(id: string, p: Period) {
  period = p;
  const box = $('#cmp');
  current = id;
  const g = id ? G(id) : undefined;
  if (!g) {
    box.hidden = true;
    box.innerHTML = '';
    return;
  }
  box.hidden = false;
  box.innerHTML = `<h2>You vs the group</h2>${stripHtml(id, g)}<div class="cmpcard" id="cmpTrend"></div>`;
  drawTrend(id, g);
}

/* ---------- 1. Where you land ---------- */

function stripHtml(id: string, g: Game) {
  const day = period === 'today';
  const keep = (s: Score) => inPeriod(period, s.date);
  const { rows } = rankRows(id, S.scores, G, keep, day);
  const when = day ? 'today' : PERIOD_LABEL[period as 'week'];
  const title = `<div class="cmph"><b>Where you land</b><span>${day ? 'Today’s scores' : 'Average score, ' + esc(when)}</span></div>`;
  if (!rows.length) {
    const why = day && S.hiddenToday[id] ? 'Post your score to see where you land today.' : `No ${esc(g.name)} scores ${day ? 'yet today' : 'in the ' + esc(when)}.`;
    return `<div class="cmpcard">${title}<p class="hint">${why}</p></div>`;
  }
  const vals = S.scores.filter((s) => s.game === id && keep(s)).map((s) => s.value);
  const group = mean(vals);
  const me = rows.find((r) => r.id === S.uid);
  const lo = LOWER[g.type];
  let min = Math.min(group, ...rows.map((r) => r.v)), max = Math.max(group, ...rows.map((r) => r.v));
  if (min === max) (min -= 1), (max += 1);
  const pad = (max - min) * 0.06;
  min -= pad;
  max += pad;
  // Left = worse, right = better, whichever way the game counts.
  const x = (v: number) => (lo ? (max - v) / (max - min) : (v - min) / (max - min)) * 100;
  // The ends name the real best and worst scores (rows are sorted best first).
  const best = rows[0].v, worst = rows[rows.length - 1].v;

  const dots = rows
    .filter((r) => r.id !== S.uid)
    .map((r) => {
      const tip = `${nameOf(r.id)}: ${show(g, r.v, !day)}`;
      return `<span class="cdot" style="left:${x(r.v).toFixed(2)}%" tabindex="0" role="img" aria-label="${esc(tip)}" data-tip="${esc(tip)}"></span>`;
    })
    .join('');
  const meDot = me
    ? `<span class="cdot me" style="left:${x(me.v).toFixed(2)}%" tabindex="0" role="img" aria-label="${esc('You: ' + show(g, me.v, !day))}" data-tip="${esc('You: ' + show(g, me.v, !day))}"></span>`
    : '';
  const ax = x(group), mx = me ? x(me.v) : 0;
  // Keep the two labels inside the card: anchor them left, center or right by where they sit.
  const anchor = (p: number) => (p < 18 ? 'l' : p > 82 ? 'r' : 'c');

  let line: string;
  if (!me) line = day ? 'Post your score to see where you land today.' : `You haven’t posted ${esc(g.name)} in the ${esc(when)}.`;
  else {
    const d = Math.abs(me.v - group);
    const ahead = lo ? me.v < group : me.v > group;
    const yours = day ? 'Your score' : 'Your average';
    line =
      d < 0.05 || gapText(g, d).startsWith('0 ')
        ? `${yours} is right on the group average.`
        : `${yours} is <b>${esc(gapText(g, d))} ${ahead ? 'better' : 'worse'}</b> than the group average. You’re ${ordinalOf(me.rank)} of ${rows.length}.`;
  }

  return `<div class="cmpcard">${title}
  <div class="cstrip" role="group" aria-label="${esc(`Where each player lands, ${when}`)}">
   <span class="cavg l-${anchor(ax)}" style="left:${ax.toFixed(2)}%"><i></i><em>Group average <b>${esc(show(g, group, true))}</b></em></span>
   <div class="ctrack"></div>${dots}${meDot}
   ${me ? `<span class="cme l-${anchor(mx)}" style="left:${mx.toFixed(2)}%">You <b>${esc(show(g, me.v, !day))}</b></span>` : ''}
  </div>
  <div class="cends"><span>Worse · ${esc(show(g, worst, !day))}</span><span>Better · ${esc(show(g, best, !day))}</span></div>
  <p class="cline">${line}</p>
  <p class="ckey"><span class="kme"></span>You<span class="kother"></span>Other players<span class="kavg"></span>Group average</p>
 </div>`;
}

const ordinalOf = (n: number) => {
  const t = n % 100, o = n % 10;
  return n + (t > 10 && t < 14 ? 'th' : o === 1 ? 'st' : o === 2 ? 'nd' : o === 3 ? 'rd' : 'th');
};

/* ---------- 2. Last 14 days ---------- */

interface Day {
  date: string;
  me: number | null;
  group: number | null;
  n: number;
}

function trendDays(id: string): Day[] {
  const out: Day[] = [];
  for (let i = DAYS - 1; i >= 0; i--) {
    const date = daysAgo(i);
    const list = S.scores.filter((s) => s.game === id && s.date === date);
    const mine = list.find((s) => s.uid === S.uid);
    out.push({ date, me: mine ? mine.value : null, group: list.length ? mean(list.map((s) => s.value)) : null, n: list.length });
  }
  return out;
}

function drawTrend(id: string, g: Game) {
  const box = document.getElementById('cmpTrend');
  if (!box) return;
  const days = trendDays(id);
  const head = `<div class="cmph"><b>Last 14 days</b><span>Your score each day vs the group’s average</span></div>`;
  const groupDays = days.filter((d) => d.group !== null).length;
  if (groupDays < 2) {
    box.innerHTML = head + `<p class="hint">Not enough ${esc(g.name)} scores in the last 14 days to draw a trend yet.</p>`;
    return;
  }
  const lo = LOWER[g.type];
  const all = days.flatMap((d) => [d.me, d.group]).filter((v): v is number => v !== null);
  let min = Math.min(...all), max = Math.max(...all);
  if (min === max) (min -= 1), (max += 1);
  const span = max - min;
  min -= span * 0.1;
  max += span * 0.1;

  const W = Math.max(280, box.clientWidth - 2 || 600), H = 190;
  const L = 52, R = 14, T = 12, B = 28;
  const pw = W - L - R, ph = H - T - B;
  const x = (i: number) => L + (pw * i) / (DAYS - 1);
  // Better is always up: flip the scale for games where lower wins.
  const y = (v: number) => T + (lo ? (v - min) / (max - min) : (max - v) / (max - min)) * ph;

  const path = (key: 'me' | 'group') => {
    let d = '', on = false;
    days.forEach((p, i) => {
      const v = p[key];
      if (v === null) return void (on = false);
      d += `${on ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      on = true;
    });
    return d;
  };
  // Three clean ticks across the range.
  const ticks = [0, 0.5, 1].map((f) => min + (max - min) * (lo ? f : 1 - f));
  const tickText = (v: number) => (g.type === 'time' ? fmt(g, Math.round(v)) : (Math.round(v * 10) / 10).toLocaleString());
  const grid = ticks
    .map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" class="cgrid"/><text x="${L - 8}" y="${(y(v) + 4).toFixed(1)}" class="ctick" text-anchor="end">${esc(tickText(v))}</text>`)
    .join('');
  const xl = [0, Math.floor((DAYS - 1) / 2), DAYS - 1]
    .map((i, k) => `<text x="${x(i).toFixed(1)}" y="${H - 8}" class="ctick" text-anchor="${k === 0 ? 'start' : k === 2 ? 'end' : 'middle'}">${esc(i === DAYS - 1 ? 'Today' : shortDate(days[i].date))}</text>`)
    .join('');
  const groupDots = days
    .map((p, i) => (p.group === null ? '' : `<circle cx="${x(i).toFixed(1)}" cy="${y(p.group).toFixed(1)}" r="3" class="cgdot"/>`))
    .join('');
  const meDots = days
    .map((p, i) => (p.me === null ? '' : `<circle cx="${x(i).toFixed(1)}" cy="${y(p.me).toFixed(1)}" r="4.5" class="cmdot"/>`))
    .join('');

  const rowsTable = days
    .filter((d) => d.group !== null || d.me !== null)
    .map((d) => `<tr><td>${esc(nice(d.date))}</td><td class="n">${d.me === null ? '–' : esc(fmt(g, d.me))}</td><td class="n">${d.group === null ? '–' : esc(fmtAvg(g, d.group))}</td><td class="n">${d.n}</td></tr>`)
    .join('');
  const mine = days.filter((d) => d.me !== null).length;

  box.innerHTML = `${head}
  <p class="ckey"><span class="kme line"></span>You<span class="kavg line"></span>Group average<em class="kup">Higher on the chart is better</em></p>
  <div class="ctrend" tabindex="0" role="img" aria-label="${esc(`${g.name}, last 14 days: your score on ${mine} days against the group average. Use the left and right arrow keys to read each day.`)}">
   <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${grid}${xl}
    <path d="${path('group')}" class="cgline"/>${groupDots}
    <path d="${path('me')}" class="cmline"/>${meDots}
    <line class="ccross" y1="${T}" y2="${T + ph}" x1="0" x2="0" visibility="hidden"/>
   </svg>
   <div class="ctip" hidden></div>
  </div>
  ${mine ? '' : `<p class="hint">You haven’t posted ${esc(g.name)} in the last 14 days, so only the group line shows.</p>`}
  <details class="ctable"><summary>See the numbers</summary><div class="scroll"><table><thead><tr><th>Day</th><th class="n">You</th><th class="n">Group average</th><th class="n">Players</th></tr></thead><tbody>${rowsTable}</tbody></table></div></details>`;

  // Hover / keyboard: a crosshair snaps to the nearest day and the tooltip lists both numbers.
  const wrap = box.querySelector<HTMLElement>('.ctrend')!, svg = wrap.querySelector('svg')!;
  const cross = svg.querySelector<SVGLineElement>('.ccross')!, tip = wrap.querySelector<HTMLElement>('.ctip')!;
  let at = -1;
  const showDay = (i: number) => {
    at = Math.max(0, Math.min(DAYS - 1, i));
    const p = days[at];
    cross.setAttribute('x1', String(x(at)));
    cross.setAttribute('x2', String(x(at)));
    cross.setAttribute('visibility', 'visible');
    tip.replaceChildren();
    const h = document.createElement('b');
    h.textContent = at === DAYS - 1 ? 'Today' : nice(p.date);
    tip.append(h);
    for (const [cls, label, v, avg] of [
      ['me', 'You', p.me, false],
      ['avg', 'Group average', p.group, true],
    ] as const) {
      const r = document.createElement('span');
      r.className = 'ctr ' + cls;
      const val = document.createElement('strong');
      val.textContent = v === null ? '–' : avg ? fmtAvg(g, v) : fmt(g, v);
      r.append(val, document.createTextNode(' ' + label + (avg && p.n ? ` (${p.n} ${p.n === 1 ? 'player' : 'players'})` : '')));
      tip.append(r);
    }
    tip.hidden = false;
    const px = (x(at) / W) * wrap.clientWidth;
    tip.style.left = Math.max(4, Math.min(wrap.clientWidth - tip.offsetWidth - 4, px + 12)) + 'px';
  };
  const hide = () => {
    cross.setAttribute('visibility', 'hidden');
    tip.hidden = true;
  };
  wrap.addEventListener('pointermove', (e) => {
    const r = svg.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * W;
    showDay(Math.round(((sx - L) / pw) * (DAYS - 1)));
  });
  wrap.addEventListener('pointerleave', hide);
  wrap.addEventListener('blur', hide);
  wrap.addEventListener('focus', () => showDay(at < 0 ? DAYS - 1 : at));
  wrap.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      showDay((at < 0 ? DAYS - 1 : at) + (e.key === 'ArrowLeft' ? -1 : 1));
    } else if (e.key === 'Escape') hide();
  });
}

const shortDate = (s: string) => {
  const [, m, d] = s.split('-').map(Number);
  return new Date(2000, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

// The trend is drawn to the card's real width, so redraw it when the window size changes.
let resizeT = 0;
window.addEventListener('resize', () => {
  clearTimeout(resizeT);
  resizeT = window.setTimeout(() => {
    const g = current ? G(current) : undefined;
    if (g && !$('#cmp').hidden) drawTrend(current, g);
  }, 150);
});
