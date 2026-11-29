// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 620 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Seconds on the round clock; best of 3 rounds (first to 2) takes the match. */
export const ROUND_TIME = 60;
export const ROUNDS_TO_WIN = 2;

export const FIGHTER = {
  width: 64,
  height: 150,
  walkSpeed: 330,
  jumpSpeed: 880,
  gravity: 2400,
};

/**
 * Moves, each with its own reach. Jab is fast and short, kick is slower and
 * longer, special throws a projectile across the whole arena but takes 3 s
 * to recharge. Times are seconds; damage is health points out of 100.
 */
export const MOVES = {
  jab: { range: 82, damage: 5, startup: 0.06, active: 0.07, recover: 0.14, cooldown: 0.28, push: 130, hitStun: 0.22 },
  kick: { range: 122, damage: 9, startup: 0.13, active: 0.08, recover: 0.22, cooldown: 0.55, push: 280, hitStun: 0.32 },
  special: { range: 0, damage: 12, startup: 0.18, active: 0.05, recover: 0.3, cooldown: 3.0, push: 340, hitStun: 0.4, projectile: true },
};

/** Chip damage when a hit lands on a blocking fighter. */
export const BLOCK_CHIP = 1;
export const BLOCK_CHIP_SPECIAL = 2;

export const PROJECTILE = { speed: 560, radius: 14, life: 1.4 };

export const PALETTE = {
  skyTop: '#2b1a4d',
  skyMid: '#7a2d4d',
  skyLow: '#e2703a',
  sun: '#ffd166',
  mountainFar: '#4a2b5e',
  mountainNear: '#33204a',
  dojo: '#241a33',
  pillar: '#3a2a4d',
  pillarLight: '#57406e',
  floor: '#4a3226',
  floorLine: '#5d4030',
  floorEdge: '#6b4a35',
  panel: '#1c1426',
  text: '#f5efe6',
  muted: '#b8a89c',
  gold: '#ffd166',
  timer: '#f5efe6',
  p1: '#e8722a',
  p1Dark: '#b34a12',
  p1Light: '#ffb347',
  p2: '#4a7fb5',
  p2Dark: '#2c5378',
  p2Light: '#8fc3e8',
  hpGood: '#7dd069',
  hpLow: '#e5534b',
  hpBack: '#2a1f33',
  spark: '#ffe08a',
  ember: '#ff7a2f',
  frost: '#7ec8ff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'ember-clash.best';
