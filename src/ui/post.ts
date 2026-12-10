import { oldestOpenDate, today } from '../core/dates';
import { esc, failed, fmt } from '../core/format';
import { TYPE_SHORT } from '../core/games';
import { detectGame, parseScore } from '../core/parse';
import { validateScore } from '../core/validate';
import type { Score } from '../core/types';
import { backend, type ScoreDoc } from '../data/backend';
import { allIds, G, nameOf, S, scoreId } from '../state';
import { $, input, toast } from './dom';

const byName = (a: string, b: string) => G(a)!.name.localeCompare(G(b)!.name);
const sel = () => $<HTMLSelectElement>('#fGame');

/** Step 1: a button for each of the group's games. */
export function renderPick() {
  const cur = sel().value, t = today();
  $('#gpick').innerHTML = Object.keys(S.ours)
    .sort(byName)
    .map((id) => {
      const g = G(id)!;
      const m = S.scores.find((s) => s.uid === S.uid && s.game === id && s.date === t);
      return `<button type="button" data-pick="${esc(id)}" aria-pressed="${id === cur}" class="${m ? 'done' : ''}">${esc(g.name)}<small>${
        m ? 'Posted: ' + esc(fmt(g, m.value)) : esc(TYPE_SHORT[g.type])
      }</small></button>`;
    })
    .join('');
}

/** The "Playing something else?" list: the group's games, then the rest of the bank. */
export function fillSelect() {
  const s = sel(), cur = s.value;
  const opt = (id: string) => `<option value="${esc(id)}">${esc(G(id)!.name)}</option>`;
  const ours = Object.keys(S.ours).sort(byName);
  const rest = allIds().filter((id) => !S.ours[id]).sort(byName);
  s.innerHTML = `<optgroup label="Games with a board">${ours.map(opt).join('')}</optgroup><optgroup label="More from the game bank">${rest.map(opt).join('')}</optgroup>`;
  if (cur && G(cur)) s.value = cur;
  syncScoreField();
}

/** Label, placeholder and "Didn't solve it" box to suit the picked game. */
export function syncScoreField() {
  const g = G(sel().value), t = g?.type;
  renderPick();
  $('#picked').textContent = g ? g.name : '';
  const out = g?.max ? ' (out of ' + g.max.toLocaleString() + ')' : '';
  $('#fScoreL').textContent =
    t === 'guesses' ? 'Guesses it took' + out : t === 'correct' ? 'Number correct' + out : t === 'time' ? 'Time (m:ss)' : t === 'mistakes' ? 'Mistakes' : 'Score' + out;
  input('#fScore').placeholder = t === 'guesses' ? 'e.g. 3' : t === 'correct' ? 'e.g. 7' : t === 'time' ? 'e.g. 1:23' : t === 'mistakes' ? 'e.g. 1' : 'e.g. 842';
  const failWrap = $('#failWrap');
  failWrap.hidden = !(t === 'guesses' && g?.max);
  if (failWrap.hidden) input('#fFail').checked = false;
  input('#fScore').disabled = input('#fFail').checked;
  const d = input('#fDate');
  d.max = today();
  d.min = S.isOwner ? '' : oldestOpenDate();
}

/** Read pasted Share text: work out the game and fill in the score. */
export function onPaste() {
  const text = $<HTMLTextAreaElement>('#paste').value.trim(), h = $('#phint');
  h.className = 'hint';
  if (!text) {
    h.textContent = '';
    return;
  }
  const found = detectGame(text, [...Object.keys(S.ours), ...allIds()], G);
  const id = found || sel().value, g = G(id);
  if (!g) {
    h.className = 'hint bad';
    h.textContent = 'Couldn’t tell which game this is. Pick it below.';
    return;
  }
  sel().value = id;
  syncScoreField();
  const r = parseScore(text, id, g);
  if (!r) {
    h.className = 'hint bad';
    h.textContent = (found ? 'Looks like ' + g.name + ', but ' : '') + 'I couldn’t find a score. Type it below.';
    return;
  }
  if (r.fail) {
    input('#fFail').checked = true;
    input('#fScore').value = '';
  } else {
    input('#fFail').checked = false;
    input('#fScore').value = g.type === 'time' ? fmt(g, r.v) : String(r.v);
  }
  syncScoreField();
  h.className = 'hint ok';
  h.textContent = (found ? 'Read as ' + g.name : 'Game not named in the text, using ' + g.name) + ': ' + fmt(g, r.v) + (r.guess ? ' (best guess, check it)' : '') + '. Check it and save.';
}

/** Change the score box with the − and + buttons. */
export function step(dir: number) {
  const g = G(sel().value), box = input('#fScore');
  if (g?.type === 'time') {
    const m = box.value.match(/^(\d+):(\d{1,2})$/);
    const v = Math.max(0, (m ? +m[1] * 60 + +m[2] : 0) + dir * 5);
    box.value = fmt(g, v);
    return;
  }
  let v = Math.max(g?.type === 'guesses' ? 1 : 0, (Number(box.value) || 0) + dir);
  if (g?.max) v = Math.min(g.max, v);
  box.value = String(v);
}

export function pick(id: string) {
  sel().value = id;
  input('#fScore').value = '';
  input('#fFail').checked = false;
  syncScoreField();
  focusScoreBox();
}

export function focusScoreBox() {
  if (matchMedia('(max-width:900px)').matches) $('#picked').scrollIntoView({ block: 'center' });
  input('#fScore').focus({ preventScroll: true });
}

export function resetForm() {
  S.editing = null;
  $<HTMLTextAreaElement>('#paste').value = '';
  input('#fScore').value = '';
  input('#fFail').checked = false;
  input('#fDate').value = today();
  $('#phint').textContent = '';
  $('#shint').textContent = '';
  $('#cancel').hidden = true;
  $('#slipTitle').textContent = 'Post a score';
  $('#save').textContent = 'Save score';
  syncScoreField();
}

/** Fill the form with a posted score so it can be changed. */
export function startEdit(s: Score) {
  const g = G(s.game);
  S.editing = s;
  sel().value = s.game;
  input('#fDate').value = s.date;
  syncScoreField();
  const f = failed(g, s.value);
  input('#fFail').checked = f;
  input('#fScore').value = f ? '' : g?.type === 'time' ? fmt(g, s.value) : String(s.value);
  $<HTMLTextAreaElement>('#paste').value = s.raw || '';
  syncScoreField();
  const other = s.uid !== S.uid;
  $('#slipTitle').textContent = other ? 'Fix ' + nameOf(s.uid) + '’s score' : 'Edit your score';
  $('#save').textContent = 'Save changes';
  $('#cancel').hidden = false;
}

/** A checked score waiting for the player to confirm it. */
export interface Pending {
  doc: ScoreDoc;
  /** The score being edited, if it moved to another game or date (removed on save). */
  replaces: Score | null;
  /** A different score already posted for the same player, game and day, which this one overwrites. */
  overwrites: Score | null;
}

/** Check the form. Shows the problem and returns null if the score isn't right. */
export function prepare(): Pending | null {
  const h = $('#shint');
  h.className = 'hint';
  h.textContent = '';
  const id = sel().value;
  const r = validateScore({ id, g: G(id), date: input('#fDate').value, raw: input('#fScore').value, missed: input('#fFail').checked, admin: S.isOwner });
  if ('err' in r) {
    h.className = 'hint bad';
    h.textContent = r.err;
    return null;
  }
  const owner = S.editing?.uid || S.uid;
  const doc: ScoreDoc = { uid: owner, game: r.id, date: r.date, value: r.v, raw: $<HTMLTextAreaElement>('#paste').value.slice(0, 500), at: Date.now() };
  const sid = scoreId(doc);
  return {
    doc,
    replaces: S.editing && scoreId(S.editing) !== sid ? S.editing : null,
    overwrites: S.allScores.find((s) => s.id === sid && s.id !== S.editing?.id) || null,
  };
}

/** Save a confirmed score. Returns the game id saved, or null if it didn't save. */
export async function commit(p: Pending): Promise<string | null> {
  const h = $('#shint');
  const { doc, replaces } = p;
  const btn = $<HTMLButtonElement>('#save');
  btn.disabled = true;
  try {
    if (!S.ours[doc.game]) await backend().adoptGame(doc.game);
    await backend().saveScore(doc, replaces);
    toast(S.live ? 'Score saved' : 'Saved on this screen only');
    resetForm();
    return doc.game;
  } catch (err) {
    h.className = 'hint bad';
    h.textContent = 'Couldn’t save: ' + ((err as Error)?.message || 'you may not have permission to post here.');
    return null;
  } finally {
    btn.disabled = false;
  }
}

/** Delete needs a second tap within 4 seconds. */
export async function del(b: HTMLButtonElement, sid: string) {
  if (b.dataset.sure !== '1') {
    b.dataset.sure = '1';
    b.textContent = 'Tap again to delete';
    setTimeout(() => {
      if (b.isConnected) {
        b.dataset.sure = '';
        b.textContent = 'Delete';
      }
    }, 4000);
    return;
  }
  const x = S.allScores.find((s) => s.id === sid);
  if (!x) return;
  try {
    await backend().deleteScore(x);
    toast('Score deleted');
  } catch {
    toast('Couldn’t delete that score');
  }
}
