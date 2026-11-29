// The screenshot scenes behind ?shot=start|fight|special|ko. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by a simple
// deterministic autopilot (walk into range, then jab, kick and special on a fixed
// rhythm; the defender blocks when the attacker is mid-swing), so the frame is what
// a short game really looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { blankInput } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const FIGHT_SECONDS = 7;
const KO_LIMIT_SECONDS = 60;

function fightPilot(state, index) {
  const me = state.fighters[index];
  const foe = state.fighters[1 - index];
  if (state.phase !== 'fight' || me.ko) return blankInput();
  const dist = Math.abs(foe.x - me.x);
  const dir = foe.x > me.x ? 1 : -1;
  const n = state.stepCount;
  if (index === 0) {
    // Raka presses forward and works the jab, with a kick and a special mixed in.
    if (dist > 100) return { ...blankInput(), move: dir };
    if (n % 120 === 0 && me.cooldowns.special <= 0) return { ...blankInput(), special: true };
    if (n % 48 === 0) return { ...blankInput(), kick: true };
    if (n % 16 === 0) return { ...blankInput(), jab: true };
    return blankInput();
  }
  // Bira holds ground, blocks a swing that is already coming, and answers.
  if (foe.attack !== null && dist < 150) return { ...blankInput(), block: true };
  if (dist > 110) return { ...blankInput(), move: dir };
  if (n % 90 === 0) return { ...blankInput(), kick: true };
  if (n % 30 === 0) return { ...blankInput(), jab: true };
  return blankInput();
}

function specialPilot(state, index) {
  const me = state.fighters[index];
  const foe = state.fighters[1 - index];
  if (state.phase !== 'fight' || me.ko) return blankInput();
  const dist = Math.abs(foe.x - me.x);
  const dir = foe.x > me.x ? 1 : -1;
  if (index === 0) {
    if (dist > 260) return { ...blankInput(), move: dir };
    if (me.cooldowns.special <= 0) return { ...blankInput(), special: true };
    return blankInput();
  }
  return blankInput();
}

function koPilot(state, index) {
  const me = state.fighters[index];
  const foe = state.fighters[1 - index];
  if (state.phase !== 'fight' || me.ko) return blankInput();
  if (index === 1) return blankInput();
  const dist = Math.abs(foe.x - me.x);
  const dir = foe.x > me.x ? 1 : -1;
  const n = state.stepCount;
  if (dist > 100) return { ...blankInput(), move: dir };
  if (n % 48 === 0) return { ...blankInput(), kick: true };
  if (n % 16 === 0) return { ...blankInput(), jab: true };
  return blankInput();
}

/**
 * Set `world` to the named scene (start, fight, special or ko; any other name is
 * start) and return the screen to draw over it and the best line to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'fight') {
    for (let index = 0; index < (FIGHT_SECONDS / STEP); index += 1) {
      world.step(STEP, fightPilot(world.state, 0), fightPilot(world.state, 1));
    }
    return { screen: SCREEN_PLAY, best: '' };
  }
  if (name === 'special') {
    for (let index = 0; index < 600; index += 1) {
      world.step(STEP, specialPilot(world.state, 0), specialPilot(world.state, 1));
      if (world.state.projectiles.length > 0) break;
    }
    // Let the fireball travel a short way so it reads mid-flight, before it can
    // reach the opponent: 8 steps is ~75 px, well short of the gap.
    for (let index = 0; index < 8; index += 1) {
      world.step(STEP, blankInput(), blankInput());
    }
    return { screen: SCREEN_PLAY, best: '' };
  }
  if (name === 'ko') {
    for (let index = 0; index < (KO_LIMIT_SECONDS / STEP); index += 1) {
      world.step(STEP, koPilot(world.state, 0), koPilot(world.state, 1));
      if (world.state.phase === 'roundEnd') break;
    }
    // Hold the K.O. banner and the fallen fighter for a beat.
    for (let index = 0; index < 48; index += 1) {
      world.step(STEP, blankInput(), blankInput());
    }
    const w = world.state.roundWinner;
    const best = w === null ? '' : `${w.name} TAKES ROUND 1`;
    return { screen: SCREEN_PLAY, best };
  }
  // start: idle on the title screen over the arena, fighters at their marks.
  for (let index = 0; index < 30; index += 1) world.idle(STEP);
  return { screen: SCREEN_TITLE, best: '' };
}
