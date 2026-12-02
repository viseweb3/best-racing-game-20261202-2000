// The race: five cars, three laps, one coastal circuit. The world advances in fixed
// steps; each car carries its lap progress, so positions, laps and the finish are all
// read off the same numbers the renderer draws.
import { CAR, COUNTDOWN, LAPS, PLAYER_DEF, RIVAL_DEFS, STEP } from './config.js';
import { CHECKPOINTS, gridSlot, LAP_LENGTH, nearestOnTrack, onTrack, pointAt } from './track.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_GO = 4;

/** Phases the race moves through. */
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';

function makeCar(def, slot) {
  const pose = gridSlot(slot, 2);
  return {
    name: def.name,
    color: def.color,
    lateral: def.lateral,
    skill: def.skill,
    isPlayer: def === PLAYER_DEF,
    x: pose.x,
    y: pose.y,
    angle: pose.angle,
    speed: 0,
    /** Distance along the current lap, 0..LAP_LENGTH. */
    along: 0,
    /** Total distance raced, across laps. */
    progress: 0,
    lap: 1,
    /** Index of the next checkpoint this car must reach. */
    checkpoint: 0,
    /** Lap start time (race clock), for lap timing. */
    lapStart: 0,
    lastLapMs: 0,
    bestLapMs: 0,
    finished: false,
    finishMs: 0,
    position: slot + 1,
    offTrack: false,
    steer: 0,
  };
}

export function createWorld(random) {
  const state = {
    phase: PHASE_COUNTDOWN,
    countdown: COUNTDOWN.lights * COUNTDOWN.lightSeconds,
    lights: 0,
    timeMs: 0,
    cars: [],
    skids: [],
    /** Decorations, placed once per world so every screenshot agrees. */
    trees: [],
    tyreStacks: [],
  };

  // Tyre stacks guard the outside of the hairpin and the S-curves.
  const stackSpots = [
    [2320, 1060], [2400, 900], [2380, 760], [2140, 380], [620, 470], [380, 620],
  ];
  for (const [x, y] of stackSpots) state.tyreStacks.push({ x, y, r: 26 });

  // Palm trees dot the sand strip south of the straight and the grass inside the loop.
  for (let i = 0; i < 46; i += 1) {
    const t = random();
    const along = t * LAP_LENGTH;
    const p = pointAt(along);
    const side = random() < 0.5 ? -1 : 1;
    const out = 110 + random() * 170;
    const nx = Math.cos(p.angle + Math.PI / 2) * side;
    const ny = Math.sin(p.angle + Math.PI / 2) * side;
    const tx = p.x + nx * out;
    const ty = p.y + ny * out;
    if (ty > 1340) continue; // keep the palms off the sand and out of the sea
    state.trees.push({ x: tx, y: ty, s: 0.8 + random() * 0.5 });
  }

  function reset() {
    state.phase = PHASE_COUNTDOWN;
    state.countdown = COUNTDOWN.lights * COUNTDOWN.lightSeconds;
    state.lights = 0;
    state.timeMs = 0;
    state.skids = [];
    state.cars = [PLAYER_DEF, ...RIVAL_DEFS].map((def, i) => makeCar(def, i));
  }

  /** The race clock only runs once the lights go out. */
  function lapTimeOf(car) {
    return state.timeMs - car.lapStart;
  }

  function rankCars() {
    const order = [...state.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishMs - b.finishMs;
      if (a.finished) return -1;
      if (b.finished) return 1;
      if (a.lap !== b.lap) return b.lap - a.lap;
      return b.progress - a.progress;
    });
    order.forEach((car, i) => { car.position = i + 1; });
  }

  function advanceLap(car) {
    const lapMs = lapTimeOf(car);
    car.lastLapMs = lapMs;
    if (car.bestLapMs === 0 || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
    if (car.lap >= LAPS) {
      car.finished = true;
      car.finishMs = state.timeMs;
      return EVENT_FINISH;
    }
    car.lap += 1;
    car.checkpoint = 0;
    car.lapStart = state.timeMs;
    return EVENT_LAP;
  }

  /** Move one car one step: steering, throttle, drag and the track under its wheels. */
  function drive(car, steer, throttle, dt) {
    const speedAbs = Math.abs(car.speed);
    const steerAuthority = CAR.steerRate * (CAR.steerAtTop + (1 - CAR.steerAtTop) * (1 - speedAbs / CAR.topSpeed));
    car.angle += steer * steerAuthority * dt * (car.speed < 0 ? -1 : 1);
    car.steer = steer;
    if (throttle > 0) car.speed += CAR.accel * throttle * dt;
    else if (throttle < 0) {
      if (car.speed > 5) car.speed += CAR.brake * throttle * dt;
      else car.speed += CAR.accel * 0.6 * throttle * dt;
    }
    const top = car.offTrack ? CAR.offTrackTopSpeed : CAR.topSpeed;
    if (car.speed > top) car.speed = Math.max(top, car.speed - CAR.brake * dt);
    if (car.speed < -CAR.reverseMax) car.speed = -CAR.reverseMax;
    const drag = (car.offTrack ? CAR.offTrackDrag : CAR.drag) * dt;
    car.speed -= car.speed * drag;
    if (Math.abs(car.speed) < 2 && throttle === 0) car.speed = 0;
    car.x += Math.cos(car.angle) * car.speed * dt;
    car.y += Math.sin(car.angle) * car.speed * dt;
  }

  /** The rival brain: chase a point ahead on the racing line, ease off for corners. */
  function driveAI(car, dt) {
    const ahead = pointAt(car.progress + 170);
    const target = pointAt(car.progress + 320);
    const nx = Math.cos(target.angle + Math.PI / 2);
    const ny = Math.sin(target.angle + Math.PI / 2);
    const tx = target.x + nx * car.lateral;
    const ty = target.y + ny * car.lateral;
    const want = Math.atan2(ty - car.y, tx - car.x);
    let diff = want - car.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const steer = Math.max(-1, Math.min(1, diff * 2.2));
    // Corner ahead? Compare the tangent now with the tangent 320 units on.
    const now = pointAt(car.progress);
    let turn = Math.abs(target.angle - now.angle);
    if (turn > Math.PI) turn = Math.PI * 2 - turn;
    const cornerSpeed = CAR.topSpeed * car.skill * (1 - Math.min(0.55, turn * 0.9));
    const throttle = car.speed < cornerSpeed ? 1 : -0.4;
    drive(car, steer, throttle, dt);
    // A rival that falls far behind gets a gentle push, so the pack never strings out.
    const player = state.cars[0];
    if (!car.isPlayer && player.progress - car.progress > 900) car.speed += 60 * dt;
  }

  function collide(dt) {
    const cars = state.cars;
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = CAR.radius * 2 - 4;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const ux = dx / d;
          const uy = dy / d;
          a.x -= ux * push;
          a.y -= uy * push;
          b.x += ux * push;
          b.y += uy * push;
          a.speed *= 0.94;
          b.speed *= 0.94;
        }
      }
    }
    // Tyre stacks are solid.
    for (const car of cars) {
      for (const stack of state.tyreStacks) {
        const dx = car.x - stack.x;
        const dy = car.y - stack.y;
        const d = Math.hypot(dx, dy);
        const min = stack.r + CAR.radius - 6;
        if (d > 0.01 && d < min) {
          car.x = stack.x + (dx / d) * min;
          car.y = stack.y + (dy / d) * min;
          car.speed *= 0.7;
        }
      }
    }
  }

  function dropSkid(car, dt) {
    if (Math.abs(car.steer) < 0.75 || Math.abs(car.speed) < 320 || car.offTrack) return;
    const bx = car.x - Math.cos(car.angle) * 16;
    const by = car.y - Math.sin(car.angle) * 16;
    const px = Math.cos(car.angle + Math.PI / 2);
    const py = Math.sin(car.angle + Math.PI / 2);
    state.skids.push({ x: bx - px * 9, y: by - py * 9, angle: car.angle, life: 1 });
    state.skids.push({ x: bx + px * 9, y: by + py * 9, angle: car.angle, life: 1 });
    if (state.skids.length > 420) state.skids.splice(0, state.skids.length - 420);
  }

  /**
   * Advance the race one fixed step. `input` is the player's { throttle, steer };
   * `attract` keeps the world idling behind the title screen. Returns event flags.
   */
  function step(dt, input, attract) {
    let events = 0;
    if (state.phase === PHASE_COUNTDOWN) {
      state.countdown -= dt;
      const lit = COUNTDOWN.lights - Math.ceil(state.countdown / COUNTDOWN.lightSeconds);
      state.lights = Math.max(0, Math.min(COUNTDOWN.lights, lit));
      if (state.countdown <= 0) {
        state.phase = PHASE_RACING;
        state.timeMs = 0;
        for (const car of state.cars) car.lapStart = 0;
        events |= EVENT_GO;
      }
      // Cars sit on the grid, engines idling; rivals weave a little for life.
      return events;
    }
    if (state.phase === PHASE_FINISHED) return events;
    state.timeMs += dt * 1000;

    const player = state.cars[0];
    if (attract) {
      // Title-screen demo: the player car is driven by the same brain as the rivals.
      driveAI(player, dt);
    } else {
      drive(player, input.steer, input.throttle, dt);
    }
    for (let i = 1; i < state.cars.length; i += 1) driveAI(state.cars[i], dt);
    collide(dt);

    for (const car of state.cars) {
      car.offTrack = !onTrack(car.x, car.y);
      const near = nearestOnTrack(car.x, car.y);
      let delta = near.along - car.along;
      if (delta < -LAP_LENGTH / 2) delta += LAP_LENGTH;
      if (delta > LAP_LENGTH / 2) delta -= LAP_LENGTH;
      if (delta > 240) delta = 240;
      if (delta < -120) delta = -120;
      car.along = near.along;
      car.progress = Math.max(car.progress, car.progress + Math.max(0, delta));
      dropSkid(car, dt);
      // Checkpoints, then the line: a lap only counts when the whole loop was driven.
      const base = (car.lap - 1) * LAP_LENGTH;
      if (car.checkpoint < CHECKPOINTS.length && car.progress >= base + CHECKPOINTS[car.checkpoint] * LAP_LENGTH) {
        car.checkpoint += 1;
      }
      if (car.checkpoint >= CHECKPOINTS.length && car.progress >= base + LAP_LENGTH) {
        events |= advanceLap(car);
      }
    }
    for (const skid of state.skids) skid.life -= dt / 4;
    state.skids = state.skids.filter((s) => s.life > 0);
    rankCars();
    if (player.finished) {
      state.phase = PHASE_FINISHED;
      events |= EVENT_FINISH;
    }
    return events;
  }

  reset();
  return { state, reset, step };
}
