import { dayLabel, nextDay, nice, today } from '../core/dates';
import { failed, fmt } from '../core/format';
import type { Game } from '../core/types';
import { G, nameOf, S } from '../state';
import { $ } from './dom';
import type { Pending } from './post';

/** The word under the big number: "guesses", "points"… (time and mistakes already say it). */
function unitOf(g: Game, v: number) {
  if (failed(g, v)) return '';
  if (g.type === 'guesses') return v === 1 ? 'guess' : 'guesses';
  if (g.type === 'points') return v === 1 ? 'point' : 'points';
  if (g.type === 'correct') return 'correct';
  return '';
}

/** Show the "Post this score?" box. Resolves true on Confirm, false on Go back, Esc or closing it. */
export function confirmScore(p: Pending): Promise<boolean> {
  const { doc } = p;
  const g = G(doc.game)!;
  const other = doc.uid !== S.uid;
  const who = nameOf(doc.uid);
  const dlg = $<HTMLDialogElement>('#confirmDlg');

  $('#cTitle').textContent = S.editing ? (other ? `Save ${who}’s score?` : 'Save this change?') : 'Post this score?';
  $('#cWho').hidden = !other;
  $('#cWho').textContent = other ? who : '';
  $('#cGame').textContent = g.name;
  $('#cScore').textContent = fmt(g, doc.value);
  $('#cUnit').textContent = unitOf(g, doc.value);
  const day = dayLabel(doc.date);
  $('#cDate').textContent =
    (failed(g, doc.value) ? 'Didn’t solve it · ' : '') + (day === 'Today' || day === 'Yesterday' ? `${day}, ${nice(doc.date)}` : day);

  const warn = $('#cWarn');
  warn.hidden = !p.overwrites;
  warn.textContent = p.overwrites
    ? `This replaces ${other ? who + '’s' : 'your'} earlier ${g.name} score for that day (${fmt(g, p.overwrites.value)}).`
    : '';

  $('#cNote').textContent = S.isOwner
    ? 'As admin, you can change this score any time.'
    : nextDay(doc.date) === today()
      ? 'You can change or delete it until the end of today.'
      : `You can change or delete it until the end of ${nice(nextDay(doc.date))}.`;
  $('#cYes').textContent = S.editing ? 'Save changes' : 'Confirm and post';

  return new Promise((resolve) => {
    let answer = false;
    const done = (yes: boolean) => {
      answer = yes;
      dlg.close();
    };
    $('#cYes').onclick = () => done(true);
    $('#cNo').onclick = () => done(false);
    dlg.addEventListener('close', () => resolve(answer), { once: true });
    dlg.showModal();
    $('#cYes').focus();
  });
}
