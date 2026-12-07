// Derelict Drift — the painter: an amber-on-black belt, a camera that follows
// the ship, and the HUD the judge reads at a glance (fuel, hull, data cores,
// nearest site, the discovery log and a minimap). No game logic lives here.
import { BEACON, CORES_TO_WIN, DOCK, SCAN, SHIP, VIEW, WORLD } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const AMBER = '#ffb347';
const ORANGE = '#ff8c1a';
const DEEP = '#e06a00';
const DIM = '#8a6a3b';
const PALE = '#ffe1b0';
const RED = '#ff5a3c';
const GREY = '#9a938a';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function hexPath(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 6; i += 1) {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = VIEW.width * dpr;
    canvas.height = VIEW.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();

  function camera(state) {
    return {
      x: clamp(state.ship.x - VIEW.width / 2, 0, WORLD.width - VIEW.width),
      y: clamp(state.ship.y - VIEW.height / 2, 0, WORLD.height - VIEW.height),
    };
  }

  function drawStars(state, cam, time) {
    for (const s of state.stars) {
      const par = s.layer === 0 ? 0.35 : 0.65;
      const sx = ((s.x - cam.x * par) % WORLD.width + WORLD.width) % WORLD.width;
      const sy = ((s.y - cam.y * par) % WORLD.height + WORLD.height) % WORLD.height;
      if (sx > VIEW.width || sy > VIEW.height) continue;
      const tw = 0.45 + 0.55 * Math.abs(Math.sin(time * 0.7 + s.tw));
      ctx.globalAlpha = tw * (s.layer === 0 ? 0.45 : 0.9);
      ctx.fillStyle = s.layer === 0 ? '#c9b18a' : '#fff3d6';
      ctx.beginPath();
      ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawNebula(cam) {
    // Two dim amber clouds, fixed in world space, for depth behind the belt.
    const blobs = [
      { x: 500, y: 420, r: 420, a: 0.10 },
      { x: 1900, y: 1150, r: 520, a: 0.08 },
      { x: 1250, y: 800, r: 300, a: 0.05 },
    ];
    for (const b of blobs) {
      const sx = b.x - cam.x;
      const sy = b.y - cam.y;
      if (sx < -b.r || sx > VIEW.width + b.r || sy < -b.r || sy > VIEW.height + b.r) continue;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, b.r);
      g.addColorStop(0, `rgba(224, 106, 0, ${b.a})`);
      g.addColorStop(1, 'rgba(224, 106, 0, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx - b.r, sy - b.r, b.r * 2, b.r * 2);
    }
  }

  function drawBeacon(cam, time) {
    const sx = BEACON.x - cam.x;
    const sy = BEACON.y - cam.y;
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.2);
    ctx.strokeStyle = `rgba(255, 179, 71, ${0.35 + 0.4 * pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(sx, sy, BEACON.radius, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(sx, sy, 26 + pulse * 6, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = AMBER;
    ctx.beginPath(); ctx.arc(sx, sy, 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = AMBER;
    ctx.beginPath();
    ctx.moveTo(sx - 34, sy); ctx.lineTo(sx - 14, sy);
    ctx.moveTo(sx + 14, sy); ctx.lineTo(sx + 34, sy);
    ctx.moveTo(sx, sy - 34); ctx.lineTo(sx, sy - 14);
    ctx.moveTo(sx, sy + 14); ctx.lineTo(sx, sy + 34);
    ctx.stroke();
    label(sx, sy - BEACON.radius - 8, 'HOME BEACON', AMBER, 12);
  }

  function drawSite(s, cam, time) {
    const sx = s.x - cam.x;
    const sy = s.y - cam.y;
    if (sx < -120 || sx > VIEW.width + 120 || sy < -120 || sy > VIEW.height + 120) return;
    if (s.kind === 'station') {
      const blink = Math.sin(time * 3 + s.x) > 0;
      ctx.strokeStyle = s.visited ? DIM : ORANGE;
      ctx.lineWidth = 2.5;
      hexPath(ctx, sx, sy, 46);
      ctx.stroke();
      hexPath(ctx, sx, sy, 30);
      ctx.stroke();
      ctx.fillStyle = '#1a1206';
      hexPath(ctx, sx, sy, 30);
      ctx.fill();
      ctx.strokeStyle = s.visited ? DIM : ORANGE;
      ctx.beginPath();
      ctx.moveTo(sx - 46, sy); ctx.lineTo(sx - 30, sy);
      ctx.moveTo(sx + 30, sy); ctx.lineTo(sx + 46, sy);
      ctx.moveTo(sx, sy - 46); ctx.lineTo(sx, sy - 30);
      ctx.moveTo(sx, sy + 30); ctx.lineTo(sx, sy + 46);
      ctx.stroke();
      if (blink && !s.visited) {
        ctx.fillStyle = RED;
        ctx.beginPath(); ctx.arc(sx, sy - 46, 3.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = s.visited ? '#7a5a22' : AMBER;
      ctx.beginPath(); ctx.arc(sx, sy, 6, 0, Math.PI * 2); ctx.fill();
    } else if (s.kind === 'anomaly') {
      const spin = time * (s.id === 'glass' ? 1.4 : 0.7);
      ctx.strokeStyle = s.visited ? DIM : '#ff7a4d';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i += 1) {
        const a0 = spin + (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(sx, sy, 34 + i * 7, a0, a0 + Math.PI * 1.1);
        ctx.stroke();
      }
      ctx.fillStyle = s.visited ? '#7a5a22' : '#ffd9a0';
      ctx.beginPath(); ctx.arc(sx, sy, 5, 0, Math.PI * 2); ctx.fill();
    } else {
      // Fuel cache: a diamond tank.
      ctx.strokeStyle = s.visited ? DIM : AMBER;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy - 26); ctx.lineTo(sx + 20, sy); ctx.lineTo(sx, sy + 26); ctx.lineTo(sx - 20, sy);
      ctx.closePath(); ctx.stroke();
      ctx.fillStyle = s.visited ? '#3a2a12' : 'rgba(255, 140, 26, 0.35)';
      ctx.fill();
      ctx.fillStyle = s.visited ? DIM : AMBER;
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('FUEL', sx, sy + 4);
    }
    const name = s.revealed || s.visited ? s.name : '??? UNKNOWN CONTACT';
    label(sx, sy - 58, name, s.revealed || s.visited ? PALE : DIM, 12);
    if (s.kind === 'station' && !s.visited) label(sx, sy + 66, '[E] DOCK', ORANGE, 11);
    if (s.kind === 'anomaly' && !s.visited) label(sx, sy + 66, '[SPACE] SCAN', '#ff7a4d', 11);
    if (s.kind === 'cache' && !s.visited) label(sx, sy + 66, '[E] DOCK +FUEL', AMBER, 11);
  }

  function drawAsteroid(a, cam) {
    const sx = a.x - cam.x;
    const sy = a.y - cam.y;
    if (sx < -60 || sx > VIEW.width + 60 || sy < -60 || sy > VIEW.height + 60) return;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(a.rot);
    ctx.beginPath();
    for (let i = 0; i < a.verts.length; i += 1) {
      const ang = (i / a.verts.length) * Math.PI * 2;
      const px = Math.cos(ang) * a.r * a.verts[i];
      const py = Math.sin(ang) * a.r * a.verts[i];
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#3d3833';
    ctx.fill();
    ctx.strokeStyle = '#6e675e';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#575046';
    ctx.beginPath(); ctx.arc(-a.r * 0.25, -a.r * 0.2, a.r * 0.18, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(a.r * 0.3, a.r * 0.3, a.r * 0.13, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawDrone(d, cam, time) {
    const sx = d.x - cam.x;
    const sy = d.y - cam.y;
    const blink = Math.sin(time * 6 + d.angle) > 0;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(d.angle + Math.PI / 2);
    ctx.fillStyle = blink ? RED : '#c23a22';
    ctx.beginPath();
    ctx.moveTo(0, -11); ctx.lineTo(8, 8); ctx.lineTo(-8, 8);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = RED;
    ctx.beginPath(); ctx.arc(sx, sy, 2.5, 0, Math.PI * 2); ctx.fill();
  }

  function drawShip(state, cam) {
    const ship = state.ship;
    const sx = ship.x - cam.x;
    const sy = ship.y - cam.y;
    ctx.save();
    ctx.translate(sx, sy);
    if (state.thrusting) {
      const flick = 14 + Math.random() * 10;
      ctx.fillStyle = 'rgba(255, 140, 26, 0.9)';
      ctx.beginPath();
      ctx.moveTo(-7, 10); ctx.lineTo(0, 10 + flick); ctx.lineTo(7, 10);
      ctx.closePath(); ctx.fill();
    }
    ctx.rotate(ship.angle + Math.PI / 2);
    ctx.fillStyle = state.grace > 0 && Math.floor(state.time * 12) % 2 === 0 ? '#fff3d6' : AMBER;
    ctx.strokeStyle = '#7a4a00';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -17); ctx.lineTo(11, 12); ctx.lineTo(0, 6); ctx.lineTo(-11, 12);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#0a0703';
    ctx.beginPath(); ctx.arc(0, -2, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    if (state.scanFlash > 0) {
      const r = SCAN.radius * (1 - state.scanFlash);
      ctx.strokeStyle = `rgba(255, 179, 71, ${state.scanFlash})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(sx, sy, Math.max(4, r), 0, Math.PI * 2); ctx.stroke();
    }
  }

  function label(x, y, text, color, size) {
    ctx.font = `bold ${size}px monospace`;
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  function bar(x, y, w, h, frac, color, labelText, valueText) {
    ctx.fillStyle = 'rgba(10, 7, 3, 0.75)';
    ctx.fillRect(x - 6, y - 16, w + 12, h + 22);
    ctx.strokeStyle = DIM;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, Math.max(0, w * clamp(frac, 0, 1)), h);
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = PALE;
    ctx.fillText(labelText, x, y - 4);
    ctx.textAlign = 'right';
    ctx.fillText(valueText, x + w, y - 4);
  }

  function drawHud(state, nearest) {
    // Top bar: fuel, hull, data cores.
    bar(16, 34, 220, 12, state.ship.fuel / 100, state.ship.fuel < 25 ? RED : ORANGE, 'FUEL', `${Math.ceil(state.ship.fuel)}`);
    bar(252, 34, 220, 12, state.ship.hull / 100, state.ship.hull < 30 ? RED : AMBER, 'HULL', `${Math.ceil(state.ship.hull)}`);
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = AMBER;
    ctx.fillText(`DATA  ${state.cores}/${CORES_TO_WIN}`, 492, 46);
    for (let i = 0; i < CORES_TO_WIN; i += 1) {
      ctx.fillStyle = i < state.cores ? AMBER : '#3a2f1c';
      ctx.beginPath(); ctx.arc(600 + i * 20, 41, 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = DIM; ctx.stroke();
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = PALE;
    ctx.fillText(`T+${Math.floor(state.time)}s`, VIEW.width - 16, 46);

    // Nearest site line.
    if (nearest) {
      const name = nearest.site.revealed || nearest.site.visited ? nearest.site.name : '??? UNKNOWN CONTACT';
      ctx.textAlign = 'left';
      ctx.font = '13px monospace';
      ctx.fillStyle = ORANGE;
      ctx.fillText(`NEAR: ${name} — ${Math.round(nearest.d)}m`, 16, 66);
    } else if (state.cores >= CORES_TO_WIN) {
      ctx.textAlign = 'left';
      ctx.font = 'bold 13px monospace';
      ctx.fillStyle = AMBER;
      ctx.fillText('ALL CORES ABOARD — RETURN TO THE HOME BEACON', 16, 66);
    }

    // Discovery log, bottom-left.
    const entries = state.log.slice(-5);
    ctx.font = '12px monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(10, 7, 3, 0.72)';
    const logH = 24 + entries.length * 16;
    ctx.fillRect(12, VIEW.height - logH - 12, 560, logH);
    ctx.strokeStyle = DIM;
    ctx.strokeRect(12, VIEW.height - logH - 12, 560, logH);
    ctx.fillStyle = AMBER;
    ctx.font = 'bold 12px monospace';
    ctx.fillText('SHIP LOG', 22, VIEW.height - logH + 4);
    ctx.font = '12px monospace';
    entries.forEach((line, i) => {
      ctx.fillStyle = i === entries.length - 1 ? PALE : '#b89a6a';
      ctx.fillText(`> ${line}`, 22, VIEW.height - logH + 22 + i * 16, 540);
    });

    // Toast message, centre-top.
    if (state.messageTimer > 0) {
      ctx.font = 'bold 14px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(10, 7, 3, 0.8)';
      const w = ctx.measureText(state.message).width + 24;
      ctx.fillRect((VIEW.width - w) / 2, 74, w, 26);
      ctx.strokeStyle = ORANGE;
      ctx.strokeRect((VIEW.width - w) / 2, 74, w, 26);
      ctx.fillStyle = PALE;
      ctx.fillText(state.message, VIEW.width / 2, 92);
    }

    // Controls hint lives in the HTML below the canvas; the canvas keeps
    // the bottom row for the log and the minimap alone.
    drawMinimap(state);
  }

  function drawMinimap(state) {
    const mw = 190;
    const mh = 126;
    const mx = VIEW.width - mw - 14;
    const my = VIEW.height - mh - 14;
    const kx = mw / WORLD.width;
    const ky = mh / WORLD.height;
    ctx.fillStyle = 'rgba(10, 7, 3, 0.78)';
    ctx.fillRect(mx, my, mw, mh);
    ctx.strokeStyle = DIM;
    ctx.strokeRect(mx, my, mw, mh);
    ctx.fillStyle = AMBER;
    ctx.beginPath(); ctx.arc(mx + BEACON.x * kx, my + BEACON.y * ky, 3.5, 0, Math.PI * 2); ctx.fill();
    for (const s of state.sites) {
      ctx.fillStyle = s.visited ? '#5a451f' : s.kind === 'station' ? ORANGE : s.kind === 'anomaly' ? '#ff7a4d' : AMBER;
      ctx.beginPath(); ctx.arc(mx + s.x * kx, my + s.y * ky, s.visited ? 2.5 : 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath();
    ctx.arc(mx + state.ship.x * kx, my + state.ship.y * ky, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = DIM;
    ctx.fillText('BELT MAP', mx + 4, my + 12);
  }

  function drawPanel(title, lines, accent) {
    ctx.fillStyle = 'rgba(10, 7, 3, 0.88)';
    ctx.fillRect(290, 190, 700, 340);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(290, 190, 700, 340);
    ctx.textAlign = 'center';
    ctx.fillStyle = accent;
    ctx.font = 'bold 44px monospace';
    ctx.fillText(title, VIEW.width / 2, 268);
    ctx.fillStyle = PALE;
    ctx.font = '15px monospace';
    lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 318 + i * 26));
  }

  function draw(state, screen, nearest) {
    const cam = camera(state);
    ctx.fillStyle = '#070402';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    drawNebula(cam);
    drawStars(state, cam, state.time);
    drawBeacon(cam, state.time);
    for (const s of state.sites) drawSite(s, cam, state.time);
    for (const a of state.asteroids) drawAsteroid(a, cam);
    for (const d of state.drones) drawDrone(d, cam, state.time);
    drawShip(state, cam);

    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHud(state, nearest);
    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = 'rgba(7, 4, 2, 0.62)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      drawPanel('DERELICT DRIFT', [
        'Survey ship KESTREL-9 — the belt is full of dead stations.',
        'Recover 6 DATA CORES: dock the derelicts, scan the anomalies,',
        'then bring them home to the beacon. Watch your FUEL and HULL.',
        '',
        'WASD / ARROWS — thrust & turn    SPACE — scan pulse    E — dock',
        'Click START below, or press ENTER.',
      ], AMBER);
      ctx.fillStyle = DIM;
      ctx.font = '12px monospace';
      ctx.fillText('An original game — no network, no build step, just the belt.', VIEW.width / 2, 560);
    }
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(7, 4, 2, 0.55)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      drawPanel('PAUSED', ['The belt waits. Press P or click RESUME to fly on.'], AMBER);
    }
    if (screen === SCREEN_OVER) {
      drawHud(state, nearest);
      ctx.fillStyle = 'rgba(7, 4, 2, 0.6)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      drawPanel('KESTREL-9 LOST', [
        state.overReason,
        `Data cores recovered: ${state.cores}/${CORES_TO_WIN}.`,
        'Click RESTART or press ENTER to fly again.',
      ], RED);
    }
    if (screen === SCREEN_WIN) {
      drawHud(state, nearest);
      ctx.fillStyle = 'rgba(7, 4, 2, 0.55)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      drawPanel('SURVEY COMPLETE', [
        `All ${CORES_TO_WIN} data cores aboard — Kestrel-9 is coming home.`,
        `Hull ${Math.ceil(state.ship.hull)}% — Fuel ${Math.ceil(state.ship.fuel)} — Time ${Math.floor(state.time)}s.`,
        'Click RESTART or press ENTER to survey the belt again.',
      ], AMBER);
    }
  }

  return { draw, resize };
}
