import { nice } from '../core/dates';
import { esc, plural } from '../core/format';
import { inviteUrl, parseInvite, sortGroups } from '../core/groups';
import { backend } from '../data/backend';
import { nameOf, S } from '../state';
import { $, avatar, input, toast } from './dom';

/** The default name offered when moving the original hub: "Tyler’s friends". */
const defaultHubName = () => (nameOf(S.uid).split(' ')[0] || 'Our') + '’s friends';

const errText = (err: unknown) => (err as Error)?.message || 'no permission';

/** Sidebar chip and phone top-bar button: the group you're looking at. */
export function renderGroupChip() {
  const on = !!S.gid;
  $('#grChip').hidden = !on;
  $('#topGr').hidden = !on;
  if (!on) return;
  $('#grChipName').textContent = S.groupName;
  $('#grChipL').textContent = S.groups.length > 1 ? `Your group · ${S.groups.length} groups` : 'Your group';
  $('#topGrName').textContent = S.groupName;
  $('#topGr').setAttribute('aria-label', 'Group: ' + S.groupName);
}

/** The card for moving the original hub into a group (original admin only). */
function moveCard(where: 'welcome' | 'group') {
  if (S.oldHub === 'move')
    return `<form class="claim movecard" data-move="${where}">
      <h2>Move everyone into a group</h2>
      <p>The hub now works in groups. Everyone’s scores, games, Ranked seasons and settings move into one group that you run, and nothing is lost. Takes a few seconds. Friends just refresh afterwards.</p>
      <label for="mv-${where}">Group name</label><input id="mv-${where}" maxlength="40" value="${esc(defaultHubName())}" autocomplete="off">
      <p class="hint bad" data-movehint></p>
      <button class="btn big" type="submit">Move everyone into the group</button>
    </form>`;
  if (S.oldHub === 'copy' && S.gid === 'main' && where === 'group')
    return `<form class="slip grcard movecard" data-move="copy">
      <h2>Copy from the old hub</h2>
      <p class="hint">Copies anything from before groups that isn’t in this group yet (for example a score posted from an old open tab). Nothing already here is changed.</p>
      <p class="hint bad" data-movehint></p>
      <button class="btn ghost" type="submit">Copy anything missing</button>
    </form>`;
  return '';
}

/** The welcome screen for someone signed in who isn't in a group yet. */
export function showWelcome(wait: boolean) {
  $('#welcome').hidden = false;
  $('#wcMove').innerHTML = S.oldHub === 'move' ? moveCard('welcome') : wait ? `<div class="claim"><h2>Moving into groups</h2><p>The hub is being moved into groups by its admin. Check back in a few minutes, then refresh this page.</p><button type="button" class="btn" data-reload="1">Refresh</button></div>` : '';
  // While the original hub is waiting to move, its players shouldn't start a new group by mistake.
  $('#wcNewForm').hidden = wait || S.oldHub === 'move';
}

/** The Group screen (#group). */
export function renderGroup() {
  if (!S.gid) return;
  const ids = Object.keys(S.players);
  const admin = S.isOwner;
  $('#grTitle').textContent = S.groupName;
  $('#grLede').textContent = `${plural(ids.length, 'member')} · ${admin ? 'You’re the admin.' : 'Admin: ' + (S.ownerId ? nameOf(S.ownerId) : 'nobody yet') + '.'}`;
  $('#grMove').innerHTML = moveCard('group');

  const link = S.code ? inviteUrl(location.origin + location.pathname, S.gid, S.code) : '';
  input('#grLink').value = link;
  $('#grInvNote').innerHTML = `Anyone with this link can join <b>${esc(S.groupName)}</b>. Send it only to people you want in the group.`;
  $('#grResetWrap').hidden = !admin;

  $('#grMembers').innerHTML = ids
    .sort((a, b) => +(b === S.ownerId) - +(a === S.ownerId) || nameOf(a).localeCompare(nameOf(b)))
    .map((id) => {
      const p = S.players[id];
      const tags = (id === S.ownerId ? '<i class="rtag">Admin</i>' : '') + (id === S.uid ? '<span class="you">you</span>' : '');
      return `<li>${avatar(id)}<div class="grwho"><a class="plink" href="#player-${encodeURIComponent(id)}">${esc(nameOf(id))}</a>${tags}<small>${p.since ? 'Joined ' + esc(nice(p.since)) : 'Founding member'}</small></div>${
        admin && id !== S.uid ? `<button type="button" class="btn ghost sm" data-rmmember="${esc(id)}">Remove</button>` : ''
      }</li>`;
    })
    .join('');

  $('#grAdmin').hidden = !admin;
  const nm = input('#grName');
  if (document.activeElement !== nm) nm.value = S.groupName;

  $('#grList').innerHTML = sortGroups(S.groups, S.gid)
    .map(
      (g) =>
        `<li><span class="grgn">${esc(g.name)}</span>${
          g.id === S.gid ? '<span class="grnow">Showing</span>' : `<button type="button" class="btn ghost sm" data-switch="${esc(g.id)}">Switch</button>`
        }</li>`,
    )
    .join('');

  const others = ids.some((id) => id !== S.uid);
  const blocked = admin && others;
  $<HTMLButtonElement>('#grLeave').disabled = blocked;
  $('#grLeaveNote').textContent = blocked
    ? 'You’re the admin, so you can’t leave while other people are in the group.'
    : 'Your own score history stays with you if you leave.';
}

/* ---------- Actions ---------- */

/** A small "Are you sure?" box. Resolves true if confirmed (the action runs inside, so errors show in the box). */
function ask(title: string, note: string, yes: string, danger: boolean, run: () => Promise<unknown>) {
  const dlg = $<HTMLDialogElement>('#grDlg');
  $('#gdTitle').textContent = title;
  $('#gdNote').textContent = note;
  $('#gdHint').textContent = '';
  const b = $<HTMLButtonElement>('#gdYes');
  b.textContent = yes;
  b.className = 'btn big' + (danger ? ' danger' : '');
  b.onclick = async () => {
    b.disabled = true;
    try {
      await run();
      dlg.close();
    } catch (err) {
      $('#gdHint').textContent = 'Couldn’t do that: ' + errText(err) + '.';
    } finally {
      b.disabled = false;
    }
  };
  dlg.showModal();
  $('#gdNo').focus();
}

async function copyLink() {
  const el = input('#grLink');
  try {
    await navigator.clipboard.writeText(el.value);
    toast('Invite link copied');
  } catch {
    el.select();
    toast('Press Ctrl+C (or long-press → Copy) to copy the link');
  }
}

/** Make-a-group and join-a-group forms (on the welcome screen and the Group screen). */
function wireForms(newForm: string, newInput: string, newHint: string, joinForm: string, joinInput: string, joinHint: string) {
  $(newForm).addEventListener('submit', async (e) => {
    e.preventDefault();
    const h = $(newHint), btn = $(newForm).querySelector('button')!;
    h.textContent = '';
    if (!input(newInput).value.trim()) {
      h.textContent = 'Give your group a name.';
      return;
    }
    btn.disabled = true;
    try {
      await backend().createGroup(input(newInput).value);
    } catch (err) {
      h.textContent = 'Couldn’t make it: ' + errText(err) + '.';
    } finally {
      btn.disabled = false;
    }
  });
  $(joinForm).addEventListener('submit', async (e) => {
    e.preventDefault();
    const h = $(joinHint), btn = $(joinForm).querySelector('button')!;
    h.textContent = '';
    const inv = parseInvite(input(joinInput).value);
    if (!inv) {
      h.textContent = 'That doesn’t look like an invite link. Paste the whole link your friend sent.';
      return;
    }
    if (inv.gid === S.gid) {
      h.textContent = 'You’re already in that group.';
      return;
    }
    btn.disabled = true;
    try {
      await backend().joinGroup(inv.gid, inv.code);
    } catch (err) {
      h.textContent = errText(err) + '.';
    } finally {
      btn.disabled = false;
    }
  });
}

/** Ask "Join this group?" for an invite link that was opened. */
export function offerJoin(gid: string, code: string, done: () => void) {
  if (S.groups.some((g) => g.id === gid)) {
    done();
    if (gid !== S.gid) backend().switchGroup(gid).catch((err) => toast(errText(err)));
    return;
  }
  const dlg = $<HTMLDialogElement>('#joinDlg');
  $('#jHint').textContent = '';
  $<HTMLButtonElement>('#jYes').onclick = async () => {
    const b = $<HTMLButtonElement>('#jYes');
    b.disabled = true;
    try {
      done();
      await backend().joinGroup(gid, code);
    } catch (err) {
      $('#jHint').textContent = errText(err) + '.';
    } finally {
      b.disabled = false;
    }
  };
  $<HTMLButtonElement>('#jNo').onclick = () => dlg.close();
  dlg.onclose = done;
  dlg.showModal();
}

async function runMove(form: HTMLFormElement) {
  const h = form.querySelector<HTMLElement>('[data-movehint]')!, btn = form.querySelector('button')!;
  const name = form.querySelector('input')?.value || defaultHubName();
  h.textContent = '';
  btn.disabled = true;
  const label = btn.textContent;
  btn.textContent = 'Moving… keep this page open';
  try {
    await backend().moveOldHub(name);
  } catch (err) {
    h.textContent = 'Couldn’t finish: ' + errText(err) + '. Nothing was lost; try again. Have the new Firestore rules been published?';
  } finally {
    btn.disabled = false;
    btn.textContent = label;
  }
}

export function wireGroup(openRemove: (id: string) => void) {
  wireForms('#wcNewForm', '#wcNew', '#wcNewHint', '#wcJoinForm', '#wcJoin', '#wcJoinHint');
  wireForms('#grNewForm', '#grNew', '#grNewHint', '#grJoinForm', '#grJoin', '#grJoinHint');
  $('#grCopy').addEventListener('click', copyLink);
  input('#grLink').addEventListener('focus', () => input('#grLink').select());
  $('#grReset').addEventListener('click', () =>
    ask('Reset the invite link?', 'The current link stops working and a new one is made. Nobody already in the group is removed.', 'Reset link', false, async () => {
      await backend().resetInvite();
      toast('New invite link ready');
    }),
  );
  $('#grRename').addEventListener('submit', async (e) => {
    e.preventDefault();
    const h = $('#grRenHint');
    h.textContent = '';
    try {
      await backend().renameGroup(input('#grName').value);
      input('#grName').blur();
      toast('Group name saved');
    } catch (err) {
      h.textContent = 'Couldn’t save: ' + errText(err) + '.';
    }
  });
  $('#grLeave').addEventListener('click', () =>
    ask(
      `Leave ${S.groupName}?`,
      'You’ll stop seeing this group’s leaderboards. Scores you already posted stay on its past results, and your own score history stays with you. To come back you’ll need a new invite link.',
      'Leave group',
      true,
      () => backend().leaveGroup(),
    ),
  );
  $('#gdNo').addEventListener('click', () => $<HTMLDialogElement>('#grDlg').close());
  $('#wcOut').addEventListener('click', () => $('#signOut').click());
  document.addEventListener('submit', (e) => {
    const f = e.target as HTMLFormElement;
    if (!f.dataset?.move) return;
    e.preventDefault();
    runMove(f);
  });
  document.addEventListener('click', (e) => {
    const t = (e.target as Element).closest('button');
    if (!t) return;
    if (t.dataset.reload) location.reload();
    else if (t.dataset.switch) backend().switchGroup(t.dataset.switch).catch((err) => toast(errText(err)));
    else if (t.dataset.rmmember) openRemove(t.dataset.rmmember);
  });
}
