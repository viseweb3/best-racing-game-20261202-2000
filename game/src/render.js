// Everything the eye sees: a camera that follows the player's car over a sunset
// coastal circuit, the asphalt with its curbs and checkered line, five cars with skid
// marks, and the HUD — lap, position, speed, time and a minimap of the whole loop.
import { BOUNDS, centrelinePoints, finishLine } from './track.js';
import { CAR, FONT, LAPS, PALETTE, TRACK_HALF_WIDTH, VIEW } from './config.js';
import { PHASE_COUNTDOWN, PHASE_FINISHED } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const KMH = 0.35;

function fmtTime(ms) {
  if (!ms) return '--:--.---';
  const total = Math.floor(ms);
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const frac = total % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(frac).padStart(3, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const pts = centrelinePoints();
  const finish = finishLine();

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(VIEW.width * dpr);
    canvas.height = Math.floor(VIEW.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  function camera(state) {
    const player = state.cars[0];
    const halfW = VIEW.width / 2;
    const halfH = VIEW.height / 2;
    const spanX = BOUNDS.maxX - BOUNDS.minX;
    const spanY = BOUNDS.maxY - BOUNDS.minY;
    const cx = spanX <= VIEW.width ? (BOUNDS.minX + BOUNDS.maxX) / 2 : Math.max(BOUNDS.minX + halfW, Math.min(BOUNDS.maxX - halfW, player.x));
    const cy = spanY <= VIEW.height ? (BOUNDS.minY + BOUNDS.maxY) / 2 : Math.max(BOUNDS.minY + halfH, Math.min(BOUNDS.maxY - halfH, player.y));
    return { x: cx - halfW, y: cy - halfH };
  }

  function tracePath() {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }

  function drawGround() {
    // Screen space: the grass under everything, with mown stripes for depth.
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.grassDark;
    for (let y = 0; y < VIEW.height; y += 240) {
      ctx.fillRect(0, y, VIEW.width, 120);
    }
  }

  /** The sea and sand along the southern edge, drawn in world space. */
  function drawCoast() {
    const x0 = BOUNDS.minX - 120;
    const w = BOUNDS.maxX - BOUNDS.minX + 240;
    ctx.fillStyle = PALETTE.sand;
    ctx.fillRect(x0, 1360, w, 64);
    ctx.fillStyle = PALETTE.sea;
    ctx.fillRect(x0, 1424, w, BOUNDS.maxY - 1424 + 120);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    for (let y = 1460; y < BOUNDS.maxY + 120; y += 46) {
      ctx.beginPath();
      for (let x = x0; x < x0 + w; x += 90) {
        ctx.moveTo(x, y + Math.sin((x + y) / 90) * 4);
        ctx.quadraticCurveTo(x + 45, y - 6 + Math.sin((x + y) / 90) * 4, x + 90, y + Math.sin((x + y) / 90) * 4);
      }
      ctx.stroke();
    }
  }

  function drawCurbs() {
    // Red/white blocks where the loop bends hardest: sample the turn between
    // neighbours and paint the outer edge where it bites.
    for (let i = 0; i < pts.length; i += 6) {
      const a = pts[(i - 2 + pts.length) % pts.length];
      const b = pts[i];
      const c = pts[(i + 2) % pts.length];
      const a1 = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const a2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
      let turn = a2 - a1;
      if (turn > Math.PI) turn -= Math.PI * 2;
      if (turn < -Math.PI) turn += Math.PI * 2;
      if (Math.abs(turn) < 0.05) continue;
      const nx = Math.cos(a2 + Math.PI / 2);
      const ny = Math.sin(a2 + Math.PI / 2);
      const side = turn > 0 ? 1 : -1;
      const cx = b[0] + nx * side * (TRACK_HALF_WIDTH + 4);
      const cy = b[1] + ny * side * (TRACK_HALF_WIDTH + 4);
      ctx.fillStyle = (Math.floor(i / 6) % 2 === 0) ? PALETTE.curbA : PALETTE.curbB;
      ctx.beginPath();
      ctx.arc(cx, cy, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawTrack() {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // Asphalt edge, then asphalt, then the dashed centre line.
    tracePath();
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 8;
    ctx.stroke();
    tracePath();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = TRACK_HALF_WIDTH * 2;
    ctx.stroke();
    tracePath();
    ctx.strokeStyle = PALETTE.centreLine;
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 30]);
    ctx.stroke();
    ctx.setLineDash([]);
    drawCurbs();
    // The checkered start/finish line.
    const dx = finish.x2 - finish.x1;
    const dy = finish.y2 - finish.y1;
    const len = Math.hypot(dx, dy);
    const ux = dx / len;
    const uy = dy / len;
    const px = -uy;
    const py = ux;
    const squares = 8;
    for (let i = 0; i < squares; i += 1) {
      for (let j = 0; j < 2; j += 1) {
        ctx.fillStyle = (i + j) % 2 === 0 ? '#111318' : '#f5f0dc';
        const sx = finish.x1 + ux * (i * len) / squares + px * j * 7;
        const sy = finish.y1 + uy * (i * len) / squares + py * j * 7;
        ctx.fillRect(sx, sy, len / squares + 1, 7);
      }
    }
  }

  function drawTrees(state, cam) {
    for (const tree of state.trees) {
      if (tree.x < cam.x - 60 || tree.x > cam.x + VIEW.width + 60 || tree.y < cam.y - 60 || tree.y > cam.y + VIEW.height + 60) continue;
      ctx.fillStyle = '#5a4632';
      ctx.fillRect(tree.x - 2, tree.y - 2, 4, 10 * tree.s);
      ctx.fillStyle = PALETTE.tree;
      ctx.beginPath();
      ctx.arc(tree.x, tree.y - 8 * tree.s, 13 * tree.s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.treeDark;
      ctx.beginPath();
      ctx.arc(tree.x - 4 * tree.s, tree.y - 11 * tree.s, 7 * tree.s, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawTyreStacks(state) {
    for (const stack of state.tyreStacks) {
      ctx.fillStyle = PALETTE.tyre;
      ctx.beginPath();
      ctx.arc(stack.x, stack.y, stack.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = PALETTE.tyreRing;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(stack.x, stack.y, stack.r - 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(stack.x, stack.y, stack.r - 16, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawGrandstand() {
    // North of the top straight: a roofed stand with a crowd of dots.
    ctx.fillStyle = PALETTE.standRoof;
    roundRect(ctx, 980, 150, 420, 26, 6);
    ctx.fill();
    ctx.fillStyle = PALETTE.stand;
    roundRect(ctx, 990, 176, 400, 44, 4);
    ctx.fill();
    for (let i = 0; i < 90; i += 1) {
      const x = 1000 + (i % 30) * 13;
      const y = 184 + Math.floor(i / 30) * 12;
      ctx.fillStyle = ['#f2c94c', '#e5534b', '#f2f4f8', '#37e0c8'][i % 4];
      ctx.fillRect(x, y, 5, 5);
    }
  }

  function drawSkids(state) {
    ctx.strokeStyle = 'rgba(20, 20, 24, 0.5)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (const skid of state.skids) {
      ctx.globalAlpha = Math.max(0, skid.life) * 0.55;
      ctx.beginPath();
      ctx.moveTo(skid.x - Math.cos(skid.angle) * 12, skid.y - Math.sin(skid.angle) * 12);
      ctx.lineTo(skid.x + Math.cos(skid.angle) * 12, skid.y + Math.sin(skid.angle) * 12);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawCar(car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    if (car.isPlayer) {
      ctx.strokeStyle = PALETTE.accent;
      ctx.lineWidth = 3;
      roundRect(ctx, -CAR.length / 2 - 4, -CAR.width / 2 - 4, CAR.length + 8, CAR.width + 8, 10);
      ctx.stroke();
    }
    ctx.fillStyle = '#14161c';
    roundRect(ctx, -CAR.length / 2 - 2, -CAR.width / 2 - 2, CAR.length + 4, CAR.width + 4, 8);
    ctx.fill();
    ctx.fillStyle = car.color;
    roundRect(ctx, -CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 8);
    ctx.fill();
    // Nose stripe and cockpit.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(CAR.length / 2 - 12, -3, 8, 6);
    ctx.fillStyle = '#1b2436';
    roundRect(ctx, -6, -CAR.width / 2 + 5, 16, CAR.width - 10, 5);
    ctx.fill();
    // Rear wing and headlights.
    ctx.fillStyle = '#14161c';
    ctx.fillRect(-CAR.length / 2 - 2, -CAR.width / 2 - 1, 5, CAR.width + 2);
    ctx.fillStyle = '#fff6c9';
    ctx.fillRect(CAR.length / 2 - 1, -CAR.width / 2 + 3, 3, 4);
    ctx.fillRect(CAR.length / 2 - 1, CAR.width / 2 - 7, 3, 4);
    ctx.restore();
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    roundRect(ctx, x, y, w, h, 10);
    ctx.stroke();
  }

  function drawMinimap(state) {
    const mw = 230;
    const mh = 132;
    const x0 = VIEW.width - mw - 16;
    const y0 = VIEW.height - mh - 16;
    panel(x0, y0, mw, mh);
    const sx = (mw - 20) / (BOUNDS.maxX - BOUNDS.minX);
    const sy = (mh - 20) / (BOUNDS.maxY - BOUNDS.minY);
    const s = Math.min(sx, sy);
    const ox = x0 + 10 + ((mw - 20) - (BOUNDS.maxX - BOUNDS.minX) * s) / 2;
    const oy = y0 + 10 + ((mh - 20) - (BOUNDS.maxY - BOUNDS.minY) * s) / 2;
    ctx.strokeStyle = '#8b93a3';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach(([px, py], i) => {
      const X = ox + (px - BOUNDS.minX) * s;
      const Y = oy + (py - BOUNDS.minY) * s;
      if (i === 0) ctx.moveTo(X, Y);
      else ctx.lineTo(X, Y);
    });
    ctx.closePath();
    ctx.stroke();
    for (const car of state.cars) {
      ctx.fillStyle = car.isPlayer ? PALETTE.accent : car.color;
      ctx.beginPath();
      ctx.arc(ox + (car.x - BOUNDS.minX) * s, oy + (car.y - BOUNDS.minY) * s, car.isPlayer ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  function drawHud(state, screen) {
    const player = state.cars[0];
    ctx.font = `600 15px ${FONT}`;
    // Top-left: lap, time, best lap.
    panel(16, 14, 250, 86);
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'left';
    ctx.fillText('LAP', 30, 36);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 26px ${FONT}`;
    ctx.fillText(`${Math.min(player.lap, LAPS)} / ${LAPS}`, 30, 64);
    ctx.font = `600 15px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('TIME', 130, 36);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(fmtTime(state.timeMs), 130, 64);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText(`BEST ${fmtTime(player.bestLapMs)}`, 30, 88);
    // Top-right: position, big.
    panel(VIEW.width - 176, 14, 160, 86);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('POSITION', VIEW.width - 96, 36);
    ctx.fillStyle = player.position === 1 ? PALETTE.gold : PALETTE.text;
    ctx.font = `800 34px ${FONT}`;
    ctx.fillText(`P${player.position}`, VIEW.width - 96, 72);
    // Position tower under it.
    const order = [...state.cars].sort((a, b) => a.position - b.position);
    panel(VIEW.width - 176, 110, 160, 24 + order.length * 20);
    ctx.font = `600 13px ${FONT}`;
    order.forEach((car, i) => {
      const y = 132 + i * 20;
      ctx.fillStyle = car.isPlayer ? PALETTE.accent : PALETTE.muted;
      ctx.textAlign = 'left';
      ctx.fillText(`P${i + 1}`, VIEW.width - 164, y);
      ctx.fillStyle = car.color;
      ctx.fillRect(VIEW.width - 128, y - 9, 10, 10);
      ctx.fillStyle = car.isPlayer ? PALETTE.text : PALETTE.muted;
      ctx.fillText(car.name, VIEW.width - 112, y);
    });
    // Bottom-left: speed.
    panel(16, VIEW.height - 96, 210, 80);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('SPEED', 30, VIEW.height - 70);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 40px ${FONT}`;
    ctx.fillText(String(Math.round(Math.abs(player.speed) * KMH)), 30, VIEW.height - 30);
    ctx.font = `600 14px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('km/h', 118, VIEW.height - 30);
    // Speed bar.
    const frac = Math.min(1, Math.abs(player.speed) / CAR.topSpeed);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    roundRect(ctx, 30, VIEW.height - 24, 182, 7, 3);
    ctx.fill();
    ctx.fillStyle = frac > 0.85 ? PALETTE.red : PALETTE.accent;
    roundRect(ctx, 30, VIEW.height - 24, 182 * frac, 7, 3);
    ctx.fill();
    drawMinimap(state);
    // Countdown lights.
    if (state.phase === PHASE_COUNTDOWN) {
      const cx = VIEW.width / 2;
      const cy = 120;
      panel(cx - 96, cy - 30, 192, 60);
      for (let i = 0; i < 3; i += 1) {
        ctx.fillStyle = i < state.lights ? '#ff3b30' : 'rgba(255,255,255,0.18)';
        ctx.beginPath();
        ctx.arc(cx - 56 + i * 56, cy, 20, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Centre flash messages.
    if (screen === SCREEN_PLAY && player.lastLapMs > 0 && state.timeMs - (player.lapStart + player.lastLapMs) < 1800 && player.lap > 1) {
      ctx.font = `800 30px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(12, 16, 28, 0.85)';
      ctx.strokeText(player.lap > LAPS ? 'FINISH!' : `LAP ${player.lap}`, VIEW.width / 2, 190);
      ctx.fillStyle = PALETTE.gold;
      ctx.fillText(player.lap > LAPS ? 'FINISH!' : `LAP ${player.lap}`, VIEW.width / 2, 190);
    }
  }

  function drawTitle(state, bestMs) {
    ctx.fillStyle = 'rgba(10, 14, 26, 0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `800 64px ${FONT}`;
    ctx.fillText('NEON COAST GP', VIEW.width / 2, 210);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 24px ${FONT}`;
    ctx.fillText('Sunset Circuit Racing  ·  3 laps  ·  5 cars', VIEW.width / 2, 252);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `500 18px ${FONT}`;
    ctx.fillText('Arrows or WASD to drive  ·  P to pause  ·  M to mute', VIEW.width / 2, 300);
    ctx.fillText('Stay on the asphalt. Pass every checkpoint. Take the chequered flag first.', VIEW.width / 2, 330);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText('Press Space or click to race', VIEW.width / 2, 400);
    if (bestMs > 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `600 16px ${FONT}`;
      ctx.fillText(`Best lap ${fmtTime(bestMs)}`, VIEW.width / 2, 440);
    }
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(10, 14, 26, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 44px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 18px ${FONT}`;
    ctx.fillText('Press P or Space to keep racing', VIEW.width / 2, VIEW.height / 2 + 36);
  }

  function drawResults(state) {
    const player = state.cars[0];
    ctx.fillStyle = 'rgba(10, 14, 26, 0.66)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = player.position === 1 ? PALETTE.gold : PALETTE.text;
    ctx.font = `800 52px ${FONT}`;
    ctx.fillText(player.position === 1 ? 'YOU WIN!' : `P${player.position} — RACE OVER`, VIEW.width / 2, 160);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 22px ${FONT}`;
    ctx.fillText(`Total ${fmtTime(player.finishMs)}   ·   Best lap ${fmtTime(player.bestLapMs)}`, VIEW.width / 2, 204);
    const order = [...state.cars].sort((a, b) => a.position - b.position);
    panel(VIEW.width / 2 - 260, 240, 520, 40 + order.length * 34);
    ctx.font = `600 18px ${FONT}`;
    order.forEach((car, i) => {
      const y = 272 + i * 34;
      ctx.fillStyle = car.color;
      ctx.fillRect(VIEW.width / 2 - 240, y - 13, 14, 14);
      ctx.fillStyle = car.isPlayer ? PALETTE.text : PALETTE.muted;
      ctx.textAlign = 'left';
      ctx.fillText(`P${i + 1}  ${car.name}`, VIEW.width / 2 - 216, y);
      ctx.textAlign = 'right';
      ctx.fillText(car.finished ? fmtTime(car.finishMs) : `Lap ${car.lap}`, VIEW.width / 2 + 240, y);
    });
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `700 20px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('Press Space or click to race again', VIEW.width / 2, 240 + 52 + order.length * 34);
  }

  function draw(state, screen, bestMs) {
    const cam = camera(state);
    ctx.save();
    drawGround();
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    drawCoast();
    drawTrack();
    drawGrandstand();
    drawTyreStacks(state);
    drawTrees(state, cam);
    drawSkids(state);
    for (const car of state.cars) drawCar(car);
    ctx.restore();
    ctx.restore();
    if (screen === SCREEN_TITLE) {
      drawHud(state, screen);
      drawTitle(state, bestMs);
    } else if (screen === SCREEN_PAUSED) {
      drawHud(state, screen);
      drawPaused();
    } else if (screen === SCREEN_OVER || state.phase === PHASE_FINISHED) {
      drawHud(state, screen);
      drawResults(state);
    } else {
      drawHud(state, screen);
    }
  }

  return { draw, fmtTime };
}
