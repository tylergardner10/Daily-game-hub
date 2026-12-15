import { today } from '../core/dates';
import { better, esc, fmt, key, plural } from '../core/format';
import { BANK, KIND } from '../core/games';
import { backend } from '../data/backend';
import { allIds, currentRanked, favsOf, G, iLike, isRanked, likeCount, nameOf, ownerName, S, thisWeek } from '../state';
import { miniBoard } from './boards';
import { $, HEART, playUrl, RANK_CHIP, toast } from './dom';
import { fillSelect } from './post';

const matches = (id: string, q: string) => {
  const g = G(id)!;
  return key(g.name + ' ' + (g.cat || '') + ' ' + (g.blurb || '')).includes(q);
};

/** Games whose leaderboard dropdown is open. Stays open while you switch tabs or search. */
const open = new Set<string>();

/** Open or close a game's leaderboard dropdown. */
export function toggleGameBoard(id: string) {
  if (open.has(id)) open.delete(id);
  else open.add(id);
  renderGames();
}

function card(id: string) {
  const g = G(id)!, t = today(), onList = !!S.ours[id];
  const ts = S.scores.filter((s) => s.date === t && s.game === id).sort((a, b) => better(g, a.value, b.value));
  const mine = ts.find((s) => s.uid === S.uid);
  const url = playUrl(g.url), n = likeCount(id), isOpen = open.has(id);
  // In weekly mode the ranked games come from the rotation (Ranked tab), so there is no per-game switch.
  const badge = S.isOwner && !thisWeek()
    ? `<button type="button" class="rtog" data-rank="${esc(id)}" aria-pressed="${isRanked(id)}">Ranked</button>`
    : isRanked(id)
      ? RANK_CHIP
      : '';
  const todayLine = onList
    ? `<p class="gtoday"><span>${
        ts.length
          ? `Today’s best <b>${esc(fmt(g, ts[0].value))}</b><span class="xs"> by ${esc(nameOf(ts[0].uid))} · ${ts.length} played</span>`
          : S.hiddenToday[id]
            ? 'Scores hidden until you post'
            : 'Nobody has posted today'
      }</span>${mine ? `<span class="mine"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>You: ${esc(fmt(g, mine.value))}</span>` : ''}</p>`
    : '';
  return `<article class="gr"><div class="gmain"><div class="gname"><h3><button type="button" class="glink" data-gopen="${esc(id)}" aria-expanded="${isOpen}">${esc(g.name)}</button></h3>${badge}${
    S.view === 'bank' && onList ? '<span class="onlist">Has a board</span>' : ''
  }</div>
  ${g.blurb ? `<p class="gdesc">${esc(g.blurb)}</p>` : ''}<p class="gmeta">${g.cat ? esc(g.cat) + '<span class="xs"> · ' : '<span class="xs">'}${esc(KIND[g.type])}</span></p>${todayLine}<div class="glinks"><button type="button" class="gboard" data-gopen="${esc(id)}" aria-expanded="${isOpen}">${isOpen ? 'Hide leaderboard' : 'Leaderboard'}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>${
    S.isOwner && onList && BANK[id] ? `<button type="button" class="grm" data-rmgame="${esc(id)}">Remove leaderboard</button>` : ''
  }</div></div>
  <div class="gacts"><button class="heart" type="button" data-like="${esc(id)}" aria-pressed="${iLike(id)}" aria-label="Favorite ${esc(g.name)}">${HEART}${n || ''}</button>${
    url ? `<a class="btn ghost" href="${esc(url)}" target="_blank" rel="noopener">Play</a>` : ''
  }${
    mine
      ? `<button class="btn ghost" type="button" data-post="${esc(id)}" aria-label="Edit your ${esc(g.name)} score">Edit</button>`
      : `<button class="btn" type="button" data-post="${esc(id)}">Post<span class="xs">&nbsp;score</span></button>`
  }</div>${isOpen ? `<div class="gdrop">${miniBoard(id)}</div>` : ''}</article>`;
}

/** The Games screen: Ranked games, Favorites, All games. */
export function renderGames() {
  const qr = $<HTMLInputElement>('#q').value.trim(), q = key(qr);
  const rankedList = Object.keys(S.ours).filter(isRanked);
  const favIds = [...new Set(favsOf(S.uid))].filter((id) => G(id));
  $('#nRanked').textContent = String(rankedList.length || '');
  $('#nFavs').textContent = String(favIds.length || '');
  $('#nBank').textContent = String(allIds().length);

  let ids = S.view === 'ranked' ? rankedList : S.view === 'favs' ? favIds : allIds();
  if (q) ids = ids.filter((id) => matches(id, q));
  const cats: Record<string, number> = {};
  for (const id of ids) {
    const c = G(id)!.cat || 'Other';
    cats[c] = (cats[c] || 0) + 1;
  }
  if (S.gcat !== 'all' && !cats[S.gcat]) S.gcat = 'all';
  const cl = Object.keys(cats).sort();
  const chips = $('#cchips');
  chips.hidden = cl.length < 2;
  chips.innerHTML = ([['all', 'All', ids.length], ...cl.map((c) => [c, c, cats[c]])] as [string, string, number][])
    .map(([v, l, n]) => `<button type="button" data-cat="${esc(v)}" aria-pressed="${S.gcat === v}">${esc(l)}<small>${n}</small></button>`)
    .join('');
  if (S.gcat !== 'all') ids = ids.filter((id) => (G(id)!.cat || 'Other') === S.gcat);

  const byName = (a: string, b: string) => G(a)!.name.localeCompare(G(b)!.name);
  ids.sort(S.view === 'bank' ? byName : (a, b) => likeCount(b) - likeCount(a) || byName(a, b));
  $('#gnote').textContent = S.view === 'bank' && !q ? 'Posting a score for a game gives it a leaderboard.' : '';

  const list = $('#glist');
  if (!ids.length) {
    const tabName = S.view === 'ranked' ? 'Ranked games' : 'Favorites';
    const elsewhere = q ? allIds().filter((id) => matches(id, q)).length : 0;
    const emptyMsg =
      S.view === 'favs'
        ? '<p>Tap the heart on any game to keep it here.</p>'
        : S.view === 'ranked'
          ? `<p>No ranked games yet. ${S.isOwner ? 'Turn on “Ranked” for any game in All games.' : esc(ownerName()) + ' picks them.'}</p><button type="button" class="btn ghost" data-goview="bank">Browse all games</button>`
          : '<p>No games yet.</p>';
    list.innerHTML = `<div class="gempty">${
      q
        ? `<p>No games match “${esc(qr)}”${S.view !== 'bank' ? ' in ' + tabName : ''}.</p>${
            S.view !== 'bank' && elsewhere ? `<p><button type="button" class="btn ghost" data-goview="bank">See ${elsewhere} in All games</button></p>` : ''
          }<button type="button" class="btn" data-add="${esc(qr)}">Add “${esc(qr)}” as a new game</button>`
        : emptyMsg
    }</div>`;
    fillSelect();
    return;
  }
  const sec = (title: string, l: string[]) =>
    `<section class="gsec">${title ? `<h2>${esc(title)}<small>${l.length}</small></h2>` : ''}${l.map(card).join('')}</section>`;
  if (S.view === 'bank' && S.gcat === 'all' && !q) {
    const by: Record<string, string[]> = {};
    for (const id of ids) (by[G(id)!.cat || 'Other'] ??= []).push(id);
    list.innerHTML = Object.keys(by).sort().map((c) => sec(c, by[c])).join('');
  } else list.innerHTML = sec('', ids);
  fillSelect();
}

/* ---------- Admin: remove a game's leaderboard ---------- */

let removing = '';

/** Why a game can't be removed right now, or '' if it can. */
function removeBlock(id: string) {
  const name = G(id)!.name;
  if (currentRanked().includes(id) || S.rankedIds.includes(id)) return `${name} is a ranked game right now. Take it out of the ranked games first.`;
  if (S.weekly?.rot.some((g) => g.includes(id))) return `${name} is in the weekly rotation. Take it out in Ranked › Weekly rotation first.`;
  return '';
}

/** Admin: ask before taking a game off the leaderboards. */
export function openRemoveGame(id: string) {
  if (!S.isOwner || !S.ours[id] || !BANK[id]) return;
  removing = id;
  const name = G(id)!.name;
  const n = S.allScores.filter((s) => s.game === id).length;
  const block = removeBlock(id);
  $('#rmTitle').textContent = `Remove the ${name} leaderboard?`;
  $('#rmNote').textContent =
    `${name} comes off the Leaderboards tab. ` +
    (n ? `The ${S.liveFrom && S.oldState !== 'done' ? 'scores' : plural(n, 'score')} already posted are kept and still show in Stats and score history. ` : '') +
    `It stays in All games, and if anyone posts a ${name} score again, its leaderboard comes back.`;
  $('#rmHint').textContent = block;
  $<HTMLButtonElement>('#rmYes').disabled = !!block;
  $<HTMLDialogElement>('#rmDlg').showModal();
  $('#rmNo').focus();
}

export async function confirmRemoveGame() {
  const id = removing, name = G(id)?.name || id;
  const btn = $<HTMLButtonElement>('#rmYes');
  btn.disabled = true;
  try {
    await backend().removeGame(id);
    $<HTMLDialogElement>('#rmDlg').close();
    toast(`${name} was removed from the leaderboards`);
    renderGames();
  } catch (err) {
    $('#rmHint').textContent = 'Couldn’t remove: ' + ((err as Error)?.message || 'no permission') + '.';
  } finally {
    btn.disabled = !!removeBlock(id);
  }
}
