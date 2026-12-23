/**
 * The wardrobe: who is playing, their three saved looks, and the dressing room.
 * The same element serves the menus and, over the game, Backpack > Look.
 */
import { library, saveLibrary } from '../save/save.js';
import * as C from '../save/characters.js';
import {
  BOY, BOTTOM_NAMES, DRESSES, DYED_HATS, EXTRA_NAMES, FACE_NAMES, GIRL, HAT_NAMES, SHOE_NAMES, STYLE_NAMES,
  SWATCHES, SWATCH_ORDER, TOPS, TOP_NAMES, accentUses, cleanLook, isDress, setLook, surpriseLook, usesAccent,
} from '../interact/look.js';
import { makeModel, paintLook } from './heroPicture.js';

/** Look changes the editor can step back through. */
const UNDO_MAX = 50;
/** Pictures painted in one frame: the device draws them later than the clock can see. */
const PAINT_SLICE = 4;

const COLOUR_WORDS = {
  skin: 'Skin', eyes: 'Eye color', hair: 'Hair color', shirt: 'Color', trousers: 'Color', boots: 'Shoe color',
  hatColour: 'Hat color', accent: 'Color',
};

/** How close each extra's picture looks. */
const EXTRA_CROPS = ['head', 'hair', 'head', 'hair', 'hair', 'hair', 'hair', 'hair', 'chest', 'chest', 'body', 'body'];

const second = (when) => ({ colour: 'accent', label: 'Second color', when });
const tops = (title, only) => ({ key: 'top', names: TOP_NAMES, crop: only === DRESSES ? 'body' : 'torso', only, title });

/** A color that comes and goes with a choice sits after that choice, so no tile jumps. */
function topRows(look) {
  const rows = [tops('Tops', TOPS), tops('Dresses', DRESSES)];
  // Dresses come first for a girl.
  if (look.face) rows.reverse();
  if (accentUses(look).top) {
    rows.splice(rows.findIndex(r => r.only.includes(look.top | 0)) + 1, 0, second(() => true));
  }
  return [{ colour: 'shirt' }, ...rows];
}

const TABS = [
  { id: 'skin', label: 'Skin', rows: [{ colour: 'skin' }] },
  { id: 'hair', label: 'Hair', rows: [{ colour: 'hair' }, { key: 'style', names: STYLE_NAMES, crop: 'hair' }] },
  { id: 'eyes', label: 'Eyes', rows: [{ colour: 'eyes' }, { key: 'face', names: FACE_NAMES, crop: 'head' }] },
  { id: 'top', label: 'Top', rows: topRows },
  { id: 'bottom', label: 'Legs', rows: [{ colour: 'trousers' }, { key: 'bottom', names: BOTTOM_NAMES, crop: 'legs' },
    second((l) => accentUses(l).bottom)] },
  { id: 'shoes', label: 'Shoes', rows: [{ colour: 'boots' }, { key: 'shoe', names: SHOE_NAMES, crop: 'feet' }] },
  { id: 'hat', label: 'Hat', rows: [{ key: 'hat', names: HAT_NAMES, crop: 'hair' },
    { colour: 'hatColour', when: (l) => DYED_HATS.includes(l.hat) }] },
  { id: 'extra', label: 'Extra', rows: [{ key: 'extra', names: EXTRA_NAMES, crops: EXTRA_CROPS },
    { colour: 'accent', when: usesAccent }] },
];

/** The look a tile shows: whatever would hide the thing on offer comes off. */
function tried(look, key, v) {
  // A hat would hide what tells one hair style, or head thing, from another.
  if (key === 'style' || key === 'extra') return setLook(setLook(look, 'hat', 0), key, v);
  let worn = look;
  if ((key === 'bottom' || key === 'shoe') && isDress(worn && worn.top)) worn = setLook(worn, 'top', 0);
  // Shoes show best under shorts.
  if (key === 'shoe') worn = setLook(worn, 'bottom', 1);
  return setLook(worn, key, v);
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function button(cls, text, onClick) {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

/**
 * @param {object} opts
 * @param {HTMLElement} opts.root the screen element
 * @param {() => void} opts.onChange the player or their look changed
 */
export function makeWardrobe({ root, onChange }) {
  const card = root.querySelector('.ward-card');
  const dialog = root.querySelector('.ward-dialog');
  /** What is showing: 'slots' | 'players' | 'removed' | 'editor'. */
  let view = null;
  let done = null;              // leaves the wardrobe
  let inPlay = false;
  let edit = null;              // { slot, name, look, past, isNew, newPlayer, tab, model }
  let pictures = [];            // still ones, painted once they have a size
  let painted = 0;              // how many of them have been
  let below = null;             // shows or hides the "More" sign
  let keep = null;              // the tile just tapped, to hold in place
  let moving = null;            // the large preview
  let clock = 0, last = 0, stale = false;

  const me = () => C.currentPlayer(library);
  const changed = () => { saveLibrary(); onChange(); };

  function picture(cls, look, crop) {
    const c = el('canvas', cls);
    pictures.push({ c, look, crop });
    stale = true;
    return c;
  }

  /** Views queue their pictures while being built, so call this first. */
  const fresh = () => { pictures = []; painted = 0; below = null; };

  function page(title, ...parts) {
    moving = null;
    closeDialog();
    card.textContent = '';
    card.className = 'menu-card ward-card view-' + view;
    card.append(el('h2', 'menu-title', title), ...parts);
    card.scrollTop = 0;
  }

  // ---- dialogs: the game's own, never the browser's

  function closeDialog() {
    dialog.classList.add('hidden');
    dialog.textContent = '';
  }

  function ask(title, body, yes, onYes, field) {
    closeDialog();
    const box = el('div', 'menu-card ward-ask');
    box.append(el('h2', 'menu-title', title));
    if (body) box.append(el('p', 'menu-sub', body));
    let input = null;
    if (field != null) {
      input = el('input', 'field-input');
      input.type = 'text';
      input.maxLength = C.NAME_MAX;
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.value = field;
      input.placeholder = 'Name';
      input.setAttribute('aria-label', 'Name');
      input.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') go();
        if (e.key === 'Escape') closeDialog();
      });
      box.append(input);
    }
    const go = () => { const v = input && input.value; closeDialog(); onYes(v); };
    const row = el('div', 'menu-actions-row');
    row.append(button('secondary', 'Cancel', closeDialog), button('primary', yes, go));
    box.append(row);
    dialog.append(box);
    dialog.classList.remove('hidden');
    // Inside the tap, or the iPad keyboard will not come up.
    if (input) { input.focus(); input.select(); }
  }

  // ---- the profile: the chosen look large, and the three saved looks

  function profile() {
    view = 'slots';
    fresh();
    edit = null;
    const p = me();
    const chosen = p.chars[p.chosen];
    const big = el('canvas', 'ward-preview');
    const left = el('div', 'ward-left');
    left.append(big, el('div', 'ward-name', chosen.name));

    const row = el('div', 'ward-slots');
    for (let i = 0; i < C.SLOTS; i++) row.append(lookTile(p, i));
    const acts = el('div', 'ward-acts');
    const clear = button('secondary ward-clear', 'Clear', () => ask('Clear ' + chosen.name + '?',
      'This saved look goes away. Your things and places stay.', 'Clear', () => {
        C.clearSlot(p, p.chosen);
        changed();
        profile();
      }));
    clear.disabled = !C.canClear(p, p.chosen);
    acts.append(
      button('primary ward-change', 'Edit look', () => startEdit(p.chosen)),
      button('secondary ward-rename', 'Rename', () => ask('Name this look', '', 'Save', (v) => {
        C.setChar(p, p.chosen, { name: C.cleanName(v, C.SLOT_NAMES[p.chosen]), look: chosen.look });
        changed();
        profile();
      }, chosen.name)),
      clear,
    );
    const right = el('div', 'ward-right');
    right.append(row, acts);
    const body = el('div', 'ward-edit');
    body.append(left, right);

    const foot = el('div', 'ward-foot');
    foot.append(
      button('secondary ward-switch', 'Not you? Switch player', players),
      button('primary ward-done', 'Done', () => done()),
    );
    page(p.name + '\u2019s looks', body, foot);
    moving = { c: big, model: makeModel(), look: () => chosen.look };
  }

  /** Tap to wear it; an empty one makes a new look. */
  function lookTile(p, i) {
    const c = p.chars[i];
    const on = c && p.chosen === i;
    const b = button('ward-slot' + (on ? ' chosen' : '') + (c ? '' : ' empty'), '', () => {
      if (!c) return startEdit(i);
      C.chooseSlot(p, i);
      changed();
      profile();
    });
    b.dataset.slot = i;
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (c) b.append(picture('ward-thumb', c.look, 'body'), el('span', 'ward-name', (on ? '\u2713 ' : '') + c.name));
    else b.append(el('span', 'create-plus', '+'), el('span', 'ward-name', 'New look'));
    return b;
  }

  // ---- players

  function players() {
    view = 'players';
    fresh();
    const list = C.activePlayers(library);
    const grid = el('div', 'ward-players');
    for (const p of list) {
      const box = el('div', 'ward-player' + (p.id === library.playerId ? ' chosen' : ''));
      const c = C.chosenChar(p);
      const pick = button('ward-pick', '', () => {
        C.choosePlayer(library, p.id);
        changed();
        profile();
      });
      pick.append(picture('ward-pic', c.look, 'body'), el('span', 'ward-name', p.name));
      const acts = el('div', 'ward-acts');
      const remove = button('secondary ward-remove', 'Remove', () => ask('Remove ' + p.name + '?',
        'Their things stay in every world, and you can bring them back.', 'Remove', () => {
          C.removePlayer(library, p.id);
          changed();
          players();
        }));
      remove.disabled = list.length <= 1;
      acts.append(button('secondary ward-rename', 'Rename', () => ask('Rename player', '', 'Save', (v) => {
        C.renamePlayer(library, p.id, v);
        changed();
        players();
      }, p.name)), remove);
      box.append(pick, acts);
      grid.append(box);
    }
    if (list.length < C.MAX_PLAYERS) {
      const add = el('div', 'ward-player empty');
      const b = button('ward-new ward-add', '', () => ask('New player', 'What is your name?', 'Next',
        (v) => startEdit(0, C.cleanName(v, 'Player ' + (library.players.length + 1))), ''));
      b.append(el('span', 'create-plus', '+'), el('span', null, 'New player'));
      add.append(b);
      grid.append(add);
    }
    const foot = el('div', 'ward-foot');
    const gone = C.removedPlayers(library);
    if (gone.length) foot.append(button('secondary ward-removed', 'Removed (' + gone.length + ')', removed));
    foot.append(button('primary ward-done', 'Back', profile));
    page('Who is playing?', grid, foot);
  }

  function removed() {
    view = 'removed';
    fresh();
    const list = el('div', 'ward-list');
    const full = C.activePlayers(library).length >= C.MAX_PLAYERS;
    for (const p of C.removedPlayers(library)) {
      const row = el('div', 'ward-row');
      const back = button('primary ward-restore', 'Bring back', () => {
        C.restorePlayer(library, p.id);
        changed();
        players();
      });
      back.disabled = full;
      row.append(picture('ward-thumb', C.chosenChar(p).look, 'head'), el('span', 'ward-name', p.name), back);
      list.append(row);
    }
    const foot = el('div', 'ward-foot');
    foot.append(button('primary ward-done', 'Back', players));
    page('Removed players', list,
      el('p', 'menu-sub', full ? 'All ' + C.MAX_PLAYERS + ' places are taken.' : 'Their things are still in every world.'), foot);
  }

  // ---- the dressing room

  /** @param {string} [newPlayer] name of a player who does not exist yet */
  function startEdit(slot, newPlayer) {
    const c = newPlayer ? null : me().chars[slot];
    edit = {
      slot,
      newPlayer: newPlayer || null,
      isNew: !c,
      name: c ? c.name : C.SLOT_NAMES[slot],
      look: c ? c.look : BOY,
      past: [],
      tab: edit ? edit.tab : 'hair',
    };
    dress();
  }

  function setDraft(look) {
    const next = cleanLook(look);
    // Tapping what is already worn is not a step to undo.
    if (JSON.stringify(next) === JSON.stringify(cleanLook(edit.look))) return;
    edit.past.push(edit.look);
    if (edit.past.length > UNDO_MAX) edit.past.shift();
    wear(next);
  }

  function undo() {
    if (edit.past.length) wear(edit.past.pop());
  }

  function wear(look) {
    edit.look = look;
    if (!edit.isNew) {
      C.setChar(me(), edit.slot, edit);
      changed();
    }
    dress(true);
  }

  function finish() {
    if (edit.newPlayer) {
      if (C.addPlayer(library, edit.newPlayer, { name: edit.name, look: edit.look })) changed();
    } else if (edit.isNew) {
      C.setChar(me(), edit.slot, edit);
      C.chooseSlot(me(), edit.slot);
      changed();
    }
    edit = null;
    if (inPlay) done();
    else profile();
  }

  function chips() {
    const p = me();
    const row = el('div', 'ward-chips');
    for (let i = 0; i < C.SLOTS; i++) {
      const c = p.chars[i];
      const b = button('ward-chip' + (i === edit.slot ? ' chosen' : ''), '', () => {
        if (i === edit.slot) return;
        if (c) {
          C.chooseSlot(p, i);
          changed();
        }
        startEdit(i);
      });
      b.dataset.slot = i;
      if (c) b.append(picture('ward-thumb', c.look, 'head'), el('span', null, c.name));
      else b.append(el('span', 'create-plus', '+'), el('span', null, 'New'));
      row.append(b);
    }
    return row;
  }

  function options() {
    const box = el('div', 'ward-options');
    const look = edit.look || {};
    const tab = TABS.find(t => t.id === edit.tab) || TABS[0];
    for (const row of typeof tab.rows === 'function' ? tab.rows(look) : tab.rows) {
      const key = row.colour || row.key;
      const list = row.colour ? SWATCHES[key] : row.names;
      // A color that nothing is using would only puzzle.
      if (row.when && !row.when(look)) continue;
      if (row.colour) box.append(el('div', 'ward-label', row.label || COLOUR_WORDS[key]));
      else if (row.title) box.append(el('div', 'ward-label', row.title));
      const grid = el('div', row.colour ? 'ward-colours' : 'ward-pictures');
      const order = row.only || (row.colour && SWATCH_ORDER[key]) || list.map((_, v) => v);
      for (const v of order) {
        const item = list[v];
        const on = (look[key] || 0) === v;
        const b = button((row.colour ? 'ward-colour' : 'ward-option') + (on ? ' chosen' : ''), '',
          () => {
            const next = setLook(edit.look, key, v);
            // Trousers and skirts cannot be seen under a dress, so it comes off.
            const under = (key === 'bottom' || key === 'trousers') && isDress(look.top);
            keep = { key, v, top: b.offsetTop };
            setDraft(under ? setLook(next, 'top', 0) : next);
            keep = null;
          });
        b.dataset.key = key;
        b.dataset.v = v;
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        if (row.colour) {
          b.style.background = item;
          b.setAttribute('aria-label', (row.label || COLOUR_WORDS[key]) + ' ' + (v + 1));
        } else {
          const crop = row.crops ? row.crops[v] : row.crop;
          b.append(picture('ward-thumb', tried(edit.look, key, v), crop), el('span', null, item));
        }
        grid.append(b);
      }
      box.append(grid);
    }
    return box;
  }

  /** The list of choices, with a sign when there is more of it further down. */
  function scroller(list) {
    const wrap = el('div', 'ward-scroll');
    const more = button('ward-more hidden', 'More \u25BC', () => {
      list.scrollBy({ top: list.clientHeight * 0.75, behavior: 'smooth' });
    });
    list.addEventListener('scroll', () => hint(list, more));
    wrap.append(list, more);
    below = () => hint(list, more);
    return wrap;
  }

  const hint = (list, more) => more.classList.toggle('hidden',
    !(list.scrollHeight - list.clientHeight - list.scrollTop > 12));

  /** @param {boolean} [again] the same page redrawn: keep scroll and model */
  function dress(again) {
    view = 'editor';
    fresh();
    const scroll = again && card.querySelector('.ward-options');
    const at = scroll ? scroll.scrollTop : 0;
    const model = again && moving ? moving.model : makeModel();
    const left = el('div', 'ward-left');
    const big = el('canvas', 'ward-preview');
    const quick = el('div', 'ward-quick');
    const face = (edit.look && edit.look.face) || 0;
    const armour = edit.look && edit.look.hideArmour;
    const preset = (look) => setDraft({ ...look, hideArmour: armour });
    const back = button('secondary ward-undo', 'Undo', undo);
    back.disabled = !edit.past.length;
    quick.append(
      button('secondary ward-boy' + (face ? '' : ' chosen'), 'Boy', () => preset(BOY)),
      button('secondary ward-girl' + (face ? ' chosen' : ''), 'Girl', () => preset(GIRL)),
      button('secondary ward-surprise', 'Surprise me', () => preset(surpriseLook(face))),
      back,
    );
    left.append(big, quick);
    if (inPlay) {
      left.append(button('secondary ward-armour', armour ? 'Show armor: no' : 'Show armor: yes',
        () => setDraft({ ...edit.look, hideArmour: !armour })));
    }

    const right = el('div', 'ward-right');
    if (!edit.newPlayer) right.append(chips());
    const tabs = el('div', 'ward-tabs');
    for (const t of TABS) {
      const b = button('ward-tab' + (t.id === edit.tab ? ' chosen' : ''), t.label, () => {
        edit.tab = t.id;
        dress(true);
        card.querySelector('.ward-options').scrollTop = 0;
      });
      b.dataset.tab = t.id;
      tabs.append(b);
    }
    right.append(tabs, scroller(options()));

    const foot = el('div', 'ward-foot');
    const name = el('input', 'field-input ward-input');
    name.type = 'text';
    name.maxLength = C.NAME_MAX;
    name.autocomplete = 'off';
    name.spellcheck = false;
    name.value = edit.name;
    name.setAttribute('aria-label', 'Name of this look');
    name.addEventListener('input', () => {
      edit.name = name.value.trim() ? name.value : C.SLOT_NAMES[edit.slot];
      if (edit.isNew) return;
      C.setChar(me(), edit.slot, edit);
      saveLibrary();
      const chip = card.querySelector('.ward-chip.chosen span:last-child');
      if (chip) chip.textContent = C.cleanName(edit.name, C.SLOT_NAMES[edit.slot]);
    });
    name.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' || e.key === 'Escape') name.blur();
    });
    foot.append(name);
    if (edit.isNew && !inPlay) {
      foot.append(button('secondary ward-cancel', 'Cancel', () => (edit.newPlayer ? players() : profile())));
    }
    foot.append(button('primary ward-done', 'Done', finish));

    const body = el('div', 'ward-edit');
    body.append(left, right);
    const held = card.scrollTop;
    const who = edit.newPlayer || me().name;
    page(who + (edit.isNew ? ': new look' : ': edit look'), body, foot);
    if (again) {
      card.scrollTop = held;
      const list = card.querySelector('.ward-options');
      list.scrollTop = at;
      // Rows that came or went above the tapped tile must not slide it away.
      const same = keep && keep.top != null && list.querySelector(`[data-key="${keep.key}"][data-v="${keep.v}"]`);
      if (same) list.scrollTop = at + same.offsetTop - keep.top;
    }
    moving = { c: big, model, look: () => edit.look };
  }

  // ----

  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !view) return;
    e.stopImmediatePropagation();
    if (!dialog.classList.contains('hidden')) closeDialog();
    else if (view === 'removed') players();
    else if (view === 'players') profile();
    else if (view === 'editor' && !inPlay) profile();
    else done();
  }, true);

  return {
    get isOpen() { return view !== null; },
    /** @param {{done: () => void, inPlay?: boolean}} opts */
    open(opts) {
      done = opts.done;
      inPlay = !!opts.inPlay;
      edit = null;
      root.classList.toggle('in-play', inPlay);
      if (inPlay) startEdit(me().chosen);
      else profile();
    },
    close() {
      view = null;
      edit = null;
      pictures = [];
      below = null;
      moving = null;
      closeDialog();
    },
    /** Every frame while open: paint new pictures and move the large one. */
    tick(now) {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      if (!view) return;
      if (stale) {
        stale = false;
        painted = 0;
      }
      if (painted < pictures.length) {
        // A few at a time: a tab can hold many.
        for (const p of pictures.slice(painted, painted += PAINT_SLICE)) paintLook(p.c, p.look, p.crop);
      }
      if (below) below();
      if (!moving) return;
      clock += dt;
      // Stands a while, then takes a few steps.
      moving.model.vx = clock % 6 > 3.6 ? 3.6 : 0;
      paintLook(moving.c, moving.look(), 'body', moving.model, dt);
    },
    repaint() { stale = true; },
  };
}
