// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and race over.
//
// ?seed=N fixes the race. ?shot=start|play|overtake|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FINISH, EVENT_GO, EVENT_LAP, PHASE_FINISHED } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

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
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  const best = readBest();
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastLights = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    audio.ensure();
    world.reset();
    accumulator = 0;
    lastLights = 0;
    screen = SCREEN_PLAY;
    announce('Racing. Three laps. First to the chequered flag wins.');
  }

  function endRace() {
    screen = SCREEN_OVER;
    const player = world.state.cars[0];
    if (player.bestLapMs > 0 && (best === 0 || player.bestLapMs < best)) {
      best = player.bestLapMs;
      saveBest(best);
    }
    audio.fanfare();
    announce(`Race over. You finished P${player.position}. Best lap ${renderer.fmtTime(player.bestLapMs)}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) audio.setMuted(!audio.isMuted());
    if (actions & ACTION_CONFIRM) {
      audio.ensure();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startRace();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    } else if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Racing.');
      }
    }
  }

  function step() {
    const events = world.step(STEP, input.drive(), screen === SCREEN_TITLE);
    if (world.state.lights !== lastLights) {
      lastLights = world.state.lights;
      if (world.state.lights > 0) audio.beep();
    }
    if (events & EVENT_GO) audio.go();
    if (events & EVENT_LAP) {
      audio.lap();
      const player = world.state.cars[0];
      announce(`Lap ${player.lap}. Last lap ${renderer.fmtTime(player.lastLapMs)}.`);
    }
    if (events & EVENT_FINISH) endRace();
    const player = world.state.cars[0];
    audio.setSpeed(Math.min(1, Math.abs(player.speed) / 660), screen === SCREEN_PLAY);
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
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running race rather than letting rivals pull away unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Neon Coast GP. Press Space or click to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
