// The game's rules and state, with no drawing and no browser in it: two fighters
// on one screen, health, three moves with different reaches, block, jump, a round
// clock, best-of-3 rounds and a match winner. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react (sound, announce)
// without the world knowing about screens or audio. Nothing here allocates after
// createWorld returns, except the short-lived particle and projectile lists, which
// are capped.
import { BLOCK_CHIP, BLOCK_CHIP_SPECIAL, FIELD, FIGHTER, MOVES, PROJECTILE, ROUND_TIME, ROUNDS_TO_WIN } from './config.js';

export const EVENT_HIT = 1;
export const EVENT_ROUND_END = 2;
export const EVENT_MATCH_END = 4;
export const EVENT_SPECIAL = 8;
export const EVENT_BLOCK = 16;

const MAX_PARTICLES = 120;

/** A blank held input: move -1/0/1, and one-shot presses for this step only. */
export function blankInput() {
  return { move: 0, jump: false, block: false, jab: false, kick: false, special: false };
}

function createFighter(def, x, facing) {
  return {
    name: def.name,
    title: def.title,
    color: def.color,
    dark: def.dark,
    light: def.light,
    animal: def.animal,
    x,
    y: FIELD.groundY,
    vx: 0,
    vy: 0,
    facing,
    hp: 100,
    rounds: 0,
    onGround: true,
    state: 'idle',
    stateT: 0,
    attack: null,
    attackT: 0,
    attackHit: false,
    projectileSpawned: false,
    cooldowns: { jab: 0, kick: 0, special: 0 },
    hitStun: 0,
    flashT: 0,
    walkPhase: 0,
    ko: false,
  };
}

const FIGHTER_DEFS = [
  { name: 'RAKA', title: 'Ember Fox', color: '#e8722a', dark: '#b34a12', light: '#ffb347', animal: 'fox' },
  { name: 'BIRA', title: 'Storm Otter', color: '#4a7fb5', dark: '#2c5378', light: '#8fc3e8', animal: 'otter' },
];

export function createWorld(random) {
  const state = {
    time: 0,
    stepCount: 0,
    round: 1,
    phase: 'intro',
    phaseT: 0,
    banner: 'ROUND 1',
    bannerT: 0,
    timer: ROUND_TIME,
    fighters: [createFighter(FIGHTER_DEFS[0], 420, 1), createFighter(FIGHTER_DEFS[1], 860, -1)],
    projectiles: [],
    particles: [],
    roundWinner: null,
    matchWinner: null,
  };

  function resetPositions() {
    const a = state.fighters[0];
    const b = state.fighters[1];
    a.x = 420;
    b.x = 860;
    for (const f of state.fighters) {
      f.y = FIELD.groundY;
      f.vx = 0;
      f.vy = 0;
      f.facing = f === a ? 1 : -1;
      f.hp = 100;
      f.onGround = true;
      f.state = 'idle';
      f.stateT = 0;
      f.attack = null;
      f.attackT = 0;
      f.attackHit = false;
      f.cooldowns = { jab: 0, kick: 0, special: 0 };
      f.hitStun = 0;
      f.flashT = 0;
      f.ko = false;
    }
    state.projectiles.length = 0;
    state.particles.length = 0;
    state.timer = ROUND_TIME;
  }

  function reset() {
    state.time = 0;
    state.stepCount = 0;
    state.round = 1;
    state.phase = 'intro';
    state.phaseT = 0;
    state.banner = 'ROUND 1';
    state.bannerT = 0;
    state.roundWinner = null;
    state.matchWinner = null;
    for (const f of state.fighters) f.rounds = 0;
    resetPositions();
  }

  function spawnSparks(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      if (state.particles.length >= MAX_PARTICLES) return;
      const angle = random() * Math.PI * 2;
      const v = speed * (0.4 + random() * 0.8);
      state.particles.push({
        x, y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - 80,
        life: 0.35 + random() * 0.25,
        maxLife: 0.6,
        color,
        size: 3 + random() * 4,
      });
    }
  }

  function spawnDust(x, y) {
    for (let i = 0; i < 4; i += 1) {
      if (state.particles.length >= MAX_PARTICLES) return;
      state.particles.push({
        x: x + (random() - 0.5) * 40, y: y - 2,
        vx: (random() - 0.5) * 120, vy: -30 - random() * 50,
        life: 0.3 + random() * 0.2, maxLife: 0.5,
        color: '#8a6f56', size: 3 + random() * 3,
      });
    }
  }

  /** Apply a landed hit to `defender` from `attacker`'s move. Returns EVENT flags. */
  function applyHit(attacker, defender, move, isProjectile) {
    const blocked = defender.state === 'block' && defender.onGround && defender.facing === -attacker.facing;
    const damage = blocked ? (isProjectile ? BLOCK_CHIP_SPECIAL : BLOCK_CHIP) : move.damage;
    defender.hp = Math.max(0, defender.hp - damage);
    defender.flashT = 0.18;
    defender.hitStun = blocked ? 0.1 : move.hitStun;
    defender.vx = attacker.facing * (blocked ? move.push * 0.3 : move.push);
    defender.vy = 0;
    if (defender.state !== 'ko') defender.state = 'hit';
    defender.stateT = 0;
    defender.attack = null;
    const hx = defender.x - defender.facing * 20;
    const hy = defender.y - 95;
    spawnSparks(hx, hy, blocked ? '#9fd8ff' : '#ffe08a', blocked ? 6 : 12, blocked ? 220 : 380);
    if (defender.hp <= 0) {
      defender.ko = true;
      defender.state = 'ko';
      defender.stateT = 0;
      spawnSparks(hx, hy - 30, '#ffd166', 16, 420);
    }
    return blocked ? EVENT_BLOCK : EVENT_HIT;
  }

  function startAttack(f, name) {
    const move = MOVES[name];
    if (f.cooldowns[name] > 0 || !f.onGround || f.state === 'ko') return false;
    f.attack = name;
    f.attackT = 0;
    f.attackHit = false;
    f.projectileSpawned = false;
    f.state = 'attack';
    f.stateT = 0;
    f.cooldowns[name] = move.cooldown;
    return true;
  }

  /** The attack's hitbox while its active frames run, in world coordinates. */
  function attackBox(f) {
    const move = MOVES[f.attack];
    const front = f.x + f.facing * (FIGHTER.width / 2);
    const x0 = f.facing === 1 ? front : front - move.range;
    return { x: x0, y: f.y - 132, width: move.range, height: 112 };
  }

  function bodyBox(f) {
    return { x: f.x - FIGHTER.width / 2, y: f.y - FIGHTER.height, width: FIGHTER.width, height: FIGHTER.height };
  }

  function boxesOverlap(a, b) {
    return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
  }

  function updateFighter(f, foe, input, dt) {
    for (const key of Object.keys(f.cooldowns)) {
      if (f.cooldowns[key] > 0) f.cooldowns[key] = Math.max(0, f.cooldowns[key] - dt);
    }
    if (f.flashT > 0) f.flashT = Math.max(0, f.flashT - dt);
    if (f.state === 'ko') {
      f.vx *= 1 - Math.min(1, dt * 6);
      f.x += f.vx * dt;
      return 0;
    }
    let events = 0;

    if (f.hitStun > 0) {
      f.hitStun = Math.max(0, f.hitStun - dt);
      f.x += f.vx * dt;
      f.vx *= 1 - Math.min(1, dt * 8);
      if (f.hitStun === 0 && f.state === 'hit') f.state = 'idle';
    } else if (f.attack !== null) {
      const move = MOVES[f.attack];
      f.attackT += dt;
      const total = move.startup + move.active + move.recover;
      if (move.projectile && !f.projectileSpawned && f.attackT >= move.startup) {
        f.projectileSpawned = true;
        state.projectiles.push({
          x: f.x + f.facing * 52,
          y: f.y - 96,
          vx: f.facing * PROJECTILE.speed,
          owner: f,
          damage: move.damage,
          life: PROJECTILE.life,
        });
        events |= EVENT_SPECIAL;
      }
      if (!move.projectile && !f.attackHit && f.attackT >= move.startup && f.attackT <= move.startup + move.active) {
        if (boxesOverlap(attackBox(f), bodyBox(foe))) {
          f.attackHit = true;
          events |= applyHit(f, foe, move, false);
        }
      }
      if (f.attackT >= total) {
        f.attack = null;
        f.state = 'idle';
      }
    } else {
      // Free to move, jump, block or start an attack.
      if (input.block && f.onGround) {
        f.state = 'block';
        f.vx = 0;
      } else {
        f.state = input.move !== 0 ? 'walk' : 'idle';
        f.vx = input.move * FIGHTER.walkSpeed;
        if (input.jump && f.onGround) {
          f.vy = -FIGHTER.jumpSpeed;
          f.onGround = false;
          f.state = 'jump';
          spawnDust(f.x, f.y);
        }
        if (input.jab) startAttack(f, 'jab');
        else if (input.kick) startAttack(f, 'kick');
        else if (input.special) startAttack(f, 'special');
      }
    }

    if (!f.onGround) f.state = f.attack !== null ? 'attack' : 'jump';
    f.vy += FIGHTER.gravity * dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    if (f.y >= FIELD.groundY) {
      if (!f.onGround && f.vy > 300) spawnDust(f.x, FIELD.groundY);
      f.y = FIELD.groundY;
      f.vy = 0;
      f.onGround = true;
      if (f.state === 'jump') f.state = 'idle';
    }
    f.x = Math.min(FIELD.width - 70, Math.max(70, f.x));
    if (f.state === 'walk') f.walkPhase += dt * 11;
    // Always face the opponent when not mid-attack.
    if (f.attack === null && f.state !== 'ko') f.facing = foe.x >= f.x ? 1 : -1;
    return events;
  }

  function separate(a, b) {
    if (a.ko || b.ko) return;
    const overlap = FIGHTER.width - Math.abs(a.x - b.x);
    if (overlap <= 0) return;
    if (Math.abs(a.y - b.y) > 120) return;
    const push = overlap / 2;
    if (a.x < b.x) {
      a.x -= push;
      b.x += push;
    } else {
      a.x += push;
      b.x -= push;
    }
    a.x = Math.min(FIELD.width - 70, Math.max(70, a.x));
    b.x = Math.min(FIELD.width - 70, Math.max(70, b.x));
  }

  function endRound(reason) {
    const a = state.fighters[0];
    const b = state.fighters[1];
    let winner = null;
    if (a.hp <= 0 && b.hp <= 0) winner = a.hp === b.hp ? null : a.hp > b.hp ? a : b;
    else if (a.hp <= 0) winner = b;
    else if (b.hp <= 0) winner = a;
    else winner = a.hp === b.hp ? null : a.hp > b.hp ? a : b;
    state.roundWinner = winner;
    if (winner !== null) winner.rounds += 1;
    state.phase = 'roundEnd';
    state.phaseT = 0;
    state.banner = reason === 'time' ? 'TIME UP!' : 'K.O.!';
    state.bannerT = 2.4;
    if (winner !== null && winner.rounds >= ROUNDS_TO_WIN) state.matchWinner = winner;
    return winner === null ? EVENT_ROUND_END : EVENT_ROUND_END | (state.matchWinner !== null ? EVENT_MATCH_END : 0);
  }

  /**
   * One fixed step. `in1` and `in2` are held inputs for this step; attack and
   * jump flags are one-shot presses, true only on the step they are pressed.
   */
  function step(dt, in1, in2) {
    let events = 0;
    state.time += dt;
    state.stepCount += 1;
    if (state.bannerT > 0) state.bannerT = Math.max(0, state.bannerT - dt);

    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      p.vy += 900 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    if (state.phase === 'intro') {
      state.phaseT += dt;
      if (state.phaseT >= 1.1) {
        state.phase = 'fight';
        state.phaseT = 0;
        state.banner = 'FIGHT!';
        state.bannerT = 0.6;
      }
      return events;
    }
    if (state.phase === 'roundEnd') {
      state.phaseT += dt;
      if (state.phaseT >= 2.4) {
        if (state.matchWinner !== null) {
          state.phase = 'matchEnd';
          state.phaseT = 0;
          state.banner = `${state.matchWinner.name} WINS!`;
          state.bannerT = 0;
        } else {
          state.round += 1;
          state.phase = 'intro';
          state.phaseT = 0;
          state.banner = `ROUND ${state.round}`;
          state.bannerT = 0;
          resetPositions();
        }
      }
      return events;
    }
    if (state.phase === 'matchEnd') return events;

    // phase === 'fight'
    state.timer = Math.max(0, state.timer - dt);
    events |= updateFighter(state.fighters[0], state.fighters[1], in1, dt);
    events |= updateFighter(state.fighters[1], state.fighters[0], in2, dt);
    separate(state.fighters[0], state.fighters[1]);

    for (let i = state.projectiles.length - 1; i >= 0; i -= 1) {
      const p = state.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      if (p.life <= 0 || p.x < 20 || p.x > FIELD.width - 20) {
        state.projectiles.splice(i, 1);
        continue;
      }
      const target = p.owner === state.fighters[0] ? state.fighters[1] : state.fighters[0];
      if (!target.ko && boxesOverlap(
        { x: p.x - PROJECTILE.radius, y: p.y - PROJECTILE.radius, width: PROJECTILE.radius * 2, height: PROJECTILE.radius * 2 },
        bodyBox(target),
      )) {
        events |= applyHit(p.owner, target, MOVES.special, true);
        state.projectiles.splice(i, 1);
      }
    }

    const a = state.fighters[0];
    const b = state.fighters[1];
    if (a.hp <= 0 || b.hp <= 0) events |= endRound('ko');
    else if (state.timer <= 0) events |= endRound('time');
    return events;
  }

  /**
   * Advance only the clock and the particles: the title screen's backdrop, where
   * the fighters hold their marks and no round runs.
   */
  function idle(dt) {
    state.time += dt;
    state.stepCount += 1;
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      p.vy += 900 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  reset();
  return { state, reset, step, idle };
}
