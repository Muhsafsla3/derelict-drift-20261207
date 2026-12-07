// Derelict Drift — the world: one ship, eight sites, drifting asteroids and
// patrolling drones. Pure simulation, no drawing and no input here: step()
// takes thrust / turn / scan / dock intents and returns an event bitmask, so
// the live loop and the screenshot autopilot drive the same rules.
import {
  ASTEROID_COUNT, BEACON, CACHE_FUEL, CORES_TO_WIN, DAMAGE, DOCK,
  DRONE_COUNT, SCAN, SHIP, SITES, WORLD,
} from './config.js';

export const EVENT_NONE = 0;
export const EVENT_HIT = 1 << 0;
export const EVENT_SCAN = 1 << 1;
export const EVENT_DOCK = 1 << 2;
export const EVENT_CORE = 1 << 3;
export const EVENT_FUEL = 1 << 4;
export const EVENT_WIN = 1 << 5;
export const EVENT_OVER = 1 << 6;

const TAU = Math.PI * 2;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** A fresh belt for `seed`: fixed sites, seeded asteroids, drones and stars. */
export function createWorld(random) {
  const state = {
    time: 0,
    cores: 0,
    won: false,
    over: false,
    overReason: '',
    scanTimer: 0,
    scanFlash: 0, // 0..1, the visible scan ring fading out
    scanX: 0,
    scanY: 0,
    dockTimer: 0,
    grace: 0, // seconds of post-hit invulnerability
    thrusting: false,
    message: '',
    messageTimer: 0,
    log: ['KESTREL-9 launched from the home beacon. Six data cores out there. Bring them home.'],
    ship: {
      x: BEACON.x - 60, y: BEACON.y + 60, angle: -Math.PI / 2,
      vx: 0, vy: 0, fuel: SHIP.startFuel, hull: SHIP.startHull,
    },
    sites: SITES.map((s) => ({ ...s, revealed: false, visited: false })),
    asteroids: [],
    drones: [],
    stars: [],
  };

  function scatterAsteroids() {
    state.asteroids = [];
    for (let i = 0; i < ASTEROID_COUNT; i += 1) {
      let x = random.range(80, WORLD.width - 80);
      let y = random.range(80, WORLD.height - 80);
      // Keep the launch lane and every site clear so the opening is fair.
      const nearSite = state.sites.some((s) => dist(x, y, s.x, s.y) < 190);
      const nearBeacon = dist(x, y, BEACON.x, BEACON.y) < 220;
      if (nearSite || nearBeacon) { x = random.range(80, WORLD.width - 80); y = random.range(80, WORLD.height - 80); }
      const verts = [];
      const n = 7 + Math.floor(random.next() * 3);
      for (let v = 0; v < n; v += 1) verts.push(random.range(0.72, 1.18));
      state.asteroids.push({
        x, y, r: random.range(15, 34), verts,
        rot: random.range(0, TAU), spin: random.range(-0.4, 0.4),
        vx: random.range(-14, 14), vy: random.range(-10, 10),
      });
    }
  }

  function scatterDrones() {
    // One drone circles each station, a moving hazard on the dock approach.
    state.drones = state.sites.filter((s) => s.kind === 'station').slice(0, DRONE_COUNT).map((s, i) => ({
      cx: s.x, cy: s.y, orbit: 130, angle: random.range(0, TAU),
      speed: 0.45 + i * 0.07, r: 11, x: s.x + 130, y: s.y,
    }));
  }

  function scatterStars() {
    state.stars = [];
    for (let i = 0; i < 260; i += 1) {
      state.stars.push({
        x: random.range(0, WORLD.width), y: random.range(0, WORLD.height),
        r: random.range(0.6, 2.1), tw: random.range(0, TAU), layer: i % 2,
      });
    }
  }

  scatterAsteroids();
  scatterDrones();
  scatterStars();

  function nearestSite(maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const s of state.sites) {
      const d = dist(state.ship.x, state.ship.y, s.x, s.y);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best === null ? null : { site: best, d: bestD };
  }

  function addLog(text) {
    state.log.push(text);
    if (state.log.length > 40) state.log.shift();
  }

  function say(text, seconds = 2.6) {
    state.message = text;
    state.messageTimer = seconds;
  }

  function collectCore(site) {
    site.visited = true;
    state.cores += 1;
    addLog(site.log);
    if (state.cores >= CORES_TO_WIN) {
      say('ALL 6 CORES SECURED — return to the home beacon!', 4);
    }
    return EVENT_CORE;
  }

  function doScan() {
    if (state.scanTimer > 0 || state.ship.fuel < SCAN.cost) return EVENT_NONE;
    state.scanTimer = SCAN.cooldown;
    state.ship.fuel -= SCAN.cost;
    state.scanFlash = 1;
    state.scanX = state.ship.x;
    state.scanY = state.ship.y;
    let events = EVENT_SCAN;
    let found = 0;
    for (const s of state.sites) {
      if (dist(state.ship.x, state.ship.y, s.x, s.y) <= SCAN.radius) {
        if (!s.revealed) {
          s.revealed = true;
          found += 1;
          if (s.kind === 'anomaly' && !s.visited) events |= collectCore(s);
        }
      }
    }
    say(found === 0 ? 'Scan pulse: nothing new in range.' : `Scan pulse: ${found} contact${found > 1 ? 's' : ''} revealed.`);
    return events;
  }

  function doDock() {
    if (state.dockTimer > 0) return EVENT_NONE;
    const near = nearestSite(DOCK.radius);
    if (!near) { say('Nothing to dock with here.'); state.dockTimer = 0.4; return EVENT_NONE; }
    const s = near.site;
    state.dockTimer = DOCK.cooldown;
    if (s.kind === 'anomaly') { say(`${s.name} cannot be docked — scan it from a distance.`); return EVENT_NONE; }
    if (s.visited) { say(`${s.name} already surveyed.`); return EVENT_NONE; }
    if (s.kind === 'cache') {
      s.visited = true;
      s.revealed = true;
      state.ship.fuel = Math.min(SHIP.startFuel, state.ship.fuel + CACHE_FUEL);
      addLog(s.log);
      say(`${s.name}: +${CACHE_FUEL} FUEL.`);
      return EVENT_DOCK | EVENT_FUEL;
    }
    s.revealed = true;
    say(`Docked: ${s.name}. Core downloaded.`);
    return EVENT_DOCK | collectCore(s);
  }

  function hurt(amount, reason) {
    if (state.grace > 0) return EVENT_NONE;
    state.ship.hull -= amount;
    state.grace = DAMAGE.grace;
    say(reason);
    if (state.ship.hull <= 0) {
      state.ship.hull = 0;
      state.over = true;
      state.overReason = 'HULL BREACH — Kestrel-9 broke apart in the belt.';
      return EVENT_HIT | EVENT_OVER;
    }
    return EVENT_HIT;
  }

  function step(dt, intent, attract) {
    if (state.won || state.over) return EVENT_NONE;
    state.time += dt;
    const ship = state.ship;
    state.scanTimer = Math.max(0, state.scanTimer - dt);
    state.dockTimer = Math.max(0, state.dockTimer - dt);
    state.grace = Math.max(0, state.grace - dt);
    state.scanFlash = Math.max(0, state.scanFlash - dt / SCAN.ringTime);
    state.messageTimer = Math.max(0, state.messageTimer - dt);

    // Title-screen drift: the belt idles behind the menu.
    if (attract) {
      for (const a of state.asteroids) {
        a.x += a.vx * dt; a.y += a.vy * dt; a.rot += a.spin * dt;
        if (a.x < -60) a.x = WORLD.width + 60; if (a.x > WORLD.width + 60) a.x = -60;
        if (a.y < -60) a.y = WORLD.height + 60; if (a.y > WORLD.height + 60) a.y = -60;
      }
      return EVENT_NONE;
    }

    let events = EVENT_NONE;
    ship.angle += intent.turn * SHIP.turnSpeed * dt;
    state.thrusting = intent.thrust && ship.fuel > 0;
    if (state.thrusting) {
      ship.vx += Math.cos(ship.angle) * SHIP.thrust * dt;
      ship.vy += Math.sin(ship.angle) * SHIP.thrust * dt;
      ship.fuel = Math.max(0, ship.fuel - SHIP.thrustBurn * dt);
    }
    if (intent.brake) {
      ship.vx -= ship.vx * Math.min(1, SHIP.brake * dt / 60);
      ship.vy -= ship.vy * Math.min(1, SHIP.brake * dt / 60);
    }
    const drag = Math.exp(-SHIP.drag * dt);
    ship.vx *= drag; ship.vy *= drag;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) { ship.vx *= SHIP.maxSpeed / speed; ship.vy *= SHIP.maxSpeed / speed; }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    if (ship.x < 20) { ship.x = 20; ship.vx = Math.abs(ship.vx) * 0.4; }
    if (ship.x > WORLD.width - 20) { ship.x = WORLD.width - 20; ship.vx = -Math.abs(ship.vx) * 0.4; }
    if (ship.y < 20) { ship.y = 20; ship.vy = Math.abs(ship.vy) * 0.4; }
    if (ship.y > WORLD.height - 20) { ship.y = WORLD.height - 20; ship.vy = -Math.abs(ship.vy) * 0.4; }

    if (intent.scan) events |= doScan();
    if (intent.dock) events |= doDock();

    for (const a of state.asteroids) {
      a.x += a.vx * dt; a.y += a.vy * dt; a.rot += a.spin * dt;
      if (a.x < -60) a.x = WORLD.width + 60; if (a.x > WORLD.width + 60) a.x = -60;
      if (a.y < -60) a.y = WORLD.height + 60; if (a.y > WORLD.height + 60) a.y = -60;
      if (dist(ship.x, ship.y, a.x, a.y) < a.r + SHIP.radius - 2) {
        events |= hurt(DAMAGE.asteroid, 'Asteroid impact! HULL damaged.');
        const push = 90 / Math.max(1, dist(ship.x, ship.y, a.x, a.y));
        ship.vx += (ship.x - a.x) * push * 0.4;
        ship.vy += (ship.y - a.y) * push * 0.4;
      }
    }
    for (const d of state.drones) {
      d.angle += d.speed * dt;
      d.x = d.cx + Math.cos(d.angle) * d.orbit;
      d.y = d.cy + Math.sin(d.angle) * d.orbit;
      if (dist(ship.x, ship.y, d.x, d.y) < d.r + SHIP.radius) {
        events |= hurt(DAMAGE.drone, 'Patrol drone rammed the hull!');
      }
    }

    if (state.cores >= CORES_TO_WIN && dist(ship.x, ship.y, BEACON.x, BEACON.y) <= BEACON.radius) {
      state.won = true;
      addLog('KESTREL-9 home at the beacon — all six cores aboard. Survey complete.');
      return events | EVENT_WIN;
    }
    if (ship.fuel <= 0 && speed < 12) {
      state.over = true;
      state.overReason = 'OUT OF FUEL — Kestrel-9 drifts dead in the dark.';
      return events | EVENT_OVER;
    }
    return events;
  }

  function reset() {
    const fresh = createWorld(random).state;
    for (const key of Object.keys(state)) state[key] = fresh[key];
  }

  return { state, step, reset, nearestSite };
}
