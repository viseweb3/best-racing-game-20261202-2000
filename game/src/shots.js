// The screenshot scenes behind ?shot=start|play|overtake|end. Each one plays the real
// rules forward from a fresh world for a fixed stretch, the player car driven by the
// same rival brain as the AI, so the frame is what a short game really looks like and
// the same seed always gives the same frame.
import { STEP } from './config.js';
import { gridSlot } from './track.js';
import { EVENT_FINISH, EVENT_GO, PHASE_FINISHED } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

const SAMPLE = STEP;
/** Seconds of countdown shown in the start scene (two red lights lit). */
const START_SECONDS = 1.7;
/** Longest the play scene runs before it settles for whatever lap it reached. */
const PLAY_LIMIT_SECONDS = 45;
/** Longest the overtake scene hunts for a side-by-side moment. */
const OVERTAKE_LIMIT_SECONDS = 75;
/** Longest the end scene runs before it settles for an unfinished race. */
const END_LIMIT_SECONDS = 420;

function runFor(world, seconds, until) {
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    world.step(SAMPLE, { throttle: 0, steer: 0 }, true);
    if (until && until(world.state)) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Unknown names stage the start scene.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    runFor(world, PLAY_LIMIT_SECONDS, (state) => state.cars[0].lap >= 2 && state.timeMs > 20000);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'overtake') {
    // The player starts at the back of the grid, so the hunt meets the pack while
    // fighting through it instead of pulling away from pole.
    const player = world.state.cars[0];
    const last = world.state.cars[world.state.cars.length - 1];
    const backPose = gridSlot(4, 2);
    const frontPose = gridSlot(0, 2);
    player.x = backPose.x;
    player.y = backPose.y;
    player.angle = backPose.angle;
    last.x = frontPose.x;
    last.y = frontPose.y;
    last.angle = frontPose.angle;
    // Hunt for the player running wheel-to-wheel with a rival ahead of them.
    let found = false;
    runFor(world, OVERTAKE_LIMIT_SECONDS, (state) => {
      if (state.phase === PHASE_FINISHED) return true;
      // Let the pack spread first: a pass in the opening metres is just the start.
      if (state.timeMs < 8000) return false;
      const me = state.cars[0];
      found = state.cars.some((car) => {
        if (car.isPlayer) return false;
        const dx = car.x - me.x;
        const dy = car.y - me.y;
        const d = Math.hypot(dx, dy);
        const ahead = dx * Math.cos(me.angle) + dy * Math.sin(me.angle);
        return d < 95 && ahead > 10 && me.speed > car.speed;
      });
      return found;
    });
    if (!found && world.state.phase === PHASE_FINISHED) {
      // The hunt ran out the race: re-stage mid-pack in lap 1 instead.
      world.reset();
      runFor(world, 22);
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    runFor(world, END_LIMIT_SECONDS, (state) => state.phase === PHASE_FINISHED);
    return { screen: world.state.phase === PHASE_FINISHED ? SCREEN_OVER : SCREEN_PLAY };
  }
  runFor(world, START_SECONDS);
  return { screen: SCREEN_PLAY };
}
