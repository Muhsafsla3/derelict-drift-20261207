// Derelict Drift — tuning and the fixed map: every number the world, the
// renderer and the screenshot autopilot share lives here, so a balance tweak
// is one edit, never a hunt across files.
export const STEP = 1 / 60;
export const WORLD = { width: 2400, height: 1600 };
export const VIEW = { width: 1280, height: 800 };

export const SHIP = {
  radius: 14,
  turnSpeed: 3.4, // radians per second
  thrust: 170, // px per second squared
  brake: 120,
  maxSpeed: 260,
  drag: 0.22, // velocity lost per second while coasting
  thrustBurn: 0.6, // fuel per second of thrust
  startFuel: 100,
  startHull: 100,
};

export const SCAN = { radius: 260, cost: 2, cooldown: 1.2, ringTime: 0.9 };
export const DOCK = { radius: 84, cooldown: 1.0 };
export const BEACON = { x: 1200, y: 800, radius: 90 };
export const CORES_TO_WIN = 6;
export const CACHE_FUEL = 40;

export const DAMAGE = { asteroid: 8, drone: 6, grace: 1.2 };

// The eight sites of the belt, fixed so every run (and every screenshot)
// surveys the same places. Kind: station (dock with E), anomaly (scan with
// Space), cache (dock for fuel).
export const SITES = [
  { id: 'orpheus', kind: 'station', name: 'Orpheus Relay', x: 420, y: 380,
    log: 'Orpheus Relay: the crew manifest ends mid-sentence — 41 souls, last entry reads "the signal answers back".' },
  { id: 'vostok', kind: 'station', name: 'Vostok-3', x: 1980, y: 420,
    log: 'Vostok-3: reactor cold for 31 years. A child\u2019s drawing of Earth is taped inside the airlock.' },
  { id: 'chapel', kind: 'station', name: 'Hollow Chapel', x: 1250, y: 1280,
    log: 'Hollow Chapel: pews bolted to the deck, a hymn book open to a page nobody wrote.' },
  { id: 'wraith', kind: 'anomaly', name: 'Signal Wraith', x: 700, y: 1150,
    log: 'Signal Wraith: the anomaly repeats your own scan back at you, one second late.' },
  { id: 'choir', kind: 'anomaly', name: 'Frozen Choir', x: 1850, y: 1050,
    log: 'Frozen Choir: ice crystals hum in harmony — a song with no singer, in no key known.' },
  { id: 'glass', kind: 'anomaly', name: 'Glass Storm', x: 1250, y: 620,
    log: 'Glass Storm: shards of frozen light orbit a dead star\u2019s echo. One shard holds a star chart.' },
  { id: 'ember', kind: 'cache', name: 'Ember Depot', x: 300, y: 1400,
    log: 'Ember Depot: sealed tanks, still warm after all these years. Fuel secured.' },
  { id: 'cinder', kind: 'cache', name: 'Cinder Cache', x: 2100, y: 1400,
    log: 'Cinder Cache: a smuggler\u2019s stash, unguarded and full. Fuel secured.' },
];

export const ASTEROID_COUNT = 26;
export const DRONE_COUNT = 3;
export const STAR_COUNT = 260;

export const BEST_KEY = 'derelict-drift-best-cores';
