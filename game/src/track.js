// The circuit: a closed loop of asphalt on a coastal strip, built from a Catmull-Rom
// spline through hand-placed control points. The spline is sampled once into a dense
// centreline; every query (nearest point, distance along the lap, tangent, off-track
// test) works on those samples, so the race logic never sees the control points.
import { TRACK_HALF_WIDTH } from './config.js';

/** Control points of the loop, clockwise, y down. The start/finish straight is the
 *  long southern straight beside the sea; the north side climbs through the S-curves. */
export const CONTROL_POINTS = [
  [300, 1250], [700, 1280], [1200, 1260], [1700, 1220], [2100, 1150],
  [2350, 950], [2300, 650], [2050, 450], [1700, 300], [1300, 260],
  [950, 300], [650, 350], [450, 550], [300, 800], [280, 1050],
];

/** Samples per spline segment: 15 points x 40 = 600 samples around the lap. */
const SAMPLES_PER_SEGMENT = 40;

/** Checkpoints around the lap, as fractions of the lap length. */
export const CHECKPOINTS = [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function sampleCentreline() {
  const pts = CONTROL_POINTS;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      samples.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  // Cumulative length along the loop, plus the total.
  const cum = [0];
  for (let i = 1; i <= samples.length; i += 1) {
    const a = samples[i - 1];
    const b = samples[i % samples.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return { samples, cum, length: cum[samples.length] };
}

const centreline = sampleCentreline();

/** The circuit's total length, in world units. */
export const LAP_LENGTH = centreline.length;

/** The loop's bounding box, for the renderer and the minimap. */
export const BOUNDS = (() => {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of centreline.samples) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  const pad = TRACK_HALF_WIDTH + 160;
  return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
})();

/**
 * The nearest centreline sample to (x, y): its index, its distance along the lap,
 * and the sideways distance from the centreline (negative = left of travel).
 * A brute-force scan over the samples is fast enough at this size and never misses.
 */
export function nearestOnTrack(x, y) {
  const { samples, cum } = centreline;
  let best = 0;
  let bestD2 = Infinity;
  for (let i = 0; i < samples.length; i += 1) {
    const dx = samples[i][0] - x;
    const dy = samples[i][1] - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  const a = samples[best];
  const b = samples[(best + 1) % samples.length];
  const tx = b[0] - a[0];
  const ty = b[1] - a[1];
  const len = Math.hypot(tx, ty) || 1;
  // Sideways offset: cross product of the tangent with the vector to the point.
  const side = ((x - a[0]) * ty - (y - a[1]) * tx) / len;
  return { index: best, along: cum[best], side, dist: Math.sqrt(bestD2) };
}

/** The centreline point `along` units into the lap, with its tangent angle. */
export function pointAt(along) {
  const { samples, cum } = centreline;
  const total = centreline.length;
  let a = ((along % total) + total) % total;
  let lo = 0;
  let hi = samples.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= a) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.max(0, lo - 1);
  const j = (i + 1) % samples.length;
  const segLen = cum[i + 1] - cum[i] || 1;
  const t = (a - cum[i]) / segLen;
  const x = samples[i][0] + (samples[j][0] - samples[i][0]) * t;
  const y = samples[i][1] + (samples[j][1] - samples[i][1]) * t;
  const angle = Math.atan2(samples[j][1] - samples[i][1], samples[j][0] - samples[i][0]);
  return { x, y, angle };
}

/** True when (x, y) is on the asphalt (inside the half-width, with a small margin). */
export function onTrack(x, y) {
  return nearestOnTrack(x, y).dist <= TRACK_HALF_WIDTH + 4;
}

/** The start/finish pose: on the line, pointing down the straight, cars staggered. */
export function gridSlot(slot, slotsPerRow) {
  const line = pointAt(0);
  const row = Math.floor(slot / slotsPerRow);
  const col = slot % slotsPerRow;
  const back = 55 + row * 62;
  const side = (col === 0 ? -30 : 30) + (row % 2 === 0 ? 0 : 0);
  const nx = Math.cos(line.angle + Math.PI / 2);
  const ny = Math.sin(line.angle + Math.PI / 2);
  return {
    x: line.x - Math.cos(line.angle) * back + nx * side,
    y: line.y - Math.sin(line.angle) * back + ny * side,
    angle: line.angle,
  };
}

/** The checkered start/finish line, as a segment across the track at lap distance 0. */
export function finishLine() {
  const p = pointAt(0);
  const nx = Math.cos(p.angle + Math.PI / 2);
  const ny = Math.sin(p.angle + Math.PI / 2);
  return {
    x1: p.x - nx * TRACK_HALF_WIDTH,
    y1: p.y - ny * TRACK_HALF_WIDTH,
    x2: p.x + nx * TRACK_HALF_WIDTH,
    y2: p.y + ny * TRACK_HALF_WIDTH,
  };
}

/** The dense centreline, for the renderer and the minimap. */
export function centrelinePoints() {
  return centreline.samples;
}
