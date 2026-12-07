// Derelict Drift — boot and the one loop: input is read every frame, the
// world advances in fixed 1/60 s steps, and the renderer paints what is
// there. Screens: title, play, paused, game over and win. The mouse drives
// the buttons below the canvas (Start, Scan, Dock, Pause, Restart); the
// keyboard flies the ship.
//
// ?seed=N fixes the belt. ?shot=start|play|dock|win (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_OVER, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import {
  createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN,
} from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const input = createInput();

const btnStart = document.getElementById('btn-start');
const btnScan = document.getElementById('btn-scan');
const btnDock = document.getElementById('btn-dock');
const btnPause = document.getElementById('btn-pause');
const btnRestart = document.getElementById('btn-restart');

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, world.nearestSite(400));
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    btnStart.textContent = 'RESTART';
    announce('Playing. Recover 6 data cores, then return to the beacon.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.cores > best) {
      best = world.state.cores;
      saveBest(best);
    }
    announce(won
      ? `Survey complete. ${world.state.cores} cores aboard.`
      : `${world.state.overReason} Cores: ${world.state.cores}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      btnPause.textContent = 'RESUME';
      announce('Paused.');
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      btnPause.textContent = 'PAUSE';
      announce('Playing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { turn: 0, thrust: false, brake: false, scan: false, dock: false }, true);
      return;
    }
    const events = world.step(STEP, input.intent(), false);
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, world.nearestSite(400));
  }

  btnStart.addEventListener('click', () => {
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) startGame();
    else { world.reset(); accumulator = 0; announce('Restarted. 6 cores out there.'); }
  });
  btnScan.addEventListener('click', () => input.queueScan());
  btnDock.addEventListener('click', () => input.queueDock());
  btnPause.addEventListener('click', () => input.queuePause());
  btnRestart.addEventListener('click', () => {
    if (screen !== SCREEN_TITLE) startGame();
  });

  // Leaving the tab pauses a running game rather than letting drones hit unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      btnPause.textContent = 'RESUME';
      announce('Paused.');
    }
  });

  announce('Derelict Drift. Press Enter or click Start to fly.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
