// The screenshot scenes behind ?shot=start|play|dock|win. Each one plays the
// real rules forward from a fresh world, steered by a simple autopilot (turn
// toward the nearest un-surveyed core site, thrust when lined up, scan an
// anomaly in range, dock a station up close, then fly home), so every frame
// is what a real flight looks like and the same seed always gives the same
// frame.
import { BEACON, CORES_TO_WIN, DOCK, SCAN, STEP } from './config.js';
import { EVENT_CORE, EVENT_DOCK, EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 24;
const LIMIT_SECONDS = 420;
const SAMPLE = 1 / 30;

function angleTo(from, to) {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Next thing worth flying to: a fuel cache when the tank runs low, else an
 *  un-surveyed core site, else the beacon. */
function nextTarget(state) {
  if (state.ship.fuel < 50) {
    let best = null;
    let bestD = Infinity;
    for (const s of state.sites) {
      if (s.kind === 'cache' && !s.visited) {
        const d = Math.hypot(s.x - state.ship.x, s.y - state.ship.y);
        if (d < bestD) { bestD = d; best = s; }
      }
    }
    if (best) return { x: best.x, y: best.y, site: best };
  }
  let best = null;
  let bestD = Infinity;
  for (const s of state.sites) {
    if ((s.kind === 'station' || s.kind === 'anomaly') && !s.visited) {
      const d = Math.hypot(s.x - state.ship.x, s.y - state.ship.y);
      if (d < bestD) { bestD = d; best = s; }
    }
  }
  if (best) return { x: best.x, y: best.y, site: best };
  return { x: BEACON.x, y: BEACON.y, site: null };
}

function nearestAsteroidAhead(state) {
  const ship = state.ship;
  for (const a of state.asteroids) {
    const dx = a.x - ship.x;
    const dy = a.y - ship.y;
    const d = Math.hypot(dx, dy);
    if (d < a.r + 120) {
      const ahead = Math.cos(ship.angle) * dx + Math.sin(ship.angle) * dy;
      if (ahead > 0) return a;
    }
  }
  return null;
}

/** One steering decision: turn, thrust, brake, scan, dock. */
function autopilot(world) {
  const state = world.state;
  const ship = state.ship;
  const target = nextTarget(state);
  const d = Math.hypot(target.x - ship.x, target.y - ship.y);
  const want = angleTo(ship, target);
  const diff = angleDiff(want, ship.angle);
  const speed = Math.hypot(ship.vx, ship.vy);
  const intent = { turn: 0, thrust: false, brake: false, scan: false, dock: false };

  const rock = nearestAsteroidAhead(state);
  if (rock && speed > 40) {
    // Swerve: turn away from the rock and cut thrust until clear.
    const away = angleTo(rock, ship);
    const ad = angleDiff(away, ship.angle);
    intent.turn = ad > 0 ? 1 : -1;
    intent.brake = Math.abs(ad) < 0.6;
    return intent;
  }

  intent.turn = diff > 0.12 ? 1 : diff < -0.12 ? -1 : 0;
  if (Math.abs(diff) < 0.5 && d > 46) intent.thrust = true;
  if (d < 60 && speed > 90) intent.brake = true;

  if (target.site) {
    if (target.site.kind === 'anomaly' && d <= SCAN.radius - 20) intent.scan = true;
    if ((target.site.kind === 'station' || target.site.kind === 'cache') && d <= DOCK.radius - 6) intent.dock = true;
    if (target.site.kind !== 'anomaly' && d <= DOCK.radius + 30 && speed > 60) intent.brake = true;
  }
  return intent;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: the title over an idling belt. play: ~24 s of real flight. dock:
 * the moment the first core is downloaded. win: a completed survey.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'dock' && name !== 'win') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) {
      world.step(STEP, { turn: 0, thrust: false, brake: false, scan: false, dock: false }, true);
    }
    return { screen: SCREEN_TITLE };
  }
  let events = 0;
  if (name === 'play') {
    for (let i = 0; i < PLAY_SECONDS / STEP; i += 1) {
      events = world.step(STEP, autopilot(world), false);
      if (events & (EVENT_OVER | EVENT_WIN)) break;
    }
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY };
  }
  const limit = LIMIT_SECONDS / STEP;
  for (let i = 0; i < limit; i += 1) {
    events = world.step(STEP, autopilot(world), false);
    if (name === 'dock' && (events & EVENT_DOCK)) {
      // Let the dock message and log land on screen before the shot.
      for (let j = 0; j < 45; j += 1) world.step(STEP, { turn: 0, thrust: false, brake: false, scan: false, dock: false }, false);
      return { screen: SCREEN_PLAY };
    }
    if (name === 'win' && (events & EVENT_WIN)) return { screen: SCREEN_WIN };
    if (events & EVENT_OVER) break;
  }
  if (name === 'win' && world.state.cores >= CORES_TO_WIN) {
    // Autopilot ran out of road with the cores aboard: park on the beacon.
    for (let i = 0; i < 2400; i += 1) {
      events = world.step(STEP, autopilot(world), false);
      if (events & EVENT_WIN) return { screen: SCREEN_WIN };
      if (events & EVENT_OVER) break;
    }
  }
  return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY };
}
