// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the
// backdrop colour. All art is drawn in code: a sunset dojo, two original animal
// fighters (Raka the ember fox, Bira the storm otter), health bars, round pips, a
// round clock, projectiles, sparks and banners. Text that holds a number is rebuilt
// only when the number changes, so a frame allocates nothing.
import { FIELD, FIGHTER, FONT, MOVES, PALETTE, ROUNDS_TO_WIN } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const timerLabel = cachedLabel('');
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function font(size, weight) {
    const key = `${weight ?? ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align, weight) {
    context.font = font(size, weight);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function drawArena(state) {
    const sky = context.createLinearGradient(0, 0, 0, FIELD.groundY);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.55, PALETTE.skyMid);
    sky.addColorStop(1, PALETTE.skyLow);
    context.fillStyle = sky;
    context.fillRect(0, 0, FIELD.width, FIELD.groundY);

    // Low sun and mountain ridges.
    context.fillStyle = PALETTE.sun;
    context.beginPath();
    context.arc(640, 470, 74, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.mountainFar;
    context.beginPath();
    context.moveTo(0, 560);
    context.lineTo(180, 420);
    context.lineTo(340, 520);
    context.lineTo(520, 400);
    context.lineTo(700, 540);
    context.lineTo(900, 430);
    context.lineTo(1080, 530);
    context.lineTo(1280, 450);
    context.lineTo(1280, FIELD.groundY);
    context.lineTo(0, FIELD.groundY);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.mountainNear;
    context.beginPath();
    context.moveTo(0, 590);
    context.lineTo(220, 500);
    context.lineTo(430, 580);
    context.lineTo(660, 490);
    context.lineTo(900, 580);
    context.lineTo(1120, 510);
    context.lineTo(1280, 580);
    context.lineTo(1280, FIELD.groundY);
    context.lineTo(0, FIELD.groundY);
    context.closePath();
    context.fill();

    // Dojo pillars at the edges, with a torch on each.
    for (const px of [56, 1224]) {
      context.fillStyle = PALETTE.pillar;
      context.fillRect(px - 26, 300, 52, FIELD.groundY - 300);
      context.fillStyle = PALETTE.pillarLight;
      context.fillRect(px - 26, 300, 10, FIELD.groundY - 300);
      context.fillStyle = PALETTE.dojo;
      context.fillRect(px - 34, 288, 68, 18);
      const flicker = Math.sin(state.time * 9 + px) * 3;
      const flame = context.createRadialGradient(px, 272 + flicker, 2, px, 272 + flicker, 26);
      flame.addColorStop(0, '#ffe9a8');
      flame.addColorStop(0.5, '#ff9a2f');
      flame.addColorStop(1, 'rgba(255, 90, 20, 0)');
      context.fillStyle = flame;
      context.beginPath();
      context.arc(px, 272 + flicker, 26, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#5d4030';
      context.fillRect(px - 8, 282, 16, 10);
    }

    // Wooden floor.
    context.fillStyle = PALETTE.floor;
    context.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    context.fillStyle = PALETTE.floorEdge;
    context.fillRect(0, FIELD.groundY, FIELD.width, 6);
    context.strokeStyle = PALETTE.floorLine;
    context.lineWidth = 2;
    for (let x = 80; x < FIELD.width; x += 160) {
      context.beginPath();
      context.moveTo(x, FIELD.groundY + 6);
      context.lineTo(x, FIELD.height);
      context.stroke();
    }
    context.beginPath();
    context.moveTo(0, 672);
    context.lineTo(FIELD.width, 672);
    context.stroke();
  }

  /** How far an attack limb is extended, 0..1, from the attack's phase. */
  function attackExtend(f) {
    if (f.attack === null) return 0;
    const move = MOVES[f.attack];
    const t = f.attackT;
    if (t < move.startup) return t / move.startup;
    if (t < move.startup + move.active) return 1;
    const total = move.startup + move.active + move.recover;
    return Math.max(0, 1 - (t - move.startup - move.active) / move.recover);
  }

  function drawFighter(f, time) {
    const ctx = context;
    ctx.save();
    ctx.translate(f.x, f.y);
    if (f.state === 'ko') {
      // Lying flat on the floor, head toward the side that lost.
      ctx.rotate(f.facing * Math.PI / 2 * 0.94);
      ctx.translate(0, -14);
    } else {
      ctx.scale(f.facing, 1);
    }
    const bob = f.state === 'idle' ? Math.sin(time * 2.4 + f.x) * 2 : 0;
    const lean = f.state === 'hit' ? -0.22 : f.state === 'block' ? 0.08 : 0;
    const extend = attackExtend(f);
    const swing = f.state === 'walk' ? Math.sin(f.walkPhase) * 14 : 0;
    const airLift = f.onGround ? 0 : 14;

    ctx.translate(0, -airLift + bob);
    ctx.rotate(lean);

    // Tail (behind the body).
    ctx.fillStyle = f.dark;
    if (f.animal === 'fox') {
      ctx.beginPath();
      ctx.ellipse(-30, -58, 26, 13, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = f.light;
      ctx.beginPath();
      ctx.ellipse(-50, -48, 12, 8, -0.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.ellipse(-32, -46, 24, 8, 0.35, 0, Math.PI * 2);
      ctx.fill();
    }

    // Legs: back leg darker, front leg lighter; walk swings them, kick extends one.
    ctx.lineCap = 'round';
    ctx.lineWidth = 13;
    if (f.attack === 'kick') {
      ctx.strokeStyle = f.dark;
      ctx.beginPath();
      ctx.moveTo(-4, -72);
      ctx.lineTo(-16 - swing * 0.3, -6);
      ctx.stroke();
      ctx.strokeStyle = f.color;
      ctx.beginPath();
      ctx.moveTo(4, -72);
      ctx.lineTo(14 + extend * 62, -52 - extend * 22);
      ctx.stroke();
    } else {
      ctx.strokeStyle = f.dark;
      ctx.beginPath();
      ctx.moveTo(-4, -72);
      ctx.lineTo(-12 - swing, -4);
      ctx.stroke();
      ctx.strokeStyle = f.color;
      ctx.beginPath();
      ctx.moveTo(4, -72);
      ctx.lineTo(12 + swing, -4);
      ctx.stroke();
    }

    // Torso (gi top) and belt.
    ctx.fillStyle = f.color;
    roundRect(-22, -118, 44, 52, 14);
    ctx.fill();
    ctx.fillStyle = f.light;
    roundRect(-22, -118, 44, 14, 7);
    ctx.fill();
    ctx.fillStyle = '#f5efe6';
    ctx.fillRect(-22, -72, 44, 10);
    ctx.fillStyle = f.dark;
    ctx.fillRect(-22, -72, 44, 3);

    // Arms: back arm tucked, front arm by pose.
    ctx.lineWidth = 11;
    ctx.strokeStyle = f.dark;
    ctx.beginPath();
    ctx.moveTo(-8, -108);
    ctx.lineTo(-24, -82);
    ctx.stroke();
    ctx.strokeStyle = f.color;
    if (f.state === 'block') {
      ctx.beginPath();
      ctx.moveTo(6, -108);
      ctx.lineTo(26, -96);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(2, -96);
      ctx.lineTo(24, -80);
      ctx.stroke();
    } else if (f.attack === 'jab') {
      ctx.beginPath();
      ctx.moveTo(8, -104);
      ctx.lineTo(20 + extend * 52, -104 - extend * 4);
      ctx.stroke();
    } else if (f.attack === 'special') {
      ctx.beginPath();
      ctx.moveTo(8, -104);
      ctx.lineTo(20 + extend * 34, -100);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(4, -92);
      ctx.lineTo(18 + extend * 34, -88);
      ctx.stroke();
    } else {
      const guard = Math.sin(time * 3 + f.x) * 3;
      ctx.beginPath();
      ctx.moveTo(8, -104);
      ctx.lineTo(26, -92 + guard);
      ctx.stroke();
    }

    // Head with ears, snout and eye.
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.arc(6, -132, 21, 0, Math.PI * 2);
    ctx.fill();
    if (f.animal === 'fox') {
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.moveTo(-8, -146);
      ctx.lineTo(-14, -168);
      ctx.lineTo(2, -152);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(12, -148);
      ctx.lineTo(14, -170);
      ctx.lineTo(24, -150);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = f.light;
      ctx.beginPath();
      ctx.moveTo(-9, -148);
      ctx.lineTo(-12, -161);
      ctx.lineTo(-2, -151);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = f.dark;
      ctx.beginPath();
      ctx.arc(-8, -148, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(16, -148, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    // Snout and eye, looking toward the opponent.
    ctx.fillStyle = f.light;
    ctx.beginPath();
    ctx.ellipse(22, -126, 10, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#241a33';
    ctx.beginPath();
    ctx.arc(30, -128, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#241a33';
    ctx.beginPath();
    ctx.arc(12, -136, 3.5, 0, Math.PI * 2);
    ctx.fill();
    // Headband.
    ctx.strokeStyle = f.light;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-14, -140);
    ctx.quadraticCurveTo(6, -148, 26, -140);
    ctx.stroke();

    // Special charge glow at the hands while winding up.
    if (f.attack === 'special' && extend > 0.3) {
      const glow = ctx.createRadialGradient(56, -96, 2, 56, -96, 26 + extend * 14);
      glow.addColorStop(0, 'rgba(255, 240, 180, 0.95)');
      glow.addColorStop(0.5, f.animal === 'fox' ? 'rgba(255, 122, 47, 0.7)' : 'rgba(126, 200, 255, 0.7)');
      glow.addColorStop(1, 'rgba(255, 122, 47, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(56, -96, 26 + extend * 14, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hit flash: white over the whole fighter for a blink.
    if (f.flashT > 0) {
      ctx.globalAlpha = Math.min(0.7, f.flashT * 4);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(6, -132, 21, 0, Math.PI * 2);
      ctx.fill();
      roundRect(-22, -118, 44, 52, 14);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawProjectiles(state) {
    for (const p of state.projectiles) {
      const owner = p.owner;
      const glow = context.createRadialGradient(p.x, p.y, 2, p.x, p.y, 30);
      glow.addColorStop(0, '#fff3c4');
      glow.addColorStop(0.4, owner.animal === 'fox' ? 'rgba(255, 122, 47, 0.9)' : 'rgba(126, 200, 255, 0.9)');
      glow.addColorStop(1, 'rgba(255, 122, 47, 0)');
      context.fillStyle = glow;
      context.beginPath();
      context.arc(p.x, p.y, 30, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#fff3c4';
      context.beginPath();
      context.arc(p.x, p.y, 12, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = owner.animal === 'fox' ? PALETTE.ember : PALETTE.frost;
      context.beginPath();
      context.arc(p.x - p.vx * 0.03, p.y, 6, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.fillStyle = p.color;
      context.beginPath();
      context.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawHud(state) {
    const a = state.fighters[0];
    const b = state.fighters[1];
    context.textBaseline = 'alphabetic';

    function healthBar(x, y, w, f, alignLeft) {
      context.fillStyle = PALETTE.hpBack;
      roundRect(x, y, w, 26, 6);
      context.fill();
      const frac = Math.max(0, f.hp / 100);
      const fillW = Math.max(0, (w - 4) * frac);
      context.fillStyle = f.hp > 50 ? PALETTE.hpGood : f.hp > 25 ? PALETTE.gold : PALETTE.hpLow;
      if (alignLeft) {
        roundRect(x + 2, y + 2, fillW, 22, 5);
      } else {
        roundRect(x + w - 2 - fillW, y + 2, fillW, 22, 5);
      }
      context.fill();
      context.strokeStyle = 'rgba(245, 239, 230, 0.35)';
      context.lineWidth = 2;
      roundRect(x, y, w, 26, 6);
      context.stroke();
      text(String(Math.ceil(f.hp)), alignLeft ? x + w - 10 : x + 10, y + 20, 17, PALETTE.text, alignLeft ? 'right' : 'left', '700');
    }

    // Names and round pips. Measure the names with the name font active, so the
    // subtitle starts exactly where the name ends.
    context.font = font(24, '800');
    const aNameW = context.measureText(a.name).width;
    const bNameW = context.measureText(b.name).width;
    text(a.name, 40, 30, 24, a.color, 'left', '800');
    text(a.title, 40 + aNameW + 12, 30, 15, PALETTE.muted, 'left');
    text(b.title, 1240 - bNameW - 12, 30, 15, PALETTE.muted, 'right');
    text(b.name, 1240, 30, 24, b.color, 'right', '800');
    for (let i = 0; i < ROUNDS_TO_WIN; i += 1) {
      context.fillStyle = i < a.rounds ? PALETTE.gold : 'rgba(245, 239, 230, 0.25)';
      context.beginPath();
      context.arc(48 + i * 26, 106, 8, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = i < b.rounds ? PALETTE.gold : 'rgba(245, 239, 230, 0.25)';
      context.beginPath();
      context.arc(1232 - i * 26, 106, 8, 0, Math.PI * 2);
      context.fill();
    }

    healthBar(40, 38, 520, a, true);
    healthBar(720, 38, 520, b, false);

    // Special cooldown under each bar.
    function specialBar(x, f) {
      const frac = 1 - f.cooldowns.special / MOVES.special.cooldown;
      context.fillStyle = 'rgba(245, 239, 230, 0.18)';
      context.fillRect(x, 70, 170, 6);
      context.fillStyle = frac >= 1 ? PALETTE.gold : f.light;
      context.fillRect(x, 70, 170 * frac, 6);
      text(frac >= 1 ? 'SPECIAL READY' : 'SPECIAL…', x, 92, 11, PALETTE.muted, 'left', '700');
    }
    specialBar(40, a);
    const bLabel = b.cooldowns.special <= 0 ? 'SPECIAL READY' : 'SPECIAL…';
    const bFrac = 1 - b.cooldowns.special / MOVES.special.cooldown;
    context.fillStyle = 'rgba(245, 239, 230, 0.18)';
    context.fillRect(1070, 70, 170, 6);
    context.fillStyle = bFrac >= 1 ? PALETTE.gold : b.light;
    context.fillRect(1070, 70, 170 * bFrac, 6);
    text(bLabel, 1240, 92, 11, PALETTE.muted, 'right', '700');

    // Round clock in the middle.
    context.fillStyle = PALETTE.panel;
    context.beginPath();
    context.arc(640, 52, 32, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(640, 52, 32, 0, Math.PI * 2);
    context.stroke();
    text(timerLabel(String(Math.ceil(state.timer))), 640, 63, 30, PALETTE.timer, 'center', '800');
    text(`ROUND ${state.round}`, 640, 108, 14, PALETTE.muted, 'center', '700');

    // Control hints along the floor.
    text('P1  A/D move · W jump · S block · F jab · G kick · H special', 40, 706, 13, PALETTE.muted, 'left');
    text('P2  ←/→ move · ↑ jump · ↓ block · K jab · L kick · ; special', 1240, 706, 13, PALETTE.muted, 'right');
  }

  function drawBanner(state) {
    if (state.bannerT <= 0 && state.phase !== 'intro') return;
    const label = state.phase === 'intro' ? state.banner : state.banner;
    const age = state.phase === 'intro' ? state.phaseT : 2.4 - state.bannerT;
    const pop = Math.min(1, age * 6);
    const size = 92 * (0.7 + 0.3 * pop);
    context.save();
    context.translate(640, 300);
    context.scale(pop, pop);
    context.font = font(size, '900');
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.shadowColor = 'rgba(0, 0, 0, 0.6)';
    context.shadowBlur = 18;
    context.fillStyle = state.banner === 'K.O.!' ? '#ff5a3c' : PALETTE.gold;
    context.fillText(label, 0, 0);
    context.shadowBlur = 0;
    context.strokeStyle = 'rgba(36, 26, 51, 0.9)';
    context.lineWidth = 4;
    context.strokeText(label, 0, 0);
    context.restore();
  }

  function drawPanel(title, lines, prompt) {
    const width = 640;
    const height = 150 + lines.length * 36;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(28, 20, 38, 0.92)';
    roundRect(x, y, width, height, 16);
    context.fill();
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 2;
    roundRect(x, y, width, height, 16);
    context.stroke();
    text(title, FIELD.width / 2, y + 72, 52, PALETTE.text, 'center', '900');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 122 + i * 36, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 34, 22, PALETTE.gold, 'center', '700');
  }

  function drawTitle(state, best) {
    context.fillStyle = 'rgba(20, 12, 32, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('EMBER CLASH', FIELD.width / 2, 168, 88, PALETTE.gold, 'center', '900');
    text('A TWO-PLAYER FIGHTING GAME', FIELD.width / 2, 206, 24, PALETTE.text, 'center', '700');
    text('RAKA · EMBER FOX', 200, 380, 18, PALETTE.p1Light, 'center', '800');
    text('BIRA · STORM OTTER', 1080, 380, 18, PALETTE.p2Light, 'center', '800');
    const panelY = 420;
    context.fillStyle = 'rgba(28, 20, 38, 0.88)';
    roundRect(300, panelY, 680, 168, 14);
    context.fill();
    text('PLAYER 1 — KEYBOARD LEFT SIDE', 340, panelY + 34, 16, PALETTE.p1Light, 'left', '800');
    text('A/D move · W jump · S block · F jab · G kick · H special', 340, panelY + 64, 17, PALETTE.text, 'left');
    text('PLAYER 2 — KEYBOARD RIGHT SIDE', 340, panelY + 104, 16, PALETTE.p2Light, 'left', '800');
    text('←/→ move · ↑ jump · ↓ block · K jab · L kick · ; special', 340, panelY + 134, 17, PALETTE.text, 'left');
    text('BEST OF 3 ROUNDS · 60 SECONDS A ROUND · FIRST TO 2 ROUNDS WINS', FIELD.width / 2, 622, 16, PALETTE.muted, 'center', '700');
    if (best) text(best, FIELD.width / 2, 648, 15, PALETTE.gold, 'center');
    text('PRESS SPACE OR CLICK TO START', FIELD.width / 2, 690, 22, PALETTE.gold, 'center', '800');
  }

  /** Paint one frame: the arena, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.dojo;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawArena(state);
    if (screen === SCREEN_TITLE) {
      // On the title screen the fighters stand clear of the controls panel, at
      // the arena's edges, instead of at their fighting marks behind it.
      const f0 = state.fighters[0];
      const f1 = state.fighters[1];
      const x0 = f0.x;
      const x1 = f1.x;
      f0.x = 200;
      f1.x = 1080;
      drawFighter(f0, state.time);
      drawFighter(f1, state.time);
      f0.x = x0;
      f1.x = x1;
      drawProjectiles(state);
      drawParticles(state);
      drawTitle(state, best);
      return;
    }
    for (const f of state.fighters) drawFighter(f, state.time);
    drawProjectiles(state);
    drawParticles(state);
    drawHud(state);
    if (screen === SCREEN_PLAY || screen === SCREEN_OVER) drawBanner(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The fighters will wait for you.', 'P to resume · M to mute'], 'PRESS P TO RESUME');
    } else if (screen === SCREEN_OVER) {
      const w = state.matchWinner;
      const loser = w === state.fighters[0] ? state.fighters[1] : state.fighters[0];
      drawPanel(
        `${w.name} WINS THE MATCH`,
        [`${w.name} takes it ${w.rounds} – ${loser.rounds} over ${loser.name}.`, 'Jab is fast, kick reaches further,', 'and a special fireball crosses the whole arena.'],
        'PRESS SPACE OR CLICK TO PLAY AGAIN',
      );
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
