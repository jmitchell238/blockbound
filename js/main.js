/**
 * BlockDen composition root — DOM, rAF loop, Minecraft-style menu wiring.
 * Game rules live in session/systems; this file only bootstraps.
 */
import {
  W, H, SURFACE_Y, GAME_VERSION, GAME_VERSION_LABEL, GAME_NAME, applyViewport, ORIENTATION,
} from './core/constants.js';
import { WORLD_W, WORLD_SIZE_PRESETS, NEW_WORLD_H, applyWorldSize, worldSizePreset, heightOf } from './core/worldSize.js';
import { DIFFICULTIES, DIFFICULTY_IDS, getDifficulty } from './core/difficulty.js';
import { randomSeed, parseSeed } from './core/seed.js';
import {
  renderCheatSettings, openCheatPanel, closeCheatPanel, cheatPanelOpen, cheatPanelBack, setCheatHost, runCheat, pinButton, glyph,
} from './ui/cheatPanel.js';
import { applyCheats } from './session/debugActions.js';
import { openBuildMenu } from './ui/buildMenu.js';
import { watchScrollHints } from './ui/scrollHint.js';
import { makeInput, bindInput } from './input/input.js';
import { loadTextures } from './textures/textures.js';
import { computeBacking, setRenderScale } from './render/scale.js';
import { makeQualityGovernor } from './render/perf.js';
import { placeChrome, faceButton, setWord, syncKeyBadges } from './ui/playChrome.js';
import { doorAsking, closeShrineDoor } from './ui/shrineDoor.js';
import './ui/stoneDoor.js';
import { CHROME } from './render/hudLayout.js';
import { makeControlsPage } from './ui/controlsPage.js';
import { actionFor, eventKey } from './input/keys.js';
import { drawTitleScene } from './render/titleScene.js';
import { makeWardrobe } from './ui/charactersScreen.js';
import { paintLook } from './ui/heroPicture.js';
import { chosenChar, chosenLook, currentPlayer, playerById } from './save/characters.js';
import { saveSession, tickAutosave } from './systems/autosave.js';
import { keepStorage, saveForOffline } from './systems/offline.js';
import { makeOfflinePanel } from './ui/offlinePanel.js';
import { caught, safely } from './core/safety.js';
import { toast } from './ui/toast.js';
import { drawLogo, LOGO_ASPECT } from './render/logo.js';
import { afterPandaArt } from './entities/redpandaArt.js';
import {
  save, loadSave, writeSave, listWorlds, selectWorld, loadWorldData,
  createWorldEntry, renameWorld, deleteWorld, getWorldMeta, worldSummaryLine,
  formatSeedDisplay, setControlMode, getControlMode, preferKidsOnTouch,
  getPlayToggle, setPlayToggle, getCheatsEnabled, setCheatsEnabled, isCheatActive, getPins, getDebugEnabled, setDebugEnabled,
  getGraphics, setGraphics, GRAPHICS_MODES, getKeys, getAutoTool, setAutoTool, library,
} from './save/save.js';
import { audioSetMuted, ensureAudio } from './audio/audio.js';
import { makeDirector } from './audio/director.js';
import { creditsHtml } from './audio/music.js';
import { MUSIC_TRACKS } from './audio/tracks.js';
import {
  enterPlay, enterMenu, getSession, gameUpdate, gameRender, gameUiPointer, gameMenuWheel, hasNewRecipes, openAwards, pressPause, guideTap, mapTap,
  debugDt, beginPrefabPlacement, cancelPrefabPlacement, undoLastPrefab,
  commitSignText, pendingSignEdit,
} from './session/index.js';
import { makeBackupPanel } from './ui/backupPanel.js';
import { backedUpWhen } from './save/backup.js';
import { worldForBackup, activeWorldId, sessionSaveText } from './save/save.js';

import { saveOnLeave } from './systems/autosave.js';

const cv = document.getElementById('cv');
let ctx = null;

/**
 * On-screen error reporter.
 *
 * iPads have no console we can read, and the canvas is usually the thing that
 * died — so failures have to surface in the DOM or they are invisible. Shows
 * the first error only; later ones are appended to a count.
 */
let _fatalCount = 0;
let _noSessionReported = false;
/** For what nothing else could handle. */
function reportFatal(where, err) {
  if (!caught(where, err)) return;
  _fatalCount++;
  try {
    let box = document.getElementById('bbFatal');
    if (!box) {
      box = document.createElement('div');
      box.id = 'bbFatal';
      box.setAttribute('role', 'alert');
      box.style.cssText = [
        'position:fixed', 'left:0', 'right:0', 'top:0', 'z-index:9999',
        'background:rgba(120,20,20,0.96)', 'color:#fff',
        'font:600 14px/1.4 system-ui,-apple-system,sans-serif',
        'padding:calc(10px + env(safe-area-inset-top,0px)) 12px 10px',
        'white-space:pre-wrap', 'word-break:break-word', 'max-height:45vh',
        'overflow:auto', '-webkit-user-select:text', 'user-select:text',
      ].join(';');
      box.addEventListener('click', () => { box.remove(); });
      document.body.appendChild(box);
    }
    const msg = (err && err.message) || String(err);
    box.textContent = 'Something went wrong. Tap here to keep playing.'
      + '\nFor a grown-up: ' + GAME_NAME + ' ' + GAME_VERSION_LABEL + ', ' + where
      + (_fatalCount > 1 ? ' (+' + (_fatalCount - 1) + ' more)' : '') + ': ' + msg;
  } catch (_) {}
}

/** Panels made of page elements, by element id, and how each is closed. */
const PANELS = {
  signPanel: () => closeSignPanel(null),
  prefabsPanel: () => { closePrefabsPanel(); cancelPrefabPlacement(); },
  cheatPanel: () => closeCheatPanel(),
  debugPanel: () => debugMenu.closeDebugMenu(),
  backupPanel: () => backups.close(),
  screenChars: () => closeBrokenWardrobe(),
};

function closeBrokenWardrobe() {
  const s = screenName === 'play' ? getSession() : null;
  safely('closing the look panel', () => wardrobe.close());
  if (!s) return showTitle();
  document.getElementById('screenChars').classList.add('hidden');
  s.ui.lookOpen = false;
  saveSession(s);
}

/** Close whichever panel is up after it threw. False when none was. */
function closeBrokenPanels(err) {
  let any = false;
  for (const id in PANELS) {
    const panel = document.getElementById(id);
    if (!panel || panel.classList.contains('hidden')) continue;
    any = true;
    const say = caught(id, err);
    safely('closing ' + id, PANELS[id]);
    if (id !== 'screenChars') panel.classList.add('hidden');
    const s = getSession();
    if (s && say) toast(s.ui, 'That window had a problem, so we closed it');
  }
  return any;
}

window.addEventListener('error', (e) => {
  const err = e.error || (e.message + ' @ ' + e.filename + ':' + e.lineno);
  if (!closeBrokenPanels(err)) reportFatal('script', err);
});
window.addEventListener('unhandledrejection', (e) => {
  if (!closeBrokenPanels(e.reason)) reportFatal('promise', e.reason);
});
let last = performance.now();
/** title | worlds | create | options | play */
let screenName = 'title';

/** While a world is being made or read the menu picture holds still, so the work gets the time. */
let openingWorld = false;
/** The characters screens; made in wireUI. */
let wardrobe = null;
/** Backing up and bringing in; made in wireUI. */
let backups = null;
/** The Play Offline screen; made in wireUI. */
let offlinePanel = null;
/** Resizing empties the canvas, so the held picture has to be painted again. */
let canvasEmpty = true;

/** Selected world card id (not necessarily loaded). */
let selectedListId = null;
/** World currently open in the Edit screen */
let editingWorldId = null;
/** Draft difficulty/size on create screen */
let draftDiff = 'normal';
let draftSize = 'standard';
/** A 320-row world, to try on a device before there are mountains. Debug menu only. */
/** Prefill seed on create (from Edit → New World From This Seed) */
let prefillSeed = null;

const SPLASH = [
  'Mine · build · walk the world around',
  'Also try landscape!',
  'Seeds make identical worlds!',
  'Dig carefully near magma…',
  'Shift to sprint!',
  'A looping world awaits',
  'Creative mode has every block',
  'Name your worlds like a pro',
];

/** Single input instance bound to DOM and injected into the session. */
const appInput = makeInput();
let listenersReady = false;

function updateAutoToolUi() {
  const btn = document.getElementById('btnAutoTool');
  if (btn) btn.textContent = 'Auto tool: ' + (getAutoTool() ? 'On' : 'Off');
}

/** Options > Graphics. Auto lowers the resolution on devices that fall behind. */
let governor = makeQualityGovernor();
/** Pixel ratio the canvas is using now. */
let backingDpr = 1;
/** Frames since this moment are settled enough to judge. */
let judgeFrom = 0;
const JUDGE_DELAY_MS = 3000;

function dprCap() {
  const mode = getGraphics();
  return mode === 'sharp' ? Infinity : mode === 'fast' ? 1 : governor.cap;
}

function updateGraphicsUi() {
  const mode = getGraphics();
  const btn = document.getElementById('btnGraphics');
  if (btn) btn.textContent = 'Graphics: ' + mode[0].toUpperCase() + mode.slice(1);
}

function cycleGraphics() {
  setGraphics(GRAPHICS_MODES[(GRAPHICS_MODES.indexOf(getGraphics()) + 1) % GRAPHICS_MODES.length]);
  // Picking a mode starts Auto over, so it can be tried again at full sharpness.
  governor = makeQualityGovernor();
  updateGraphicsUi();
  resizeCanvas();
}

/** Time only real play: never hidden, paused, in a menu or just arrived. */
function watchFrameRate(ms, now, s) {
  const ui = s && s.ui;
  if (getGraphics() !== 'auto' || !ui || s.paused || document.hidden
      || ui.craftOpen || ui.chestOpen || ui.bagOpen || ui.creativeOpen || ui.portalOpen || ui.folkOpen || ui.awardsOpen || ui.mapOpen) {
    governor.reset();
    judgeFrom = now + JUDGE_DELAY_MS;
    return;
  }
  if (now < judgeFrom) return;
  if (governor.frame(ms, backingDpr)) resizeCanvas();
}

function resizeCanvas() {
  // Dragging the window to a monitor with another pixel ratio does not always
  // fire 'resize', so watch the ratio itself.
  function watchPixelRatio() {
    if (!window.matchMedia) return;
    const prev = resizeCanvas.ratioQuery;
    if (prev && prev.removeEventListener) prev.removeEventListener('change', resizeCanvas);
    const q = window.matchMedia('(resolution: ' + (window.devicePixelRatio || 1) + 'dppx)');
    if (q.addEventListener) q.addEventListener('change', resizeCanvas);
    resizeCanvas.ratioQuery = q;
  }
  const vw = Math.max(320, window.innerWidth || 320);
  const vh = Math.max(320, window.innerHeight || 320);
  applyViewport(vw, vh);
  document.body.classList.toggle('landscape', ORIENTATION === 'landscape');
  document.body.classList.toggle('portrait', ORIENTATION === 'portrait');

  const scale = Math.min(vw / W, vh / H);
  const cssW = Math.max(1, Math.floor(W * scale));
  const cssH = Math.max(1, Math.floor(H * scale));
  cv.style.width = cssW + 'px';
  cv.style.height = cssH + 'px';
  // Menus size themselves from this, so they grow with the picture behind them.
  document.body.style.setProperty('--u', scale + 'px');
  document.body.style.setProperty('--card-zoom', Math.max(1, scale / 1.7).toFixed(3));
  drawTitleLogo(scale);
  // Keep stage box in sync so absolute menu screens cover the full canvas and center correctly
  const stage = document.getElementById('stage');
  if (stage) {
    stage.style.width = cssW + 'px';
    stage.style.height = cssH + 'px';
  }
  placeChrome(cv);
  // Backing store in real device pixels; game code keeps drawing in W × H.
  const back = computeBacking(cssW, cssH, Math.min(window.devicePixelRatio || 1, dprCap()));
  backingDpr = back.dpr;
  cv.width = back.width;
  cv.height = back.height;
  canvasEmpty = true;
  paintWho();
  if (wardrobe) wardrobe.repaint();
  const sx = back.width / W;
  const sy = back.height / H;
  setRenderScale(sx, sy);
  watchPixelRatio();
  // alpha:false → failed frames stay opaque (not "green body showing through")
  ctx = cv.getContext('2d', { alpha: false });
  if (ctx) {
    ctx.setTransform(sx, 0, 0, sy, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
  } else {
    // No context => nothing ever paints and the page background (dark green)
    // shows through. Never fail silently here.
    reportFatal('canvas', new Error(
      'getContext("2d") returned null at ' + cv.width + '×' + cv.height
    ));
  }
}

function eventToStage(e) {
  const rect = cv.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * W,
    y: ((e.clientY - rect.top) / rect.height) * H,
  };
}

function setScreen(name) {
  screenName = name;
  if (backups) backups.close();
  if (offlinePanel && name !== 'offline') offlinePanel.close();
  syncPauseWindow(null);
  const isPlay = name === 'play';
  if (!isPlay) closeShrineDoor();
  document.body.classList.toggle('is-playing', isPlay);
  if (!isPlay) syncBlockSearch(null);
  const chromeLayer = document.getElementById('playChrome');
  if (chromeLayer) {
    chromeLayer.classList.toggle('is-play', isPlay);
    chromeLayer.setAttribute('aria-hidden', isPlay ? 'false' : 'true');
  }
  document.querySelectorAll('.menu-screen').forEach(el => {
    el.classList.toggle('hidden', el.dataset.screen !== name);
  });
  document.querySelectorAll('.play-chrome').forEach(el => {
    // Context action is shown only when there is something to do
    if (el.id === 'btnTouchAct') {
      el.classList.add('hidden');
      return;
    }
    // Turn shows only while there is something to turn.
    el.classList.toggle('hidden', !isPlay || el.id === 'btnTurn' || el.id === 'btnShrineHelp');
  });
  // creative chrome only when playing creative
  if (!isPlay) syncCreativeChrome(null);
  else syncCreativeChrome(getSession());
  // cheat icons only when in play mode
  if (!isPlay) {
    closeMenuPanels();
    syncCheatChrome(null);
  } else syncCheatChrome(getSession());
  // A new release changes over at the title, never mid-game.
  if (name === 'title') {
    if (window.__bbPendingReload) {
      window.__bbPendingReload = false;
      safeReloadForUpdate();
    } else applyWaitingUpdate();
  }
}

/** Big iPad button: Use / Eat / Hit / Boat — never requires a keyboard. */
function syncTouchActButton(session) {
  const btn = document.getElementById('btnTouchAct');
  if (!btn) return;
  if (screenName !== 'play' || !session || !session.ui || !session.ui.touchAct) {
    btn.classList.add('hidden');
    return;
  }
  const act = session.ui.touchAct;
  btn.classList.remove('hidden', 'act-use', 'act-eat', 'act-hit', 'act-boat');
  setWord(btn, act.label || 'Use');
  btn.classList.toggle('long-word', (act.label || '').length > 4);
  if (act.kind === 'eat') btn.classList.add('act-eat');
  else if (act.kind === 'attack') btn.classList.add('act-hit');
  else if (act.boat || act.label === 'Leave') btn.classList.add('act-boat');
  else btn.classList.add('act-use');
}

/** Turn: there while a turnable thing is in his hand or targeted. */
function syncTurnButton(session) {
  const btn = document.getElementById('btnTurn');
  if (!btn) return;
  const show = screenName === 'play' && !!(session && session.ui && session.ui.turnShow);
  btn.classList.toggle('hidden', !show);
  const flying = !!(show && session.player.flying);
  if (show && flying !== !!CHROME.flying) {
    CHROME.flying = flying;
    placeChrome(cv);
  }
}

/** The help light: there once a shrine's room has held him a long while. */
function syncHelpLight(session) {
  const btn = document.getElementById('btnShrineHelp');
  const sh = session && session.shrine;
  const show = screenName === 'play' && !!(sh && sh.help.ready && !sh.ending && !session.paused && !session.ui.hideHud);
  if (btn.classList.contains('hidden') === show) btn.classList.toggle('hidden', !show);
  if (show) btn.classList.toggle('asked', sh.help.step > 0);
}

/**
 * The Paused window: what Menu, Esc and P all open. Its buttons are page
 * buttons; a press anywhere else reaches the canvas and plays on.
 */
function syncPauseWindow(s) {
  const panel = document.getElementById('pausePanel');
  const show = !!(screenName === 'play' && s && s.paused && !textPanelOpen() && !doorAsking() && !wardrobe.isOpen);
  panel.classList.toggle('hidden', !show);
  if (!show) {
    // Or a hidden button goes on answering Space and Enter.
    if (panel.contains(document.activeElement)) document.activeElement.blur();
    return;
  }
  const inside = !!s.shrine;
  document.getElementById('btnPauseAwards').classList.toggle('hidden', inside);
  document.getElementById('btnPauseBackup').classList.toggle('hidden', inside || !!s.noSave);
  document.getElementById('btnPauseShrine').classList.toggle('hidden', !inside);
  // A child on an iPad has no Esc key to be told about.
  const hint = s.ui.showTouch ? 'Tap anywhere to keep playing' : 'Click or press Esc to keep playing';
  const el = document.getElementById('pauseHint');
  if (el.textContent !== hint) el.textContent = hint;
}

/** Save the world, put it away and show the list of worlds. */
function leaveWorld() {
  // Out of a shrine first, so the save is the real world's.
  const inside = getSession();
  safely('leaving the shrine', () => { if (inside && inside.shrine) inside.shrine.leave(); });
  // Saved and put away. Left open behind the list, it was written over
  // whichever world was picked there next.
  safely('leaving the world', enterMenu);
  showWorlds();
}

/** What Esc does to a page panel over the game. False when none is up. */
function closeOverlay() {
  const up = (id) => !document.getElementById(id).classList.contains('hidden');
  if (doorAsking()) closeShrineDoor();
  else if (menuPanelOpen()) closeMenuPanels();
  else if (up('prefabsPanel')) {
    closePrefabsPanel();
    cancelPrefabPlacement();
  } else if (up('signPanel')) closeSignPanel(null);
  else return false;
  return true;
}

/** The open world exactly as it is now, without saving over anything. */
function playingWorld() {
  const s = getSession();
  const meta = getWorldMeta(activeWorldId);
  const t = s.stats;
  return [{
    id: activeWorldId,
    meta: {
      ...meta, lastPlayed: Date.now(), difficultyId: s.difficultyId,
      blocksMined: t.blocksMined | 0, distanceWalked: t.distanceWalked || 0,
      circumnavigations: t.circumnavigations | 0, milestones: t.milestones | 0,
    },
    save: sessionSaveText(s.world, s.player, s.inv, s.timeOfDay, s.ents),
  }];
}

const storedWorld = (id) => ({ id, ...worldForBackup(id) });

/**
 * The undo button only exists while there is a build to take back.
 *
 * The one in the builds panel meant reopening "Choose a Build" to undo the
 * thing you had just placed — the moment you want it is the moment you are
 * looking at the mistake, not three taps away.
 */
/**
 * Show the sign keyboard when the game asks for one.
 *
 * This is a DOM input on purpose: tapping a real text field is what makes an
 * iPad raise its keyboard, and the game has no on-canvas one to offer.
 */
let _signPanelOpenFor = null;
function syncSignPanel() {
  const panel = document.getElementById('signPanel');
  const input = document.getElementById('signInput');
  if (!panel || !input) return;
  const edit = screenName === 'play' ? pendingSignEdit() : null;
  const key = edit ? edit.x + ',' + edit.y + (edit.portal ? 'p' : '') : null;
  if (key === _signPanelOpenFor) return;
  _signPanelOpenFor = key;
  if (!edit) {
    panel.classList.add('hidden');
    input.blur();
    return;
  }
  input.value = edit.text || '';
  // The same box names portals.
  panel.querySelector('.menu-title').textContent = edit.portal ? 'Name this portal' : 'What does this sign say?';
  input.maxLength = edit.portal ? edit.max : 48;
  input.placeholder = edit.portal ? 'Home · Mine · Castle…' : 'Home · Danger · Bedroom…';
  document.getElementById('btnSignSave').textContent = edit.portal ? 'Save name' : 'Write it';
  document.getElementById('btnSignClear').classList.toggle('hidden', !!edit.portal);
  panel.classList.remove('hidden');
  // Focus after the panel is visible or iOS ignores it and no keyboard appears.
  setTimeout(() => { input.focus(); input.select(); }, 30);
}

function closeSignPanel(text) {
  commitSignText(text);
  _signPanelOpenFor = null;
  const panel = document.getElementById('signPanel');
  const input = document.getElementById('signInput');
  if (panel) panel.classList.add('hidden');
  if (input) input.blur();
}

function syncUndoBuildButton(session) {
  const btn = document.getElementById('btnUndoLastBuild');
  if (!btn) return;
  const show = screenName === 'play' && !!(session && session.ui && session.ui.lastPrefabUndo);
  btn.classList.toggle('hidden', !show);
  // The toast makes room for it.
  if (show !== CHROME.undo) placeChrome(cv);
}

function pickSplash() {
  const el = document.getElementById('splashLine');
  if (!el) return;
  el.textContent = SPLASH[Math.floor(Math.random() * SPLASH.length)];
}

function updateControlModeUi() {
  const btn = document.getElementById('btnControlMode');
  const hint = document.getElementById('controlModeHint');
  const mode = getControlMode();
  if (btn) {
    btn.textContent = mode === 'kids'
      ? 'Controls: Kids (tap or stick)'
      : 'Controls: Stick (classic)';
  }
  if (hint) {
    hint.textContent = mode === 'kids'
      ? 'Kids mode: use the stick or tap to walk · HIT to attack · tap blocks to queue digging · select a block then tap to queue building. Character does the jobs. Tap again cancels. Drag to look around.'
      : 'Classic: stick + JUMP only. Switch to Kids to also tap to walk, dig & build.';
  }
  // Live session picks this up next frame via save.controlMode
  const s = getSession();
  if (s && s.ui) {
    s.ui.controlMode = mode;
    if (s.input) s.input.controlMode = mode;
  }
}

/** Options toggles that only change what the play screen draws. */
const PLAY_TOGGLE_BUTTONS = [
  ['btnCoords', 'showCoords', 'Coordinates'],
  ['btnMinimap', 'showMinimap', 'Minimap'],
  ['btnAutoJump', 'autoJump', 'Auto-jump'],
];

function updatePlayToggleUi() {
  const s = getSession();
  for (const [btnId, key, label] of PLAY_TOGGLE_BUTTONS) {
    const on = getPlayToggle(key);
    const btn = document.getElementById(btnId);
    if (btn) btn.textContent = `${label}: ${on ? 'On' : 'Off'}`;
    // Live session picks it up without waiting for a reload.
    if (s && s.ui) s.ui[key] = on;
  }
}

const sound = makeDirector({ musicOn: () => save.musicOn !== false });

/** The Music and Sounds switches, and what follows from them. */
function updateSoundButtons() {
  const music = document.getElementById('btnMusic');
  if (music) music.textContent = save.musicOn !== false ? '🎵 Music: On' : '🎵 Music: Off';
  const sounds = document.getElementById('btnSounds');
  if (sounds) sounds.textContent = save.soundsOn !== false ? '🔊 Sounds: On' : '🔇 Sounds: Off';
  audioSetMuted(save.soundsOn === false);
}

function showCredits() {
  document.getElementById('creditsList').innerHTML = creditsHtml(MUSIC_TRACKS)
    + '<p>The wind, birds, crickets, cave drips and rain are made by the game itself as you play.</p>';
  setScreen('credits');
}

function updateCheatsMasterUi() {
  const btn = document.getElementById('btnCheatsMaster');
  if (btn) btn.textContent = `Cheats: ${getCheatsEnabled() ? 'On' : 'Off'}`;
}

function renderCheatsMenu() {
  const container = document.getElementById('cheatsContainer');
  if (container) renderCheatSettings(container, () => syncCheatChrome(getSession()));
}

function openBuilds() {
  openBuildMenu((id) => {
    closePrefabsPanel();
    beginPrefabPlacement(id);
  });
}

/** Apply a cheat change at once and redraw the buttons it affects. */
function syncCheats() {
  const s = getSession();
  if (s) applyCheats(s, s.ui.creative);
  syncCheatChrome(s);
  syncCreativeChrome(s);
}

const cheatHost = { close: closeCheatPanel, build: openBuilds, sync: syncCheats };

/** A pinned button does its thing straight from the play screen. */
function pressPin(id) {
  // These two need a list to pick from.
  if (id === 'hatch' || id === 'goplace') openCheatPanel();
  runCheat(id);
}

function closePrefabsPanel() {
  const panel = document.getElementById('prefabsPanel');
  if (panel) panel.classList.add('hidden');
}

function renderDiffChips() {
  const row = document.getElementById('diffRow');
  if (!row) return;
  const cur = draftDiff || save.difficultyId || 'normal';
  row.innerHTML = '';
  DIFFICULTY_IDS.forEach(id => {
    const p = DIFFICULTIES[id];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mode-chip' + (p.id === cur ? ' active' : '');
    btn.dataset.diff = p.id;
    btn.innerHTML = p.name + '<small>' + p.blurb + '</small>';
    btn.addEventListener('click', () => {
      draftDiff = p.id;
      save.difficultyId = p.id;
      writeSave();
      renderDiffChips();
    });
    row.appendChild(btn);
  });
  const hint = document.getElementById('diffHint');
  const d = getDifficulty(cur);
  if (hint && d) hint.textContent = d.name + ' · ' + d.blurb;
}

function renderSizeChips() {
  const row = document.getElementById('sizeRow');
  if (!row) return;
  const cur = draftSize || save.worldSizeId || 'standard';
  row.innerHTML = '';
  WORLD_SIZE_PRESETS.forEach(p => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mode-chip' + (p.id === cur ? ' active' : '');
    btn.dataset.size = p.id;
    btn.innerHTML = p.name + '<small>' + p.w.toLocaleString() + ' · ' + p.blurb + '</small>';
    btn.addEventListener('click', () => {
      draftSize = p.id;
      save.worldSizeId = p.id;
      save.worldSize = p.w;
      writeSave();
      renderSizeChips();
    });
    row.appendChild(btn);
  });
  const preset = worldSizePreset(cur);
  const hint = document.getElementById('sizeHint');
  if (hint && preset) {
    hint.textContent = preset.name + ' · ' + preset.w.toLocaleString() + ' blocks · ' + preset.blurb;
  }
}

/**
 * Paint a small Minecraft-ish landscape thumb from the world seed
 * (deterministic, no need to load the full world).
 */
function paintWorldThumb(canvas, meta) {
  if (!canvas) return;
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const seed = (meta && meta.seed) ? (meta.seed >>> 0) : 1;
  // simple LCG for local variation
  let s = seed || 1;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };

  // Sky
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  const dayish = (seed % 100) / 100;
  sky.addColorStop(0, dayish > 0.55 ? '#3d7ec4' : '#1a2040');
  sky.addColorStop(1, dayish > 0.55 ? '#9ec8e8' : '#3a4060');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Distant hills
  ctx.fillStyle = 'rgba(40, 70, 55, 0.55)';
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 4) {
    const y = h * 0.45 + Math.sin(x * 0.04 + seed) * 10 + rnd() * 6;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Ground band
  const groundY = h * 0.62;
  ctx.fillStyle = '#5a9e3a';
  ctx.fillRect(0, groundY, w, h - groundY);
  ctx.fillStyle = '#8b5a2b';
  ctx.fillRect(0, groundY + 8, w, h - groundY);

  // Block-ish columns
  const tiles = [ '#6fbf45', '#8b5a2b', '#7a7f88', '#c4a060', '#5a9e3a' ];
  for (let i = 0; i < 10; i++) {
    const bw = 8 + Math.floor(rnd() * 6);
    const bx = Math.floor(rnd() * (w - bw));
    const bh = 6 + Math.floor(rnd() * 14);
    ctx.fillStyle = tiles[Math.floor(rnd() * tiles.length)];
    ctx.fillRect(bx, groundY - bh, bw, bh);
  }

  // Mode accent strip
  const diff = getDifficulty(meta && meta.difficultyId);
  const accent = diff.id === 'creative' ? '#ffd60a'
    : diff.id === 'easy' ? '#7dffa0'
    : diff.id === 'hard' ? '#ff6a50'
    : '#5a9ed4';
  ctx.fillStyle = accent;
  ctx.fillRect(0, h - 3, w, 3);
}

function renderWorldList() {
  const grid = document.getElementById('worldGrid');
  const empty = document.getElementById('worldEmpty');
  if (!grid) return;
  const worlds = listWorlds();
  grid.innerHTML = '';

  if (!selectedListId || !worlds.some(w => w.id === selectedListId)) {
    selectedListId = worlds[0] ? worlds[0].id : null;
  }

  if (!worlds.length) {
    if (empty) empty.classList.remove('hidden');
  } else {
    if (empty) empty.classList.add('hidden');
  }

  // Create New World tile (Minecraft-style first action)
  const createCard = document.createElement('div');
  createCard.className = 'world-card create-card-tile';
  createCard.setAttribute('role', 'button');
  createCard.tabIndex = 0;
  createCard.innerHTML =
    '<span class="create-plus" aria-hidden="true">+</span>' +
    '<span class="create-label">Create New World</span>';
  const openCreate = () => {
    prefillSeed = null;
    draftDiff = save.difficultyId || 'normal';
    draftSize = save.worldSizeId || 'standard';
    showCreate();
  };
  createCard.addEventListener('click', openCreate);
  createCard.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openCreate(); }
  });
  grid.appendChild(createCard);

  worlds.forEach(w => {
    // div (not button) so Edit can be a real nested button
    const card = document.createElement('div');
    card.className = 'world-card' + (w.id === selectedListId ? ' selected' : '');
    card.setAttribute('role', 'option');
    card.setAttribute('aria-selected', w.id === selectedListId ? 'true' : 'false');
    card.tabIndex = 0;
    card.dataset.worldId = w.id;

    const thumb = document.createElement('canvas');
    thumb.className = 'world-card-thumb';
    thumb.width = 160;
    thumb.height = 100;
    thumb.setAttribute('aria-hidden', 'true');
    paintWorldThumb(thumb, w);

    const body = document.createElement('div');
    body.className = 'world-card-body';

    const nameEl = document.createElement('span');
    nameEl.className = 'world-card-name';
    nameEl.textContent = w.name || 'World';

    const backedEl = document.createElement('span');
    backedEl.className = 'world-card-backup';
    const backed = backedUpWhen(w.backedUpAt);
    backedEl.textContent = backed === 'never' ? 'Never backed up' : 'Backed up ' + backed;

    const modeEl = document.createElement('span');
    const diff = getDifficulty(w.difficultyId);
    modeEl.className = 'world-card-mode ' + diff.id;
    modeEl.textContent = diff.name;

    const metaEl = document.createElement('span');
    metaEl.className = 'world-card-meta';
    // size + last played only — no seed on the card
    const summary = worldSummaryLine(w);
    const lastBy = playerById(library, w.lastBy);
    metaEl.textContent = [...summary.split(' · ').slice(1), lastBy && lastBy.name].filter(Boolean).join(' · ');

    body.appendChild(nameEl);
    body.appendChild(modeEl);
    body.appendChild(metaEl);
    body.appendChild(backedEl);

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'world-card-edit';
    editBtn.textContent = '✎ Edit';
    editBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      selectedListId = w.id;
      selectWorld(w.id);
      showEditWorld(w.id);
    });

    card.appendChild(thumb);
    card.appendChild(body);
    card.appendChild(editBtn);

    const selectThis = () => {
      selectedListId = w.id;
      selectWorld(w.id);
      renderWorldList();
      updateWorldActionButtons();
    };
    card.addEventListener('click', selectThis);
    card.addEventListener('dblclick', (e) => {
      // A tap just before, in the same place, makes a tap on Edit count as a second one.
      if (e.target.closest('button')) return;
      selectedListId = w.id;
      playSelectedWorld();
    });
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); playSelectedWorld(); }
      else if (e.key === ' ') { e.preventDefault(); selectThis(); }
    });

    grid.appendChild(card);
  });
  updateWorldActionButtons();
}

function updateWorldActionButtons() {
  const has = !!selectedListId;
  document.getElementById('btnBackupAll').disabled = !listWorlds().length;
  const awards = document.getElementById('btnWorldAwards');
  if (awards) awards.disabled = !has;
  const play = document.getElementById('btnPlayWorld');
  if (play) {
    play.disabled = !has;
    if (has) {
      const meta = getWorldMeta(selectedListId);
      play.textContent = meta && meta.hasData ? 'Play Selected World' : 'Enter Selected World';
    } else {
      play.textContent = 'Play Selected World';
    }
  }
}

function showEditWorld(id) {
  const meta = getWorldMeta(id);
  if (!meta) return;
  editingWorldId = id;
  selectedListId = id;
  const nameIn = document.getElementById('inputEditName');
  const seedIn = document.getElementById('inputEditSeed');
  const metaLine = document.getElementById('editMetaLine');
  const hint = document.getElementById('copySeedHint');
  if (nameIn) nameIn.value = meta.name || '';
  if (seedIn) seedIn.value = formatSeedDisplay(meta.seed, meta.seedString);
  if (metaLine) {
    const diff = getDifficulty(meta.difficultyId);
    const size = WORLD_SIZE_PRESETS.find(p => p.id === meta.worldSizeId);
    metaLine.textContent = [
      diff.name + ' mode',
      size ? size.name + ' (' + size.w.toLocaleString() + ' wide)' : '',
      worldSummaryLine(meta).split(' · ').pop() || '',
    ].filter(Boolean).join(' · ');
  }
  if (hint) hint.textContent = 'Copy this seed to recreate the same terrain in a new world.';
  updateBackupLine();
  setScreen('edit');
}

function updateBackupLine() {
  const meta = getWorldMeta(editingWorldId);
  if (meta) document.getElementById('editBackupLine').textContent = 'Backed up: ' + backedUpWhen(meta.backedUpAt);
}

function saveEditName() {
  if (!editingWorldId) return;
  const nameIn = document.getElementById('inputEditName');
  const name = nameIn ? nameIn.value : '';
  if (renameWorld(editingWorldId, name)) {
    hintFlash('Name saved');
  }
}

function hintFlash(msg) {
  const hint = document.getElementById('copySeedHint');
  if (!hint) return false;
  const prev = hint.textContent;
  hint.textContent = msg;
  setTimeout(() => { if (hint) hint.textContent = prev; }, 1400);
  return true;
}

async function copyEditSeed() {
  const seedIn = document.getElementById('inputEditSeed');
  const text = seedIn ? seedIn.value : '';
  if (!text) return;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      seedIn.focus();
      seedIn.select();
      document.execCommand('copy');
    }
    hintFlash('Seed copied!');
  } catch (_) {
    // Fallback: select so user can Ctrl+C
    if (seedIn) {
      seedIn.focus();
      seedIn.select();
    }
    hintFlash('Seed selected — press Ctrl+C / ⌘C to copy');
  }
}

function cloneFromEditSeed() {
  if (!editingWorldId) return;
  const meta = getWorldMeta(editingWorldId);
  if (!meta) return;
  prefillSeed = formatSeedDisplay(meta.seed, meta.seedString);
  // Match size/diff as convenience when cloning terrain
  draftDiff = meta.difficultyId || 'normal';
  draftSize = meta.worldSizeId || 'standard';
  showCreate();
}

function setGenProgress(p) {
  const overlay = document.getElementById('genOverlay');
  const fill = document.getElementById('genBarFill');
  const pct = document.getElementById('genPct');
  if (!overlay) return;
  overlay.classList.toggle('hidden', p == null);
  if (p == null) return;
  const v = Math.max(0, Math.min(1, p));
  if (fill) fill.style.width = (v * 100).toFixed(0) + '%';
  if (pct) pct.textContent = (v * 100).toFixed(0) + '% · ' + WORLD_W.toLocaleString() + ' wide';
}

/** The buttons that say who is playing, on the title and world screens. */
function paintWho() {
  const player = currentPlayer(library);
  const c = chosenChar(player);
  if (!c) return;
  for (const btn of document.querySelectorAll('.who-btn')) {
    btn.querySelector('.who-name').textContent = 'Playing: ' + player.name;
    paintLook(btn.querySelector('canvas'), c.look, 'head');
  }
}

/** From a menu; `back` shows that menu again. */
function showWardrobe(back) {
  setScreen('chars');
  wardrobe.open({ done: () => { wardrobe.close(); back(); } });
}

/** Backpack > Look puts the dressing room over the game, which waits meanwhile. */
function openWardrobeInPlay(s) {
  const root = document.getElementById('screenChars');
  root.classList.remove('hidden');
  resetInput();
  saveSession(s);
  wardrobe.open({
    inPlay: true,
    done: () => {
      wardrobe.close();
      root.classList.add('hidden');
      s.ui.lookOpen = false;
      saveSession(s);
    },
  });
}

function showTitle() {
  enterMenu();
  pickSplash();
  updateSoundButtons();
  setScreen('title');
  paintWho();
  syncCreativeChrome(null);
}

function showWorlds() {
  loadSave(); // refresh meta
  if (!selectedListId) selectedListId = save.worldId || null;
  renderWorldList();
  setScreen('worlds');
  paintWho();
}

function showCreate() {
  const cloning = prefillSeed != null && String(prefillSeed).length > 0;
  if (!cloning) {
    draftDiff = save.difficultyId || 'normal';
    draftSize = save.worldSizeId || 'standard';
  }
  const nameIn = document.getElementById('inputWorldName');
  const seedIn = document.getElementById('inputSeed');
  if (nameIn) nameIn.value = cloning ? 'World Copy' : '';
  if (seedIn) seedIn.value = cloning ? String(prefillSeed) : '';
  const hint = document.getElementById('seedHint');
  if (hint) {
    hint.textContent = cloning
      ? 'Using seed from another world — same size recreates the same terrain'
      : 'Same seed + size = same terrain';
  }
  prefillSeed = null;
  renderDiffChips();
  renderSizeChips();
  setGenProgress(null);
  setScreen('create');
}

function showOptions() {
  updateSoundButtons();
  updateControlModeUi();
  updatePlayToggleUi();
  updateGraphicsUi();
  updateAutoToolUi();
  setScreen('options');
}

let controlsPage = null;
function showControls() {
  controlsPage.open();
  setScreen('keys');
}

function showCheats() {
  updateCheatsMasterUi();
  renderCheatsMenu();
  setScreen('cheats');
}

function ensureListeners() {
  if (listenersReady) return;
  listenersReady = true;
  appInput.bindings = getKeys();
  bindInput(appInput, cv, () => {
    const s = getSession();
    return s ? s.cam : { x: WORLD_W / 2, y: SURFACE_Y };
  }, { playing: () => screenName === 'play' && !textPanelOpen() });

  // The search box keeps its own keys: Esc or Enter leaves it, and a second Esc
  // then reaches the game and closes the window.
  const search = document.getElementById('blockSearch');
  search.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape' || e.key === 'Enter') {
      e.preventDefault();
      search.blur();
    }
  });
  search.addEventListener('input', () => {
    const s = getSession();
    if (!s) return;
    s.ui.creativeQuery = search.value;
    s.ui.creativeScroll = 0;
  });

  // F3: the debug menu, only when switched on and the key is not his own.
  window.addEventListener('keydown', e => {
    if (e.key !== 'F3' || screenName !== 'play' || !getDebugEnabled() || actionFor(getKeys(), 'f3')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    toggleDebugMenu();
  }, true);
  // Esc shuts a panel over the game, and goes no further. The pause key shuts
  // the shrine's little window too.
  window.addEventListener('keydown', e => {
    if (screenName !== 'play') return;
    const pause = doorAsking() && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey
      && actionFor(getKeys(), eventKey(e)) === 'pause';
    if (e.key !== 'Escape' && !pause) return;
    if (!closeOverlay()) return;
    e.stopImmediatePropagation();
  }, true);

  const menuOpen = (s) => !!(s && (s.ui.craftOpen || s.ui.chestOpen || s.ui.bagOpen || s.ui.creativeOpen || s.ui.portalOpen || s.ui.folkOpen
    || s.ui.awardsOpen || s.ui.mapOpen));

  const blockWorldInput = () => {
    appInput.pointerDown = false;
    appInput.mineTx = null;
    appInput.mineTy = null;
    appInput.placeTx = null;
    appInput.placeTy = null;
    appInput.holdMining = false;
    appInput.tapPlace = null;
  };

  cv.addEventListener('pointerdown', e => {
    if (screenName !== 'play') return;
    const s = getSession();
    // Paused: a press anywhere but the window's buttons plays on.
    if (s && s.paused) {
      s.paused = false;
      e.preventDefault();
      e.stopPropagation();
      blockWorldInput();
      return;
    }
    if (!menuOpen(s)) {
      const at = eventToStage(e);
      if (guideTap(at.x, at.y) || (e.button === 0 && mapTap(at.x, at.y))) {
        e.preventDefault();
        e.stopPropagation();
        blockWorldInput();
      }
      return;
    }
    // A tap on the window puts the on-screen keyboard away.
    search.blur();
    const p = eventToStage(e);
    gameUiPointer(p.x, p.y, 'down', {
      shift: e.shiftKey, alt: e.altKey, right: e.button === 2, touch: e.pointerType !== 'mouse',
      id: e.pointerId,
    });
    e.preventDefault();
    e.stopPropagation();
    blockWorldInput();
  }, true);

  cv.addEventListener('pointermove', e => {
    if (screenName !== 'play') return;
    const s = getSession();
    if (!menuOpen(s)) return;
    const p = eventToStage(e);
    gameUiPointer(p.x, p.y, 'move', { id: e.pointerId });
    e.preventDefault();
    e.stopPropagation();
    blockWorldInput();
  }, true);

  cv.addEventListener('pointerup', e => {
    if (screenName !== 'play') return;
    const s = getSession();
    if (!menuOpen(s)) return;
    const p = eventToStage(e);
    gameUiPointer(p.x, p.y, 'up', { id: e.pointerId });
    e.preventDefault();
    e.stopPropagation();
    blockWorldInput();
  }, true);

  // A finger the system takes away must not go on to star anything.
  cv.addEventListener('pointercancel', () => {
    if (screenName === 'play' && menuOpen(getSession())) gameUiPointer(0, 0, 'cancel');
  }, true);

  // Ahead of the game's own wheel handling, so an open menu scrolls instead.
  window.addEventListener('wheel', e => {
    if (screenName !== 'play' || e.target !== cv || !menuOpen(getSession())) return;
    const at = eventToStage(e);
    gameMenuWheel(e.deltaY, at.x, at.y, e.ctrlKey || e.metaKey);
    e.preventDefault();
    e.stopPropagation();
  }, { capture: true, passive: false });
}

/** The debug menu's code, fetched the first time it is wanted. */
let debugMenu = null;
async function toggleDebugMenu() {
  if (screenName !== 'play' || !getDebugEnabled()) return;
  if (!debugMenu) debugMenu = await import('./ui/debugMenu.js');
  if (debugMenu.debugMenuOpen()) debugMenu.closeDebugMenu();
  else {
    closeCheatPanel();
    // Or it opens unseen under the builds list.
    closePrefabsPanel();
    cancelPrefabPlacement();
    debugMenu.openDebugMenu({ sync: syncCheats });
  }
}

/** The Cheats or Debug panel is over the game, which waits. */
function menuPanelOpen() {
  return cheatPanelOpen() || !!(debugMenu && debugMenu.debugMenuOpen());
}

function closeMenuPanels() {
  closeCheatPanel();
  if (debugMenu) debugMenu.closeDebugMenu();
}

/** A panel with its own typing or buttons is up, so game keys wait. */
function textPanelOpen() {
  return ['signPanel', 'prefabsPanel', 'screenChars', 'cheatPanel', 'debugPanel', 'backupPanel', 'shrinePanel'].some(id => !document.getElementById(id).classList.contains('hidden'));
}

/** Keep the real search input over the box drawn in the Creative window. */
function syncBlockSearch(ui) {
  const el = document.getElementById('blockSearch');
  const show = !!(screenName === 'play' && ui && ui.creativeOpen && ui.searchRect && !textPanelOpen());
  if (el.classList.contains('hidden') === show) {
    el.classList.toggle('hidden', !show);
    if (!show) el.blur();
  }
  if (!show) {
    // A closed window forgets the words.
    if (ui && !ui.creativeOpen) ui.creativeQuery = '';
    return;
  }
  // The session forgets the words when a tab is tapped; the box follows it.
  if (el.value !== ui.creativeQuery) el.value = ui.creativeQuery;
  const c = cv.getBoundingClientRect();
  const r = ui.searchRect;
  const k = c.width / W;
  const css = `left:${c.left + r.x * k}px;top:${c.top + r.y * k}px;width:${r.w * k}px;height:${r.h * k}px`;
  if (el.dataset.at !== css) {
    el.dataset.at = css;
    el.style.cssText = css;
  }
}

/**
 * Canvas-drawn panels (craft / bag / creative / chest) live inside #cv at
 * z-index 1, while the chrome row sits at 210 — so an open panel had five
 * buttons floating on top of it, overlapping its footer and still catching
 * taps meant for the panel. Hide the row while a panel owns the screen; every
 * panel draws its own ✕.
 */
function syncChromeForPanels(session) {
  const ui = session && session.ui;
  const builds = !document.getElementById('prefabsPanel').classList.contains('hidden');
  // Look and the sign box are on the stage, which the buttons float above.
  const open = builds || menuPanelOpen() || doorAsking() || wardrobe.isOpen || backups.isOpen || !document.getElementById('signPanel').classList.contains('hidden') || !!(ui && (ui.craftOpen || ui.bagOpen || ui.creativeOpen || ui.chestOpen || ui.portalOpen || ui.folkOpen || ui.awardsOpen || ui.mapOpen || ui.travel));
  const layer = document.getElementById('playChrome');
  if (layer) {
    layer.classList.toggle('panel-open', open);
    // Only Menu stays over the Paused window, held down.
    const paused = !!(session && session.paused);
    layer.classList.toggle('paused', paused);
    document.getElementById('btnMenu').setAttribute('aria-pressed', String(paused));
    const inside = !!(session && session.shrine);
    if (layer.classList.contains('in-shrine') !== inside) {
      layer.classList.toggle('in-shrine', inside);
      // The buttons stand elsewhere in a shrine.
      showExtras(false);
      placeChrome(document.getElementById('cv'));
    }
    layer.classList.toggle('hud-hidden', !!(ui && ui.hideHud));
    // A window over the game puts the Extras buttons away.
    if (extrasOpen && (open || paused || (ui && ui.hideHud))) {
      showExtras(false);
      placeChrome(document.getElementById('cv'));
    }
  }
  syncBlockSearch(ui);
  document.body.classList.toggle('has-keys', !!(ui && ui.keyHints));
  syncKeyBadges(appInput.bindings, ui && ui.touchAct && ui.touchAct.kind);
  const craftBtn = document.getElementById('btnCraft');
  if (craftBtn) craftBtn.classList.toggle('has-new', hasNewRecipes());
}

function syncCreativeChrome(session) {
  const creative = !!(session && (session.ui.creative || getDifficulty(session.difficultyId).creative));
  document.body.classList.toggle('has-creative', creative);
  const btn = document.getElementById('btnCreative');
  if (btn) btn.classList.toggle('hidden', !creative || screenName !== 'play');
  const flyBtn = document.getElementById('btnFly');
  if (flyBtn) {
    const show = (creative || !!(session && session.ui.flyButton)) && screenName === 'play';
    flyBtn.classList.toggle('hidden', !show);
    const flying = !!(session && session.player && session.player.flying);
    flyBtn.classList.toggle('is-on', flying);
    setWord(flyBtn, flying ? 'Flying' : 'Fly');
    flyBtn.title = flying ? 'Fly ON — tap to walk' : 'Fly OFF — tap to fly (creative)';
  }
}

/** Whether Extras has its buttons out. Never saved. */
let extrasOpen = false;

function showExtras(open) {
  extrasOpen = open;
  document.getElementById('cheatsChrome').classList.toggle('shut', !open);
  document.getElementById('btnExtras').setAttribute('aria-expanded', String(open));
}

function syncCheatChrome(session) {
  const container = document.getElementById('cheatsChrome');
  if (!container) return;
  container.innerHTML = '';
  const extras = document.getElementById('btnExtras');

  // Only render if we're in play mode
  if (screenName !== 'play') {
    extras.classList.add('hidden');
    showExtras(false);
    return;
  }

  if (getCheatsEnabled()) {
    for (const id of getPins()) if (isCheatActive(id)) container.appendChild(pinButton(id, pressPin));
    const all = document.createElement('button');
    all.type = 'button';
    all.className = 'icon-btn play-chrome chrome-btn cheat-icon';
    all.id = 'cheatBtnmenu';
    all.title = 'All the cheats';
    all.addEventListener('mousedown', e => e.preventDefault());
    faceButton(all, glyph('⭐'), 'Cheats');
    all.addEventListener('click', openCheatPanel);
    container.appendChild(all);
  }
  if (getDebugEnabled()) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'icon-btn play-chrome chrome-btn cheat-icon';
    btn.id = 'btnDebugMenu';
    btn.title = 'Debug menu (F3)';
    btn.addEventListener('mousedown', e => e.preventDefault());
    faceButton(btn, glyph('🔧'), 'Debug');
    btn.addEventListener('click', toggleDebugMenu);
    container.appendChild(btn);
  }
  // Extras is there only when it has something to open.
  extras.classList.toggle('hidden', !container.childElementCount);
  document.getElementById('playChrome').classList.toggle('has-debug', getDebugEnabled());
  showExtras(extrasOpen && container.childElementCount > 0);
  placeChrome(cv);
}

function resetInput() {
  appInput.pointerDown = false;
  appInput.mineTx = null;
  appInput.mineTy = null;
  appInput.stickX = 0;
  appInput.stickY = 0;
  appInput._touchAttack = false;
  appInput.jump = false;
  appInput.tapPlace = null;
  appInput.holdMining = false;
}

async function startNewWorldFromCreate() {
  ensureAudio();
  ensureListeners();
  resetInput();

  const nameIn = document.getElementById('inputWorldName');
  const seedIn = document.getElementById('inputSeed');
  const name = nameIn ? nameIn.value : '';
  const seedInput = seedIn ? seedIn.value : '';

  const meta = createWorldEntry({
    name,
    seedInput,
    difficultyId: draftDiff,
    worldSizeId: draftSize,
    worldHeight: NEW_WORLD_H,
  });

  applyWorldSize(meta.worldSize, { height: meta.worldHeight });
  const needsProgress = meta.worldSize >= 2048;
  if (needsProgress) setGenProgress(0);

  const createBtn = document.getElementById('btnCreatePlay');
  const cancelBtn = document.getElementById('btnCreateCancel');
  if (createBtn) createBtn.disabled = true;
  if (cancelBtn) cancelBtn.disabled = true;

  try {
    openingWorld = true;
    await enterPlay(false, {
      worldSizeId: meta.worldSizeId,
      worldHeight: heightOf(meta.worldHeight),
      difficultyId: meta.difficultyId,
      seed: meta.seed,
      onProgress: needsProgress ? setGenProgress : null,
      input: appInput,
    });
    setGenProgress(null);
    setScreen('play');
    syncCreativeChrome(getSession());
  } catch (err) {
    console.error(err);
    setGenProgress(null);
    alert('Could not create world: ' + (err && err.message ? err.message : err));
    // remove empty meta if gen failed?
    deleteWorld(meta.id);
    showCreate();
  } finally {
    openingWorld = false;
    if (createBtn) createBtn.disabled = false;
    if (cancelBtn) cancelBtn.disabled = false;
  }
}

async function playSelectedWorld() {
  if (!selectedListId) return;
  ensureAudio();
  ensureListeners();
  resetInput();

  const meta = getWorldMeta(selectedListId);
  if (!meta) return;

  const playBtn = document.getElementById('btnPlayWorld');
  if (playBtn) playBtn.disabled = true;

  try {
    openingWorld = true;
    if (meta.hasData) {
      const ok = loadWorldData(selectedListId);
      if (save.mustNotOpen) {
        alert(save.tooNew
          ? 'This world is from a newer version, so it was left just as it is. Update the game first.'
          : 'This world could not be read, so it was left just as it is. Making room on this device may help.');
        return;
      }
      if (!ok) {
        // Corrupt / missing payload — regenerate from seed
        const damaged = save.loadError; // selectWorld starts `save` afresh
        selectWorld(selectedListId);
        save.loadError = damaged;
        save.seed = meta.seed;
        save.seedString = meta.seedString;
        save.difficultyId = meta.difficultyId;
        save.worldSizeId = meta.worldSizeId;
        save.hasWorld = false;
        applyWorldSize(meta.worldSize, { height: meta.worldHeight });
        const needsProgress = meta.worldSize >= 2048;
        if (needsProgress) setGenProgress(0);
        await enterPlay(false, {
          worldSizeId: meta.worldSizeId,
          worldHeight: heightOf(meta.worldHeight),
          difficultyId: meta.difficultyId,
          seed: meta.seed,
          onProgress: needsProgress ? setGenProgress : null,
          input: appInput,
        });
      } else {
        applyWorldSize(meta.worldSize, { height: save.worldHeight });
        await enterPlay(true, {
          worldSizeId: meta.worldSizeId,
          difficultyId: meta.difficultyId,
          input: appInput,
        });
      }
    } else {
      // Never finished generating — gen with stored seed
      selectWorld(selectedListId);
      save.seed = meta.seed;
      save.seedString = meta.seedString;
      save.difficultyId = meta.difficultyId;
      save.worldSizeId = meta.worldSizeId;
      applyWorldSize(meta.worldSize, { height: meta.worldHeight });
      const needsProgress = meta.worldSize >= 2048;
      if (needsProgress) setGenProgress(0);
      await enterPlay(false, {
        worldSizeId: meta.worldSizeId,
        worldHeight: heightOf(meta.worldHeight),
        difficultyId: meta.difficultyId,
        seed: meta.seed,
        onProgress: needsProgress ? setGenProgress : null,
        input: appInput,
      });
    }
    setGenProgress(null);
    setScreen('play');
    syncCreativeChrome(getSession());
  } catch (err) {
    console.error(err);
    setGenProgress(null);
    alert('Could not load world: ' + (err && err.message ? err.message : err));
  } finally {
    openingWorld = false;
    if (playBtn) playBtn.disabled = false;
    updateWorldActionButtons();
  }
}

function confirmDeleteFromEdit() {
  const id = editingWorldId || selectedListId;
  if (!id) return;
  const meta = getWorldMeta(id);
  if (!meta) return;
  const ok = confirm('Delete "' + meta.name + '" forever, with everyone\u2019s things in it? This cannot be undone.');
  if (!ok) return;
  deleteWorld(id);
  editingWorldId = null;
  selectedListId = null;
  showWorlds();
}

function frame(now) {
  try {
    frameBody(now);
  } catch (err) {
    // Nothing may escape: a single throw here would end the rAF chain forever
    // and freeze the game on a blank page (iPad "green screen").
    reportFatal('frame', err);
  } finally {
    requestAnimationFrame(frame);
  }
}

/** A panel's own work, done from the frame loop. */
function inPanel(id, fn) {
  try { fn(); } catch (err) {
    if (!closeBrokenPanels(err)) caught(id, err);
  }
}

function frameBody(now) {
  const frameMs = now - last;
  const dt = Math.min(0.05, frameMs / 1000);
  last = now;
  if (screenName !== 'play') judgeFrom = now + JUDGE_DELAY_MS;
  safely('sound', () => sound.tick(getSession(), Date.now()));

  if (screenName === 'play') {
    const s = getSession();
    if (!s && !_noSessionReported) {
      // Play screen with no session: the world never renders and every chrome
      // button except ☰ Menu early-returns, so the game looks frozen.
      _noSessionReported = true;
      reportFatal('session', new Error('play screen entered with no session'));
    }
    inPanel('screenChars', () => {
      if (s && s.ui.lookOpen && !wardrobe.isOpen) openWardrobeInPlay(s);
      wardrobe.tick(now);
    });
    try {
      // The Cheats and Debug panels hold the game; Step still moves it one frame.
      const gdt = s ? debugDt(s, menuPanelOpen() || doorAsking() ? 0 : dt) : 0;
      if (s && !wardrobe.isOpen && gdt > 0) gameUpdate(gdt);
      // Held by the debug menu, the game still answers Esc.
      else if (s && s.dbg && s.dbg.hold && s.input.pauseToggle && !wardrobe.isOpen) {
        s.input.pauseToggle = false;
        pressPause();
      }
    } catch (err) {
      if (caught('update', err) && s && s.ui) toast(s.ui, 'Something went wrong, but you can keep playing');
      if (s && !s.shrine) tickAutosave(s, dt);
    }
    safely('frame rate', () => watchFrameRate(frameMs, now, s));
    safely('use button', () => syncTouchActButton(s));
    safely('turn button', () => syncTurnButton(s));
    safely('help light', () => syncHelpLight(s));
    safely('undo button', () => syncUndoBuildButton(s));
    safely('pause window', () => syncPauseWindow(s));
    inPanel('signPanel', syncSignPanel);
    try { syncChromeForPanels(s); } catch (err) {
      // Never leave the buttons, and with them Menu, hidden.
      caught('buttons', err);
      document.getElementById('playChrome').classList.remove('panel-open');
    }
    if (ctx) {
      // Always paint a base fill first — clearRect alone leaves body green through a failed frame
      try {
        ctx.fillStyle = '#142820';
        ctx.fillRect(0, 0, W, H);
      } catch (_) {}
      try {
        if (s) {
          gameRender(ctx);
          if (s.dbg && s.dbg.draw) s.dbg.draw(ctx, s);
        } else drawMenuBackdrop(ctx, now);
      } catch (err) {
        caught('render', err);
        try {
          ctx.fillStyle = '#1a2830';
          ctx.fillRect(0, 0, W, H);
          ctx.fillStyle = '#e8fff0';
          ctx.font = '700 18px system-ui';
          ctx.textAlign = 'center';
          ctx.fillText('Something went wrong drawing', W / 2, H / 2 - 12);
          ctx.font = '600 14px system-ui';
          ctx.fillText('Tap Menu (top left), then Save and leave', W / 2, H / 2 + 16);
        } catch (_) {}
      }
    }
  } else if (ctx) {
    inPanel('screenChars', () => wardrobe.tick(now));
    if (!openingWorld || canvasEmpty) drawMenuBackdrop(ctx, now);
    canvasEmpty = false;
    syncTouchActButton(null);
    syncTurnButton(null);
    syncUndoBuildButton(null);
  }
}

function drawMenuBackdrop(ctx, now) {
  try {
    drawTitleScene(ctx, now, chosenLook(library));
  } catch (err) {
    // Never let the picture take the menu down with it.
    if (!drawMenuBackdrop.failed) console.warn('[blockbound] title scene', err);
    drawMenuBackdrop.failed = true;
    paintMenuSky(ctx);
  }
}

function paintMenuSky(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#4d6fb0');
  g.addColorStop(1, '#f0b48a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

/** Repaint the logo at real pixel size. `scale` is screen pixels per stage unit. */
function drawTitleLogo(scale) {
  const c = document.getElementById('logoCanvas');
  if (!c) return;
  const cssW = Math.round((ORIENTATION === 'landscape' ? 232 : Math.min(300, H * 0.43)) * scale);
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  c.width = Math.round(cssW * dpr);
  c.height = Math.round(cssW * LOGO_ASPECT * dpr);
  c.style.width = cssW + 'px';
  const g = c.getContext('2d');
  if (g) drawLogo(g, c.width);
  afterPandaArt(() => drawTitleLogo(scale));
}

function wireUI() {
  document.getElementById('btnSingleplayer').addEventListener('click', showWorlds);
  document.getElementById('btnWorldsBack').addEventListener('click', showTitle);
  wardrobe = makeWardrobe({
    root: document.getElementById('screenChars'),
    onChange: () => {
      const s = screenName === 'play' ? getSession() : null;
      if (s) s.player.look = chosenLook(library);
      paintWho();
    },
  });
  document.getElementById('btnWho').addEventListener('click', () => showWardrobe(showTitle));
  document.getElementById('btnWhoWorlds').addEventListener('click', () => showWardrobe(showWorlds));
  document.getElementById('btnCreateCancel').addEventListener('click', showWorlds);
  document.getElementById('btnCreatePlay').addEventListener('click', () => {
    startNewWorldFromCreate();
  });
  document.getElementById('btnPlayWorld').addEventListener('click', () => {
    playSelectedWorld();
  });
  backups = makeBackupPanel({
    root: document.getElementById('backupPanel'),
    input: document.getElementById('backupFile'),
    onChange: () => {
      if (screenName === 'worlds') renderWorldList();
      else if (screenName === 'edit') updateBackupLine();
    },
    onBrought: (id) => {
      selectedListId = id;
      renderWorldList();
      const grid = document.getElementById('worldGrid');
      const card = grid.querySelector('.world-card.selected');
      if (card) grid.scrollTop = card.offsetTop - grid.offsetTop;
    },
  });
  document.getElementById('btnBringIn').addEventListener('click', () => backups.pick());
  document.getElementById('btnBackupAll').addEventListener('click', () => {
    backups.backup(() => listWorlds().map(w => storedWorld(w.id)));
  });
  document.getElementById('btnEditBackup').addEventListener('click', () => {
    backups.backup(() => [storedWorld(editingWorldId)]);
  });
  const pausePanel = document.getElementById('pausePanel');
  const paused = (id, act) => document.getElementById(id).addEventListener('click', () => {
    const s = getSession();
    if (s) act(s);
  });
  paused('btnPauseKeep', (s) => { s.paused = false; });
  paused('btnPauseAwards', () => openAwards());
  paused('btnPauseBackup', () => backups.backup(playingWorld));
  paused('btnPauseShrine', (s) => { if (s.shrine) s.shrine.leave(); });
  paused('btnPauseLeave', () => leaveWorld());
  // A clicked button must not keep the focus, and with it Space and Enter.
  pausePanel.addEventListener('mousedown', e => e.preventDefault());
  // Ahead of the game's keys, which would swallow these.
  window.addEventListener('keydown', e => {
    if (backups.isOpen) {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      backups.close();
    } else {
      const s = screenName === 'play' ? getSession() : null;
      const onIt = pausePanel.contains(document.activeElement) && (e.key === 'Enter' || e.key === ' ');
      if (!s || !s.paused || !(e.key === 'Tab' || onIt)) return;
    }
    e.stopImmediatePropagation();
  }, true);
  document.getElementById('btnWorldAwards').addEventListener('click', async () => {
    await playSelectedWorld();
    openAwards();
  });

  // Edit world screen
  const editBack = document.getElementById('btnEditBack');
  if (editBack) editBack.addEventListener('click', showWorlds);
  const editSave = document.getElementById('btnEditSave');
  if (editSave) editSave.addEventListener('click', saveEditName);
  const editDel = document.getElementById('btnEditDelete');
  if (editDel) editDel.addEventListener('click', confirmDeleteFromEdit);
  const copySeed = document.getElementById('btnCopySeed');
  if (copySeed) copySeed.addEventListener('click', () => { copyEditSeed(); });
  const cloneSeed = document.getElementById('btnCloneSeed');
  if (cloneSeed) cloneSeed.addEventListener('click', cloneFromEditSeed);

  document.getElementById('btnRandomSeed').addEventListener('click', () => {
    const seedIn = document.getElementById('inputSeed');
    if (seedIn) seedIn.value = String(randomSeed());
    const hint = document.getElementById('seedHint');
    if (hint && seedIn) {
      const p = parseSeed(seedIn.value);
      hint.textContent = 'Seed → ' + p.seed + (p.random ? ' (random)' : '');
    }
  });
  const seedIn = document.getElementById('inputSeed');
  if (seedIn) {
    seedIn.addEventListener('input', () => {
      const hint = document.getElementById('seedHint');
      if (!hint) return;
      const raw = seedIn.value.trim();
      if (!raw) {
        hint.textContent = 'Blank = random seed each create';
        return;
      }
      const p = parseSeed(raw);
      hint.textContent = 'Resolves to ' + p.seed + (p.seedString !== String(p.seed) ? ' (from text)' : '');
    });
  }

  const howBtn = document.getElementById('btnHow');
  howBtn.addEventListener('click', () => {
    const panel = document.getElementById('howPanel');
    const shut = panel.classList.toggle('hidden');
    document.getElementById('screenTitle').classList.toggle('how-open', !shut);
    howBtn.textContent = shut ? 'How to Play' : '✕ Close';
    howBtn.classList.toggle('menu-exit', !shut);
    // The same button is the way out, so it goes to where every menu has one.
    if (shut) document.getElementById('btnSingleplayer').after(howBtn);
    else panel.querySelector('.menu-head').prepend(howBtn);
  });
  document.getElementById('btnOptions').addEventListener('click', showOptions);
  document.getElementById('btnGraphics').addEventListener('click', cycleGraphics);
  document.getElementById('btnAutoTool').addEventListener('click', () => {
    setAutoTool(!getAutoTool());
    updateAutoToolUi();
  });
  document.getElementById('btnOptionsBack').addEventListener('click', showTitle);

  offlinePanel = makeOfflinePanel({ register: registerWorker });
  const showOffline = (back) => { setScreen('offline'); offlinePanel.open(back); };
  document.getElementById('btnOffline').addEventListener('click', () => showOffline(showTitle));
  document.getElementById('btnOfflineOptions').addEventListener('click', () => showOffline(showOptions));

  controlsPage = makeControlsPage({
    list: document.getElementById('keyList'),
    message: document.getElementById('keyMessage'),
    isOpen: () => screenName === 'keys',
    onChange: (map) => { appInput.bindings = map; },
    onBack: showOptions,
  });
  document.getElementById('btnKeys').addEventListener('click', showControls);
  document.getElementById('btnKeysReset').addEventListener('click', () => controlsPage.reset());
  document.getElementById('btnKeysBack').addEventListener('click', showOptions);

  const debugSwitch = document.getElementById('btnDebugSwitch');
  const debugUi = () => { debugSwitch.textContent = `Debug menu: ${getDebugEnabled() ? 'On' : 'Off'}`; };
  document.getElementById('btnDebug').addEventListener('click', () => { debugUi(); setScreen('debug'); });
  document.getElementById('btnDebugBack').addEventListener('click', showOptions);
  debugSwitch.addEventListener('click', () => {
    setDebugEnabled(!getDebugEnabled());
    debugUi();
    // Off puts everything it was doing back to normal.
    const s = getSession();
    if (s && !getDebugEnabled()) s.dbg = null;
  });
  document.getElementById('btnCheats').addEventListener('click', showCheats);
  document.getElementById('btnCheatsBack').addEventListener('click', showOptions);

  setCheatHost(cheatHost);
  document.getElementById('btnCheatsMaster').addEventListener('click', () => {
    setCheatsEnabled();
    updateCheatsMasterUi();
    renderCheatsMenu();
    syncCheats();
  });
  document.getElementById('btnCheatPanelBack').addEventListener('click', cheatPanelBack);

  document.getElementById('btnClosePrefabs').addEventListener('click', () => {
    closePrefabsPanel();
    cancelPrefabPlacement();
  });

  document.getElementById('btnUndoBuild').addEventListener('click', () => {
    undoLastPrefab();
    closePrefabsPanel();
  });

  document.getElementById('btnSignSave').addEventListener('click', () => {
    closeSignPanel(document.getElementById('signInput').value);
  });
  document.getElementById('btnSignClear').addEventListener('click', () => closeSignPanel(''));
  document.getElementById('btnSignCancel').addEventListener('click', () => closeSignPanel(null));
  document.getElementById('signInput').addEventListener('keydown', (e) => {
    // Typing must not reach the game keys, which also swallow w, a, s, d and space.
    e.stopPropagation();
    if (e.key === 'Enter') closeSignPanel(e.target.value);
    else if (e.key === 'Escape') closeSignPanel(null);
  });

  document.getElementById('btnUndoLastBuild').addEventListener('click', () => {
    undoLastPrefab();
    syncUndoBuildButton(getSession());
  });

  for (const [id, key] of [['btnMusic', 'musicOn'], ['btnSounds', 'soundsOn']]) {
    document.getElementById(id).addEventListener('click', () => {
      save[key] = save[key] === false;
      writeSave();
      updateSoundButtons();
      // Only from a tap: a browser refuses music asked for any other way.
      sound.track.music.refresh();
    });
  }
  document.getElementById('btnCredits').addEventListener('click', showCredits);
  document.getElementById('btnCreditsBack').addEventListener('click', showOptions);
  for (const [btnId, key] of PLAY_TOGGLE_BUTTONS) {
    const btn = document.getElementById(btnId);
    if (!btn) continue;
    btn.addEventListener('click', () => {
      setPlayToggle(key);
      updatePlayToggleUi();
    });
  }
  const ctrlBtn = document.getElementById('btnControlMode');
  if (ctrlBtn) {
    ctrlBtn.addEventListener('click', () => {
      const next = getControlMode() === 'kids' ? 'classic' : 'kids';
      setControlMode(next);
      updateControlModeUi();
      updateAutoToolUi();
    });
  }
  document.getElementById('btnHub').addEventListener('click', () => {
    window.location.href = 'https://jmitchell238.github.io/arcade-hub/';
  });
  /** Screen pixels a finger may slide past a button's edge and still press it. */
  const SLIP = 16;
  /** iPad-safe chrome bind: pointerup so canvas cannot steal the tap. */
  function bindPlayChrome(id, handler) {
    const el = document.getElementById(id);
    if (!el) return;
    let lastFire = 0;
    const fire = (e) => {
      const now = performance.now();
      if (now - lastFire < 350) return; // ignore click after pointerup
      // Chrome clicks a button that went away under the finger.
      if (e.type === 'click' && !el.getBoundingClientRect().width) return;
      lastFire = now;
      e.preventDefault();
      e.stopPropagation();
      try {
        handler(e);
      } catch (err) {
        const s = getSession();
        if (caught('button ' + id, err) && s) toast(s.ui, 'That button had a problem');
      }
    };
    // Only a press that began on the button and ends over it: a mouse dragged
    // here from the world, or a finger slid off, must not press it.
    let pressed = null;
    el.addEventListener('pointerdown', e => { pressed = e.pointerId; });
    el.addEventListener('pointercancel', () => { pressed = null; });
    el.addEventListener('pointerup', e => {
      const began = pressed === e.pointerId;
      pressed = null;
      const r = el.getBoundingClientRect();
      // No size: it went away while the finger was down.
      const over = r.width > 0 && e.clientX > r.left - SLIP && e.clientX < r.right + SLIP
        && e.clientY > r.top - SLIP && e.clientY < r.bottom + SLIP;
      if (began && over && !(e.button > 0)) fire(e);
    }, { passive: false });
    el.addEventListener('click', fire);
    // A focused button would answer Space and Enter meant for the game.
    el.addEventListener('mousedown', e => e.preventDefault());
  }

  function uiToast(s, msg) {
    if (!s || !s.ui) return;
    s.ui.toast = msg;
    s.ui.toastT = 1.6;
  }

  // The same thing Esc does: shut what is open, or else open the Paused window.
  bindPlayChrome('btnMenu', () => {
    const s = getSession();
    // No game to pause: still the way out.
    if (!s) return leaveWorld();
    if (!closeOverlay() && !backups.isOpen && !wardrobe.isOpen) pressPause();
  });
  bindPlayChrome('btnExtras', () => {
    showExtras(!extrasOpen);
    // Made afresh, so the clock button shows the time of day it now is.
    syncCheatChrome(getSession());
  });
  bindPlayChrome('btnResetRoom', () => {
    const s = getSession();
    if (s && s.shrine) s.shrine.reset();
  });
  bindPlayChrome('btnLeaveShrine', () => {
    const s = getSession();
    if (s && s.shrine) s.shrine.leave();
  });
  // Its own button, so a finger on it never walks or shines.
  bindPlayChrome('btnShrineHelp', () => {
    appInput.helpPressed = true;
  });
  bindPlayChrome('btnCraft', () => {
    const s = getSession();
    if (!s) {
      alert('No world loaded — open a world first');
      return;
    }
    s.ui.bagOpen = false;
    s.ui.creativeOpen = false;
    s.ui.chestOpen = null;
    s.ui.invPick = null;
    s.ui.craftOpen = !s.ui.craftOpen;
    if (s.ui.craftOpen) {
      s.ui.craftTab = 'all';
      s.ui.craftScroll = 0;
      s.ui.craftSelected = null;
      s.ui.craftBack = [];
    } else {
      uiToast(s, 'Craft closed');
    }
  });
  bindPlayChrome('btnBag', () => {
    const s = getSession();
    if (!s) {
      alert('No world loaded — open a world first');
      return;
    }
    s.ui.craftOpen = false;
    s.ui.creativeOpen = false;
    s.ui.chestOpen = null;
    s.ui.invPick = null;
    s.ui.bagOpen = !s.ui.bagOpen;
    uiToast(s, s.ui.bagOpen ? 'Backpack open' : 'Backpack closed');
  });
  bindPlayChrome('btnCreative', () => {
    const s = getSession();
    if (!s) return;
    if (!s.ui.creative) {
      uiToast(s, 'Creative only — start a Creative world');
      return;
    }
    s.ui.craftOpen = false;
    s.ui.bagOpen = false;
    s.ui.chestOpen = null;
    s.ui.invPick = null;
    s.ui.creativeOpen = !s.ui.creativeOpen;
    if (s.ui.creativeOpen) s.ui.creativeScroll = s.ui.creativeScroll || 0;
    uiToast(s, s.ui.creativeOpen ? 'Creative blocks open' : 'Creative closed');
  });
  bindPlayChrome('btnFly', () => {
    const s = getSession();
    if (!s || !s.player) return;
    if (!s.player.canFly) {
      uiToast(s, 'Fly is Creative only');
      return;
    }
    s.input.flyToggle = true;
    uiToast(s, s.player.flying ? 'Toggling fly…' : 'Toggling fly…');
  });
  bindPlayChrome('btnTurn', () => {
    const s = getSession();
    if (s && s.input) s.input.turnPressed = true;
  });
  bindPlayChrome('btnTouchAct', () => {
    const s = getSession();
    if (!s || !s.ui || !s.ui.touchAct) return;
    const kind = s.ui.touchAct.kind;
    if (kind === 'use' || kind === 'eat') s.input.usePressed = true;
    else if (kind === 'attack') s.input.attackPressed = true;
  });

  const forceUp = document.getElementById('btnForceUpdate');
  if (forceUp) {
    forceUp.addEventListener('click', () => {
      location.replace('update.html?from=options');
    });
  }
  const modeBtn = document.getElementById('btnMode');
  if (modeBtn) {
    modeBtn.classList.add('hidden');
    modeBtn.style.display = 'none';
  }
  // Use / Hit chrome buttons removed — tap doors/chests/enemies instead (F / X still on keyboard)

  const ver = GAME_VERSION_LABEL;
  ['versionTag', 'versionMenu', 'versionOptions'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = ver;
  });

  // Orientation / resize
  window.addEventListener('resize', resizeCanvas);
  window.addEventListener('orientationchange', () => {
    setTimeout(resizeCanvas, 100);
  });
}

// ---------- PWA auto-update (aggressive — iPads were stuck on 1.9.035) ----------

/**
 * Whether this page was already under a service worker when it loaded.
 *
 * This is the difference between "a new version took over" and "a worker
 * claimed a page that had none yet". Only the first is worth reloading for.
 * Reloading on a first claim is a loop: the reload lands on a page that once
 * again starts out uncontrolled, gets claimed, and reloads again.
 */
const HAD_CONTROLLER_AT_LOAD =
  'serviceWorker' in navigator && !!navigator.serviceWorker.controller;

/**
 * Reloads are capped per tab. Every auto-reload path here has, at some point,
 * managed to retrigger itself; a hard ceiling means the worst case is a stale
 * build instead of a title screen that flickers forever. Each release has its
 * own count: a loop stays on one, and a window left open all day may meet many.
 */
const RELOAD_KEY = 'bb-sw-reloads';
const MAX_RELOADS = 2;

function reloadBudgetSpent() {
  return reloadsSpent() >= MAX_RELOADS;
}

/** How often this tab has reloaded itself out of the release it is running. */
function reloadsSpent() {
  try {
    const [n, build] = (sessionStorage.getItem(RELOAD_KEY) || '').split(' ');
    return build === GAME_VERSION ? parseInt(n, 10) || 0 : 0;
  } catch (_) { return 0; }
}

function spendReloadBudget() {
  try {
    sessionStorage.setItem(RELOAD_KEY, `${reloadsSpent() + 1} ${GAME_VERSION}`);
  } catch (_) {}
}

/** Whether a worker is in charge of this page yet; the first one is not an update. */
let controlled = HAD_CONTROLLER_AT_LOAD;
/** This game's registration, once known. */
let swReg = null;

function safeReloadForUpdate() {
  if (window.__bbReloaded) return;
  if (!controlled) {
    // First claim on a fresh page, not an update. Nothing to reload for.
    console.info('[sw] first claim — no reload needed');
    return;
  }
  if (screenName !== 'title') {
    window.__bbPendingReload = true;
    return;
  }
  if (reloadBudgetSpent()) {
    console.warn('[sw] reload budget spent — staying on this build');
    return;
  }
  window.__bbReloaded = true;
  spendReloadBudget();
  location.reload();
}

/** A new release is saved and waiting: let it take over, if nobody is busy. */
function applyWaitingUpdate() {
  if (screenName === 'title' && swReg && swReg.waiting) swReg.waiting.postMessage({ type: 'SKIP_WAITING' });
}

/** A release that failed to save is asked for again later and later, not every 45 s. */
const RETRY_FIRST_MS = 2 * 60 * 1000;
const RETRY_MAX_MS = 30 * 60 * 1000;
let retryMs = 0;
let retryAt = 0;
const watched = new WeakSet();

function watchInstallingWorker(reg) {
  const worker = reg.installing;
  if (!worker || watched.has(worker)) return;
  watched.add(worker);
  let saved = false;
  worker.addEventListener('statechange', () => {
    if (worker.state === 'installed') {
      saved = true;
      retryMs = retryAt = 0;
      applyWaitingUpdate();
    } else if (worker.state === 'redundant' && !saved) {
      retryMs = Math.min(retryMs * 2 || RETRY_FIRST_MS, RETRY_MAX_MS);
      retryAt = Date.now() + retryMs;
    }
  });
}

function canHaveWorker() {
  return 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' ||
    location.hostname === '127.0.0.1');
}

/** Keep hold of this game's registration; a new one after a first save failed. */
function adopt(reg) {
  // Where workers are blocked, register() can answer with nothing.
  if (!reg) return reg;
  if (reg !== swReg) reg.addEventListener('updatefound', () => watchInstallingWorker(reg));
  swReg = reg;
  applyWaitingUpdate();
  watchInstallingWorker(reg);
  return reg;
}

/** For the Download button: ask for the worker now, without waiting to try again. */
async function registerWorker() {
  return adopt(await navigator.serviceWorker.register('./sw-bb.js', { updateViaCache: 'none' }));
}

function registerSW() {
  if (!canHaveWorker()) return;

  navigator.serviceWorker.addEventListener('message', (e) => {
    if (!e.data) return;
    // BB_GOTO_UPDATE is an explicit "you are broken, go get fixed" signal and is
    // always honoured. BB_RELOAD fires on every activation, including the very
    // first one on a clean install — treating that as "go to the update page"
    // sends a perfectly healthy tab through the cleanup flow on every load.
    if (e.data.type === 'BB_GOTO_UPDATE') {
      location.replace('update.html?from=sw-msg');
    } else if (e.data.type === 'BB_RELOAD') {
      safeReloadForUpdate();
    }
  });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (controlled) safeReloadForUpdate();
    controlled = true;
  });

  // Abandon foreign registrations (especially the old sw.js?v=1.9.038), but
  // KEEP an existing sw-bb.js. Unregistering the good worker on every load and
  // immediately re-registering it forces a fresh install + claim each time,
  // which fires controllerchange, which reloads, which does it all again —
  // the flicker loop. Re-register only when it is genuinely missing.
  // Only this game's address: other apps of the same site have workers too.
  const scope = new URL('./', location.href).href;
  navigator.serviceWorker.getRegistrations().then((regs) => {
    const isOurs = (r) => {
      const w = r.active || r.waiting || r.installing;
      return !!(w && w.scriptURL && w.scriptURL.indexOf('sw-bb.js') !== -1);
    };
    const here = regs.filter(r => r.scope === scope);
    const mine = here.filter(isOurs);
    return Promise.all(here.filter(r => !isOurs(r)).map(r => r.unregister()))
      .then(() => mine[0] || null);
  }).then((existing) =>
    existing || navigator.serviceWorker.register('./sw-bb.js', { updateViaCache: 'none' })
  ).then(reg => {
    adopt(reg);
    const checkForUpdate = () => { if (Date.now() >= retryAt) swReg.update().catch(() => {}); };
    checkForUpdate();
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) checkForUpdate();
    });
    window.addEventListener('focus', checkForUpdate);
    setInterval(checkForUpdate, 45 * 1000);
    // Another app of this site may have cleared the saved files.
    navigator.serviceWorker.ready.then(saveForOffline);
    try { localStorage.setItem('bb-build', GAME_VERSION); } catch (_) {}
  }).catch(err => console.warn('[sw] register failed', err));
}

loadSave();
preferKidsOnTouch(); // iPad / phones → Kids controls (unless parent chose Classic)
selectedListId = save.worldId || null;
resizeCanvas();
wireUI();
watchScrollHints(document.getElementById('stage'));
pickSplash();
updateSoundButtons();
sound.listen();
updateControlModeUi();
updatePlayToggleUi();
setScreen('title');
paintWho();
// Closing, reloading or leaving Safari must not cost any work.
// For the browser tests.
window.__bbSound = sound;
saveOnLeave(document, window, () => (screenName === 'play' ? getSession() : null));
registerSW();
keepStorage();

// The picture behind the menu takes a while to paint the first time. Put a sky
// behind the logo and buttons first, so they are on screen while it does.
requestAnimationFrame(() => {
  if (ctx) paintMenuSky(ctx);
  setTimeout(() => {
    loadTextures().catch(err => console.warn('texture load', err));
    requestAnimationFrame(frame);
  });
});

// The title is up and its buttons work: stands down the rescue guard in index.html.
window.__bbStarted?.();
