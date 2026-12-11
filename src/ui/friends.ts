import { nice } from '../core/dates';
import { esc, fmt, fmtAvg, plural } from '../core/format';
import { profile } from '../core/profile';
import { placesFor } from '../core/scoring';
import { favsOf, friendIds, G, nameOf, S } from '../state';
import { $, avatar, HEART, playUrl, toast, you } from './dom';
import { backend } from '../data/backend';
import { placeText, scoreActions } from './stats';

const profileOf = (id: string) => profile(id, S.scores, S.allScores, S.uid, G);
const favGames = (id: string) => favsOf(id).filter((g) => G(g));

/** The Friends screen: everyone's card, or one player's profile (#player-<uid>). */
export function renderFriends() {
  const on = !!S.profU;
  $('#flist').hidden = on;
  $('#fprof').hidden = !on;
  $('#fback').hidden = !on;
  if (!on) {
    $('#fTitle').textContent = 'Friends';
    $('#fLede').textContent = (S.gid ? `Everyone in ${S.groupName}. ` : '') + 'Tap anyone to see their scores, favorite games and stats.';
    const ids = friendIds()
      .map((id) => ({ id, p: profileOf(id) }))
      .sort((a, b) => +(b.id === S.uid) - +(a.id === S.uid) || b.p.list.length - a.p.list.length || nameOf(a.id).localeCompare(nameOf(b.id)));
    $('#flist').innerHTML = ids.length
      ? '<div class="fgrid">' +
        ids
          .map(({ id, p }) => {
            const favs = favGames(id);
            return `<a class="fcard" href="#player-${encodeURIComponent(id)}"><h3>${avatar(id)}<span class="ln">${esc(nameOf(id))}</span>${you(id)}</h3>
   <div class="fnums"><div><b>${p.list.length}</b><span>${p.list.length === 1 ? 'score' : 'scores'}</span></div><div><b>${p.wins}</b><span>daily ${p.wins === 1 ? 'win' : 'wins'}</span></div><div><b>${p.streak}</b><span>day streak</span></div></div>
   <div class="fmeta">${p.most ? 'Plays most: <b>' + esc(G(p.most[0])!.name) + '</b>' : 'No scores yet'}${
     favs.length ? '<br>Favorites: <b>' + esc(favs.slice(0, 3).map((g) => G(g)!.name).join(', ') + (favs.length > 3 ? ' +' + (favs.length - 3) : '')) + '</b>' : ''
   }</div>
   <span class="go">View profile →</span></a>`;
          })
          .join('') +
        '</div>'
      : `<div class="empty">${S.gid ? 'Nobody here yet. Give friends the group code from the Group screen.' : 'Nobody has signed in yet.'}</div>`;
    return;
  }

  const id = S.profU, p = profileOf(id), me = id === S.uid;
  $('#fAdmin').hidden = !S.isOwner || me || (!!S.gid && !S.players[id]);
  $('#fDel').textContent = S.gid ? 'Remove from group' : 'Delete player';
  $('#fAdminNote').textContent = S.gid
    ? 'Take this player out of the group, along with the scores they posted here. Their own history stays with them.'
    : 'Remove this player’s profile and all of their scores from the hub.';
  $('#fTitle').innerHTML = avatar(id, 'av hav') + esc(nameOf(id)) + you(id);
  const joined = S.gid && S.players[id]?.since ? 'Joined ' + S.groupName + ' ' + nice(S.players[id]!.since!) + '. ' : '';
  $('#fLede').textContent =
    S.gid && !S.players[id] ? 'No longer in this group.' : joined + (p.first ? 'Posting scores' + (S.gid ? ' here' : '') + ' since ' + nice(p.first) + '.' : 'No scores yet.');
  // Scores hidden until you post: one button per game opens Post with that game picked.
  const fHid = $('#fHid');
  fHid.hidden = !p.hidden.length;
  const hidLine = `${me ? '' : nameOf(id) + ' posted today in '}${p.hidden.map((g) => G(g)!.name).join(', ')}. Post yours to see ${p.hidden.length === 1 ? 'that score' : 'those scores'}.`;
  fHid.innerHTML =
    p.hidden.length === 1
      ? `<button type="button" class="hid" data-post="${esc(p.hidden[0])}">${esc(hidLine)}<span aria-hidden="true"> →</span></button>`
      : p.hidden.length
        ? `<p class="hid">${esc(hidLine)}</p><div class="hidbtns">${p.hidden
            .map((g) => `<button type="button" class="btn ghost" data-post="${esc(g)}">Post ${esc(G(g)!.name)}</button>`)
            .join('')}</div>`
        : '';
  const mp = p.most ? G(p.most[0]) : null;
  // "Most in X" only when one game clearly leads (no tie for the most wins).
  const byWins = Object.entries(p.per).sort((a, b) => b[1].wins - a[1].wins);
  const bestWin = byWins[0] && byWins[0][1].wins > (byWins[1]?.[1].wins ?? 0) ? byWins[0] : undefined;
  const nGames = Object.keys(p.per).length;
  $('#fTop').innerHTML = `<div class="stat hi"><span>Most played</span><b>${mp ? esc(mp.name) : 'None yet'}</b><span>${p.most ? plural(p.most[1].n, 'play') : 'Post a score to start'}</span></div>
  <div class="stat"><span>Scores posted</span><b>${p.list.length}</b><span>${plural(nGames, 'game')} · ${plural(p.days, 'day')}</span></div>
  <div class="stat"><span>Daily wins</span><b>${p.wins}</b><span>${bestWin ? 'Most in ' + esc(G(bestWin[0])!.name) : p.wins ? 'Spread across games' : 'First place on a day with 2+ players'}</span></div>
  <div class="stat"><span>Current streak</span><b>${plural(p.streak, 'day')}</b><span>Days in a row with a score</span></div>`;

  const favs = favGames(id);
  $('#fFavs').innerHTML = favs.length
    ? '<div class="favs">' +
      favs
        .map((gid) => {
          const x = G(gid)!, url = playUrl(x.url);
          return url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${HEART}${esc(x.name)}</a>` : `<span>${HEART}${esc(x.name)}</span>`;
        })
        .join('') +
      '</div>'
    : `<p class="hint">${me ? 'Tap the heart on any game on the Games screen to add it here.' : 'No favorites picked yet.'}</p>`;

  const rows = Object.entries(p.per).sort((a, b) => b[1].n - a[1].n || G(a[0])!.name.localeCompare(G(b[0])!.name));
  $('#fGames tbody').innerHTML = rows.length
    ? rows
        .map(([gid, r]) => {
          const g = G(gid)!;
          return `<tr><td><a class="plink" href="#game-${encodeURIComponent(gid)}"><b>${esc(g.name)}</b></a></td><td class="n">${r.n}</td><td class="n"><span>${esc(fmt(g, r.best))}${
            r.rec ? '<span class="rec">Group record</span>' : ''
          }</span></td><td class="n">${esc(fmtAvg(g, r.avg))}</td><td class="n">${r.wins}</td><td class="n"><span>${esc(fmt(g, r.lastS.value))} <span class="who">${esc(nice(r.lastS.date))}</span></span></td></tr>`;
        })
        .join('')
    : '<tr><td colspan="6">No scores yet.</td></tr>';

  const places = placesFor(S.scores, G);
  const hist = [...p.list].sort((a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0)).slice(0, 60);
  $('#fHist tbody').innerHTML = hist.length
    ? hist
        .map((s) => {
          const g = G(s.game);
          return `<tr><td>${esc(nice(s.date))}</td><td>${esc(g?.name || s.game)}</td><td class="n">${esc(fmt(g, s.value))}</td><td class="n">${esc(placeText(places[s.id]))}</td><td>${scoreActions(s)}</td></tr>`;
        })
        .join('')
    : '<tr><td colspan="5">No scores yet.</td></tr>';
}

/* ---------- Admin: remove someone from the group ---------- */

/** The player the "Remove from group?" box is open for. */
let removing = '';

/** Open the "Remove from the group?" box (for the player shown, or `id`). */
export function openDeletePlayer(id = S.profU) {
  if (!S.isOwner || !id || id === S.uid) return;
  removing = id;
  const n = S.allScores.filter((s) => s.uid === id).length;
  if (!S.gid) {
    // Before groups: deleting removes the player and everything they posted.
    $('#dTitle').textContent = `Delete ${nameOf(id)}?`;
    $('#dNote').textContent = `This removes ${nameOf(id)}’s profile (name, icon and favorites) and all ${plural(n, 'score')} they posted, so they drop off every leaderboard, the Ranked points and the stats. If they sign in again later, they start over as a new player.`;
  } else {
    $('#dTitle').textContent = `Remove ${nameOf(id)} from ${S.groupName}?`;
    $('#dNote').textContent = `${nameOf(id)} will no longer see this group, and the ${plural(n, 'score')} they posted here come off its leaderboards, Ranked points and stats. Their own score history and their other groups aren’t touched. They can come back only if someone gives them the group’s code.`;
  }
  $('#dYes').textContent = S.gid ? 'Remove from group' : 'Delete player';
  $('#dWarn').textContent = S.gid ? 'Their scores in this group can’t be brought back.' : 'This can’t be undone.';
  $('#dHint').textContent = '';
  $<HTMLDialogElement>('#delDlg').showModal();
  $('#dNo').focus();
}

export async function confirmDeletePlayer(after: () => void) {
  const id = removing, name = nameOf(id);
  if (!id) return;
  const btn = $<HTMLButtonElement>('#dYes');
  btn.disabled = true;
  try {
    await backend().removeMember(id);
    $<HTMLDialogElement>('#delDlg').close();
    toast(name + (S.gid ? ' was removed from the group' : ' was deleted'));
    after();
  } catch (err) {
    $('#dHint').textContent = 'Couldn’t remove them: ' + ((err as Error)?.message || 'no permission') + '. Have the new Firestore rules been published?';
  } finally {
    btn.disabled = false;
  }
}
