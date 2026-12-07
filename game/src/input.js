// Keyboard and button input: every frame the loop asks what the pilot wants —
// thrust, turn, brake, a scan pulse, a dock, pause or confirm — and the edge
// actions (scan, dock, confirm, pause) are consumed once, so holding a key
// never fires them twice.
export const ACTION_CONFIRM = 1 << 0;
export const ACTION_PAUSE = 1 << 1;

const TURN_KEYS = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };

export function createInput() {
  const held = new Set();
  let actions = 0;
  let dockQueued = false;
  let scanQueued = false;

  function onKeyDown(event) {
    if (event.repeat) return;
    held.add(event.code);
    if (event.code === 'Space') { scanQueued = true; event.preventDefault(); }
    if (event.code === 'KeyE') dockQueued = true;
    if (event.code === 'Enter') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
  }
  function onKeyUp(event) {
    held.delete(event.code);
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  function queueDock() { dockQueued = true; }
  function queueScan() { scanQueued = true; }
  function queueConfirm() { actions |= ACTION_CONFIRM; }
  function queuePause() { actions |= ACTION_PAUSE; }

  /** Held keys as a steering intent for this frame. Scan and dock are edges:
   *  intent() consumes them, so one press fires exactly once. */
  function intent() {
    let turn = 0;
    for (const code of held) turn += TURN_KEYS[code] ?? 0;
    const out = {
      turn: Math.max(-1, Math.min(1, turn)),
      thrust: held.has('ArrowUp') || held.has('KeyW'),
      brake: held.has('ArrowDown') || held.has('KeyS'),
      scan: scanQueued,
      dock: dockQueued,
    };
    scanQueued = false;
    dockQueued = false;
    return out;
  }

  /** Confirm / pause actions since the last call; clears them. */
  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  return { intent, takeActions, queueDock, queueScan, queueConfirm, queuePause };
}
