/** The panels for backing worlds up to a file and bringing them back in. */
import {
  LIMITS, MESSAGES, packBackup, readBackup, bringIn, fileName,
} from '../save/backup.js';
import { library, markBackedUp } from '../save/save.js';
import { WORLD_SIZE_PRESETS } from '../core/worldSize.js';
import { getDifficulty } from '../core/difficulty.js';

const apple = () => /iPad|iPhone|iPod/.test(navigator.userAgent)
  // An iPad says it is a Mac, but a Mac has no touch screen.
  || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const handheld = () => apple() || /Android/.test(navigator.userAgent);

let askedToKeep = false;
/** Ask the browser not to clear the worlds away. Whatever it says is fine. */
function askToKeep() {
  if (askedToKeep) return;
  askedToKeep = true;
  try { navigator.storage?.persist?.().catch(() => {}); } catch (_) {}
}

/** Long enough for the words on screen to be painted before heavy work. */
const paint = () => new Promise(done => setTimeout(done, 40));

/** Text only, never markup: names in a file are not to be trusted. */
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function button(cls, label, run) {
  const b = el('button', cls, label);
  b.type = 'button';
  b.addEventListener('click', run);
  return b;
}

const playedWhen = (at, now = Date.now()) => {
  if (!at) return 'never';
  const days = Math.floor((now - at) / 864e5);
  return days < 1 ? 'today' : days < 14 ? days + (days === 1 ? ' day ago' : ' days ago') : new Date(at).toLocaleDateString();
};
const about = (m) => {
  const size = WORLD_SIZE_PRESETS.find(p => p.id === m.worldSizeId);
  return [size ? size.name + ' size' : '', getDifficulty(m.difficultyId).name, 'played ' + playedWhen(m.lastPlayed)]
    .filter(Boolean).join(' · ');
};
const names = (list) => list.join(', ');

/**
 * @param {object} o
 * @param {HTMLElement} o.root the panel
 * @param {HTMLInputElement} o.input the file picker
 * @param {() => void} o.onChange a backup was made or a world came in
 * @param {(id: string) => void} o.onBrought select this world in the list
 */
export function makeBackupPanel({ root, input, onChange, onBrought }) {
  const title = root.querySelector('.menu-title');
  const body = root.querySelector('.menu-body');
  const foot = root.querySelector('.menu-foot');
  const exit = root.querySelector('.menu-exit');
  /** Changes when the panel is closed or reused, so late work is dropped. */
  let turn = 0;
  let url = null;
  let behind = [];

  function show(heading, lines, buttons = [], exitWord = '← Back') {
    title.textContent = heading;
    exit.textContent = exitWord;
    body.replaceChildren(...lines.map(l => (typeof l === 'string' ? el('p', 'backup-line', l) : l)));
    foot.replaceChildren(...buttons);
    foot.classList.toggle('hidden', !buttons.length);
    body.scrollTop = 0;
    if (root.classList.contains('hidden')) {
      root.classList.remove('hidden');
      behind = [...root.parentElement.children].filter(c => c !== root && c.classList.contains('screen') && !c.inert);
      for (const c of behind) c.inert = true;
    }
    (buttons[0] || exit).focus({ preventScroll: true });
  }

  function close() {
    turn++;
    if (root.classList.contains('hidden') && !behind.length) return;
    root.classList.add('hidden');
    for (const c of behind) c.inert = false;
    behind = [];
    body.replaceChildren();
    foot.replaceChildren();
    if (url) {
      const old = url;
      url = null;
      // A download may still be reading it.
      setTimeout(() => URL.revokeObjectURL(old), 60000);
    }
  }
  exit.addEventListener('click', close);
  const ok = () => button('primary', 'OK', close);

  // ------------------------------------------------------------- backing up

  /** @param {() => {id, meta, save}[]} gather */
  async function backup(gather) {
    close();
    const mine = ++turn;
    let worlds;
    try { worlds = gather(); } catch (e) { console.warn('[blockbound] backup', e); worlds = null; }
    const heading = 'Back Up';
    show(heading, ['Getting it ready...']);
    await paint();
    if (turn !== mine) return;
    if (!worlds) return show(heading, ['The backup could not be made. Nothing was changed.'], [ok()]);
    const played = worlds.filter(w => w.save);
    const unplayed = worlds.filter(w => !w.save).map(w => w.meta.name);
    if (!played.length) return show(heading, ['Play the world once first, then back it up.'], [ok()]);
    let made;
    try {
      made = await packBackup(played, library.players);
    } catch (e) {
      console.warn('[blockbound] backup', e);
      made = { ok: false, left: played.map(w => w.meta.name) };
    }
    if (turn !== mine) return;
    if (!made.ok) {
      return show(heading, ['The backup could not be made. Nothing was changed.', 'Not backed up: ' + names(made.left)], [ok()]);
    }
    const inside = made.packed.map(i => played[i]);
    const name = fileName(inside.length === 1 ? inside[0].meta.name : 'All Worlds');
    ready(mine, new File([made.text], name, { type: 'text/plain' }), inside, made.left, unplayed);
  }

  function ready(mine, file, inside, left, unplayed) {
    const heading = 'Back Up';
    let share = false;
    try {
      share = handheld() && !!navigator.share && !!navigator.canShare?.({ files: [file] });
    } catch (_) {}
    url = URL.createObjectURL(file);
    const what = inside.length === 1 ? '\u201c' + inside[0].meta.name + '\u201d is ready.' : inside.length + ' worlds are ready.';
    const note = el('p', 'backup-note');
    note.setAttribute('role', 'status');

    const saved = (how) => {
      markBackedUp(inside.map(w => w.id));
      askToKeep();
      onChange();
      if (turn !== mine) return;
      const lines = how === 'share'
        ? ['Saved!', 'If you picked Save to Files, look in the Files app.']
        : ['Saved!', apple() ? 'Look in the Files app, in Downloads.' : 'Look in your Downloads folder.'];
      if (how === 'download') {
        const again = el('a', 'backup-again', 'Tap here if the file did not save');
        again.href = url;
        again.download = file.name;
        lines.push(again);
      }
      show(heading, lines, [ok()]);
    };
    const download = () => {
      const a = el('a');
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      saved('download');
    };
    let sharing = false;
    const save = () => {
      if (!share) return download();
      if (sharing) return;
      sharing = true;
      // Called straight from the tap, or Safari refuses.
      let sent;
      try { sent = navigator.share({ files: [file] }); } catch (e) { sent = Promise.reject(e); }
      sent.then(() => saved('share'), (e) => {
        sharing = false;
        if (turn !== mine) return;
        if (e && e.name === 'AbortError') note.textContent = 'Not saved yet. Tap Save the file to try again.';
        else download();
      });
    };

    const lines = [what, share ? 'Tap the button, then pick Save to Files.' : 'The file will go to your Downloads folder.'];
    if (left.length) lines.push('Could not be read, so left out: ' + names(left));
    if (unplayed.length) lines.push('Not played yet, so left out: ' + names(unplayed));
    show(heading, [...lines, el('p', 'backup-file', file.name), note], [button('primary backup-big', 'Save the file', save)]);
  }

  // ------------------------------------------------------------- bringing in

  function pick() {
    close();
    input.value = '';
    input.click();
  }

  const failed = (why) => show('Could Not Bring It In', [why, 'Nothing on this device was changed.'], [ok()]);

  async function read(file) {
    close();
    const mine = ++turn;
    show('Bring In', ['Reading the file...']);
    let result;
    try {
      if (file.size > LIMITS.file) result = { ok: false, why: MESSAGES.big };
      else {
        const text = await file.text();
        await paint();
        result = await readBackup(text);
      }
    } catch (e) {
      console.warn('[blockbound] file', e);
      result = { ok: false, why: MESSAGES.damaged };
    }
    if (turn !== mine) return;
    if (!result.ok) return failed(result.why);
    preview(result.worlds);
  }
  input.addEventListener('change', () => {
    const file = input.files && input.files[0];
    if (file) read(file);
  });

  function preview(worlds) {
    const many = worlds.length > 1;
    const boxes = [];
    const rows = worlds.map(w => {
      const row = el(many && w.ok ? 'label' : 'div', 'backup-world');
      if (many) {
        const box = el('input');
        box.type = 'checkbox';
        box.checked = w.ok;
        box.disabled = !w.ok;
        row.append(box);
        if (w.ok) boxes.push({ box, w });
      }
      const words = el('span', 'backup-words');
      words.append(el('b', null, w.ok ? w.meta.name : w.name), el('small', null, w.ok ? about(w.meta) : w.why));
      row.append(words);
      return row;
    });
    const chosen = () => (many ? boxes.filter(b => b.box.checked).map(b => b.w) : worlds);
    const go = button('primary', 'Bring in', () => take(chosen()));
    for (const b of boxes) b.box.addEventListener('change', () => { go.disabled = !chosen().length; });
    // Cancel is where every menu has its way out.
    show('Bring In', rows, [go], '← Cancel');
  }

  async function take(worlds) {
    const mine = ++turn;
    show('Bring In', ['Bringing it in...']);
    await paint();
    if (turn !== mine) return;
    const came = [];
    const not = [];
    const added = [];
    const putAway = [];
    let handed = false;
    for (const w of worlds) {
      let r;
      try { r = bringIn(w); } catch (e) { console.warn('[blockbound] bring in', e); r = { ok: false, why: 'damaged', name: w.meta.name }; }
      if (!r.ok) { not.push(r); continue; }
      came.push(r);
      added.push(...r.added);
      putAway.push(...r.putAway);
      handed ||= !!r.who;
    }
    if (!came.length) return failed(MESSAGES[not[0]?.why] || MESSAGES.damaged);
    askToKeep();
    onBrought(came[0].id);
    const lines = [came.length === 1 ? 'Your world is in the list.' : 'Your worlds are in the list.',
      'Brought in: ' + names(came.map(r => r.name))];
    for (const r of not) lines.push(`${r.name} did not come in. ${MESSAGES[r.why] || MESSAGES.damaged}`);
    if (added.length) lines.push('Added to Characters: ' + names(added));
    if (putAway.length) {
      lines.push('No room in Characters for ' + names(putAway) + '. Their things are kept. Remove a player in Characters, then open Removed and bring them back.');
    }
    if (handed) lines.push('You now have the things of the person who played last.');
    show('Done', lines, [ok()]);
  }

  return { backup, pick, close, get isOpen() { return !root.classList.contains('hidden'); } };
}
