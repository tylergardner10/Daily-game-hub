import { nice } from '../core/dates';
import { esc, plural } from '../core/format';
import { addable, codeProblem, emailProblem, inviteUrl, normalizeCode, normalizeEmail, parseInvite, sortGroups, suggestCode } from '../core/groups';
import { backend } from '../data/backend';
import { nameOf, S } from '../state';
import { $, avatar, avatarOf, input, toast } from './dom';

/** The name offered when turning groups on: "Tyler’s friends". */
const defaultHubName = () => (nameOf(S.uid).split(' ')[0] || 'Our') + '’s friends';
/** The code offered when turning groups on: "TYLER". */
const defaultHubCode = () => suggestCode(nameOf(S.uid).split(' ')[0] || 'friends');

const errText = (err: unknown) => (err as Error)?.message || 'no permission';

/** Sidebar chip and phone top-bar button: the group you're looking at. Hidden until groups are on. */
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

/** "Turn on groups" (on your profile, original admin only, while everyone shares one hub). */
export function renderTurnOn() {
  const el = $('#meGroups');
  if (S.oldHub !== 'move') {
    el.innerHTML = '';
    return;
  }
  if (el.querySelector('form')) return; // keep what's being typed
  el.innerHTML = `<form class="claim movecard" data-move="on">
    <h2>Turn on groups</h2>
    <p>Right now everyone on the site shares one hub. Turning on groups moves everyone into one group that you run, with every score, game, Ranked season and setting. Nothing is lost. After that, new people join by typing your group’s code the first time they sign in, and others can make their own groups.</p>
    <p class="hint">Only you see this. It can’t be turned back off from the page.</p>
    <div class="mvgrid">
     <div><label for="mvName">Group name</label><input id="mvName" maxlength="40" value="${esc(defaultHubName())}" autocomplete="off"></div>
     <div><label for="mvCode">Group code</label><input id="mvCode" class="codein" maxlength="20" value="${esc(defaultHubCode())}" autocomplete="off" autocapitalize="characters" spellcheck="false"></div>
    </div>
    <p class="hint">The code is what new people type to join: 4 to 20 letters or numbers. You can change it later.</p>
    <p class="hint bad" data-movehint></p>
    <button class="btn big" type="submit">Turn on groups</button>
  </form>`;
}

/** After groups are on: copy anything still missing from the shared hub (original admin, in 'main'). */
function copyCard() {
  return S.oldHub === 'copy' && S.gid === 'main'
    ? `<form class="slip grcard movecard" data-move="copy">
      <h2>Copy from the old hub</h2>
      <p class="hint">Copies anything from before groups that isn’t in this group yet (for example a score posted from a page that was left open). Nothing already here is changed.</p>
      <p class="hint bad" data-movehint></p>
      <button class="btn ghost" type="submit">Copy anything missing</button>
    </form>`
    : '';
}

/** The welcome screen for someone signed in who isn't in a group yet (groups are on). */
export function showWelcome() {
  $('#welcome').hidden = false;
}

/** The Group screen (#group). */
export function renderGroup() {
  $('.grgrid').hidden = !S.gid;
  if (!S.gid) {
    $('#grTitle').textContent = 'Groups';
    $('#grLede').textContent = 'Groups aren’t turned on yet. Everyone shares one hub for now.';
    $('#grMove').innerHTML = '';
    return;
  }
  const ids = Object.keys(S.players);
  const admin = S.isOwner;
  $('#grTitle').textContent = S.groupName;
  $('#grLede').textContent = `${plural(ids.length, 'member')} · ${admin ? 'You’re the admin.' : 'Admin: ' + (S.ownerId ? nameOf(S.ownerId) : 'nobody yet') + '.'}`;
  $('#grMove').innerHTML = copyCard();

  $('#grInvNote').innerHTML = `New people type this code the first time they sign in to join <b>${esc(S.groupName)}</b>. Give it only to people you want in the group.`;
  $('#grCode').textContent = S.code || '–';
  input('#grLink').value = S.code ? inviteUrl(location.origin + location.pathname, S.code) : '';
  $('#grCodeForm').hidden = !admin;
  const nc = input('#grNewCode');
  if (document.activeElement !== nc) nc.value = S.code;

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

  $('#grAdd').hidden = !admin;
  if (admin) renderAdd();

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

  const blocked = admin && ids.some((id) => id !== S.uid);
  $<HTMLButtonElement>('#grLeave').disabled = blocked;
  $('#grLeaveNote').textContent = blocked
    ? 'You’re the admin, so you can’t leave while other people are in the group.'
    : 'Your own score history stays with you if you leave.';
}

/** Loading the list of everyone who has signed in: '' not started, 'busy', 'done', or why it failed. */
let everyone = '';

/** "Add people" (admin only): pick from everyone who has signed in (site owner only), or add a Google email. */
function renderAdd() {
  const pick = S.siteOwner;
  $('#grPick').hidden = !pick;
  if (pick) {
    if (!S.everyone && everyone === '') {
      everyone = 'busy';
      backend()
        .loadEveryone()
        .then(() => (everyone = 'done'))
        .catch((err) => (everyone = 'Couldn’t load the list: ' + errText(err) + '.'))
        .finally(renderAdd);
    }
    const search = input('#grFind').value;
    const list = S.everyone ? addable(S.everyone, S.players, search) : null;
    $('#grPickList').innerHTML = !list
      ? `<li class="grnone">${esc(everyone === 'busy' || everyone === '' ? 'Loading…' : everyone)}</li>`
      : list.length
        ? list
            .map(
              ([id, p]) =>
                `<li>${avatarOf(p, ((p.name || '?').trim()[0] || '?').toUpperCase())}<div class="grwho"><b class="grnm">${esc(p.name || 'Player')}</b></div><button type="button" class="btn sm" data-addmember="${esc(id)}">Add</button></li>`,
            )
            .join('')
        : `<li class="grnone">${search.trim() ? 'Nobody by that name who isn’t in the group already.' : 'Everyone who has signed in is already in this group.'}</li>`;
  }
  $('#grWait').hidden = !S.invites.length;
  $('#grWaitList').innerHTML = S.invites
    .map(
      (e) =>
        `<li>${avatarOf(undefined, '@')}<div class="grwho"><b class="grnm">${esc(e)}</b><small>Joins the group when they sign in</small></div><button type="button" class="btn ghost sm" data-uninvite="${esc(e)}">Cancel</button></li>`,
    )
    .join('');
}

/* ---------- Actions ---------- */

/** A small "Are you sure?" box. The action runs inside it, so errors show in the box. */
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

async function copyText(text: string, what: string, el?: HTMLInputElement) {
  try {
    await navigator.clipboard.writeText(text);
    toast(what + ' copied');
  } catch {
    el?.select();
    toast('Press Ctrl+C (or long-press → Copy) to copy it');
  }
}

/** Make-a-group and join-a-group forms (on the welcome screen and the Group screen). */
function wireForms(f: { newForm: string; newName: string; newCode: string; newHint: string; joinForm: string; joinInput: string; joinHint: string }) {
  // Suggest a code from the name until the code box is typed in.
  let typed = false;
  input(f.newCode).addEventListener('input', () => (typed = true));
  input(f.newName).addEventListener('input', () => {
    if (!typed) input(f.newCode).value = input(f.newName).value.trim() ? suggestCode(input(f.newName).value) : '';
  });
  $(f.newForm).addEventListener('submit', async (e) => {
    e.preventDefault();
    const h = $(f.newHint), btn = $(f.newForm).querySelector('button')!;
    h.textContent = '';
    if (!input(f.newName).value.trim()) {
      h.textContent = 'Give your group a name.';
      return;
    }
    const why = codeProblem(normalizeCode(input(f.newCode).value));
    if (why) {
      h.textContent = why;
      return;
    }
    btn.disabled = true;
    try {
      await backend().createGroup(input(f.newName).value, input(f.newCode).value);
    } catch (err) {
      h.textContent = 'Couldn’t make it: ' + errText(err) + '.';
    } finally {
      btn.disabled = false;
    }
  });
  $(f.joinForm).addEventListener('submit', async (e) => {
    e.preventDefault();
    const h = $(f.joinHint), btn = $(f.joinForm).querySelector('button')!;
    h.textContent = '';
    const code = parseInvite(input(f.joinInput).value);
    if (!code) {
      h.textContent = 'Type the group’s code (4 to 20 letters or numbers).';
      return;
    }
    if (code === S.code) {
      h.textContent = 'You’re already in that group.';
      return;
    }
    btn.disabled = true;
    try {
      await backend().joinGroup(code);
    } catch (err) {
      h.textContent = errText(err) + '.';
    } finally {
      btn.disabled = false;
    }
  });
}

/** Ask "Join this group?" for an invite link that was opened. */
export function offerJoin(code: string, done: () => void) {
  if (code === S.code) {
    done();
    return;
  }
  const dlg = $<HTMLDialogElement>('#joinDlg');
  $('#jHint').textContent = '';
  $('#jNote').textContent = `You’ve been invited to the group with the code ${code}. Once you join, you’ll see its leaderboards, and the scores you post count there from today.`;
  $<HTMLButtonElement>('#jYes').onclick = async () => {
    const b = $<HTMLButtonElement>('#jYes');
    b.disabled = true;
    try {
      done();
      await backend().joinGroup(code);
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
  const copy = form.dataset.move === 'copy';
  const name = copy ? S.groupName : input('#mvName').value;
  const code = copy ? S.code : normalizeCode(input('#mvCode').value);
  h.textContent = '';
  const why = copy ? '' : codeProblem(code);
  if (why) {
    h.textContent = why;
    return;
  }
  btn.disabled = true;
  const label = btn.textContent;
  btn.textContent = copy ? 'Copying…' : 'Turning on… keep this page open';
  try {
    await backend().moveOldHub(name, code);
  } catch (err) {
    h.textContent = 'Couldn’t finish: ' + errText(err) + '. Nothing was lost; try again.';
  } finally {
    btn.disabled = false;
    btn.textContent = label;
  }
}

export function wireGroup(openRemove: (id: string) => void) {
  wireForms({ newForm: '#wcNewForm', newName: '#wcNew', newCode: '#wcNewCode', newHint: '#wcNewHint', joinForm: '#wcJoinForm', joinInput: '#wcJoin', joinHint: '#wcJoinHint' });
  wireForms({ newForm: '#grNewForm', newName: '#grNew', newCode: '#grNewCode2', newHint: '#grNewHint', joinForm: '#grJoinForm', joinInput: '#grJoin', joinHint: '#grJoinHint' });
  $('#grCopyCode').addEventListener('click', () => copyText(S.code, 'Group code'));
  $('#grCopy').addEventListener('click', () => copyText(input('#grLink').value, 'Invite link', input('#grLink')));
  input('#grLink').addEventListener('focus', () => input('#grLink').select());
  $('#grCodeForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const h = $('#grCodeHint'), code = normalizeCode(input('#grNewCode').value);
    h.textContent = '';
    const why = codeProblem(code);
    if (why) {
      h.textContent = why;
      return;
    }
    if (code === S.code) return;
    try {
      await backend().setCode(code);
      input('#grNewCode').blur();
      toast('New code saved: ' + code);
    } catch (err) {
      h.textContent = 'Couldn’t save: ' + errText(err) + '.';
    }
  });
  input('#grFind').addEventListener('input', renderAdd);
  $('#grEmailForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const h = $('#grEmailHint'), btn = $('#grEmailForm').querySelector('button')!;
    const email = normalizeEmail(input('#grEmail').value), why = emailProblem(email);
    h.textContent = why;
    if (why) return;
    btn.disabled = true;
    try {
      await backend().addByEmail(email);
      input('#grEmail').value = '';
      toast(`Added ${email}. They’ll be in the group when they sign in.`);
    } catch (err) {
      h.textContent = 'Couldn’t add them: ' + errText(err) + '.';
    } finally {
      btn.disabled = false;
    }
  });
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
      'You’ll stop seeing this group’s leaderboards. Scores you already posted stay on its past results, and your own score history stays with you. To come back you’ll need the group’s code.',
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
    if (t.dataset.switch) backend().switchGroup(t.dataset.switch).catch((err) => toast(errText(err)));
    else if (t.dataset.rmmember) openRemove(t.dataset.rmmember);
    else if (t.dataset.addmember) {
      const id = t.dataset.addmember, name = S.everyone?.[id]?.name || 'them';
      t.disabled = true;
      backend()
        .addMember(id)
        .then(() => toast(`Added ${name} to ${S.groupName}`))
        .catch((err) => {
          t.disabled = false;
          toast('Couldn’t add them: ' + errText(err));
        });
    } else if (t.dataset.uninvite) {
      const email = t.dataset.uninvite;
      t.disabled = true;
      backend()
        .cancelInvite(email)
        .then(() => toast(`${email} won’t be added`))
        .catch((err) => {
          t.disabled = false;
          toast('Couldn’t cancel: ' + errText(err));
        });
    }
  });
}
