// Neon Coast GP — every tuning number and colour in one place.
// The world is a coastal circuit about 2600x1600 units; the renderer shows a 1280x720
// camera window that follows the player's car, so no rule below depends on the screen size.

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The camera window the renderer paints. */
export const VIEW = { width: 1280, height: 720 };

/** Laps that decide the race. */
export const LAPS = 3;

/** Half-width of the asphalt, in world units. */
export const TRACK_HALF_WIDTH = 62;

/** How many rivals share the grid. */
export const RIVALS = 4;

/** Best-lap storage key (this browser only). */
export const BEST_KEY = 'neon-coast-gp.best-lap-ms';

/** The car: length and width in world units, and the arcade physics that drive it. */
export const CAR = {
  length: 46,
  width: 22,
  /** Acceleration, world units per second squared. */
  accel: 430,
  /** Braking, world units per second squared. */
  brake: 760,
  /** Reversing is capped well below forward speed. */
  reverseMax: 150,
  /** Top speed on asphalt, world units per second. */
  topSpeed: 660,
  /** Top speed on grass or sand. */
  offTrackTopSpeed: 250,
  /** Drag on asphalt per second (fraction of speed lost). */
  drag: 0.25,
  /** Extra drag off the asphalt. */
  offTrackDrag: 1.6,
  /** Steering: radians per second at full lock and low speed, easing off as speed rises. */
  steerRate: 2.9,
  /** Steering fades toward this fraction of full lock at top speed. */
  steerAtTop: 0.45,
  /** Radius used for car-to-car collisions. */
  radius: 24,
};

/** The rivals: name, colour and a small skill spread so the pack is never a parade. */
export const RIVAL_DEFS = [
  { name: 'Mara', color: '#e5534b', lateral: -26, skill: 0.99 },
  { name: 'Juno', color: '#f2c94c', lateral: 18, skill: 0.96 },
  { name: 'Kite', color: '#9b7ede', lateral: 30, skill: 0.93 },
  { name: 'Roux', color: '#e88bb1', lateral: -8, skill: 0.90 },
];

/** The player's car. */
export const PLAYER_DEF = { name: 'You', color: '#37e0c8', lateral: 0, skill: 1 };

/** Countdown: seconds per light, then GO. */
export const COUNTDOWN = { lightSeconds: 0.8, lights: 3 };

/** The sunset palette: sea, sand, grass, asphalt and the neon HUD. */
export const PALETTE = {
  sea: '#1d5f7a',
  seaDeep: '#174a61',
  sand: '#e8c98f',
  grass: '#4d8a4a',
  grassDark: '#437a40',
  asphalt: '#3a3f4a',
  asphaltEdge: '#2c303a',
  centreLine: '#f5f0dc',
  curbA: '#e5484d',
  curbB: '#f5f0dc',
  startLine: '#f5f0dc',
  tyre: '#22242a',
  tyreRing: '#3d4048',
  tree: '#2f6b2e',
  treeDark: '#265826',
  stand: '#8a6fd6',
  standRoof: '#6b4fc0',
  panel: 'rgba(12, 16, 28, 0.78)',
  panelEdge: 'rgba(255, 255, 255, 0.16)',
  text: '#f2f4f8',
  muted: '#aab2c2',
  accent: '#37e0c8',
  gold: '#f2c94c',
  red: '#e5534b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
