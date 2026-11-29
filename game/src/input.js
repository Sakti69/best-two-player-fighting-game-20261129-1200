// Keyboard and pointer input for two players on one keyboard, plus the mouse.
// Held keys give a steering direction; one-shot presses (attacks, jump, start,
// pause) are queued as bit flags and taken once by the loop, so a press between
// two frames is never lost and never counted twice.
//
// Player 1: A/D move, W jump, S block, F jab, G kick, H special.
// Player 2: Arrow keys move/jump/block, K jab, L kick, ; (semicolon) special.
// Space / Enter / click confirms (start, restart). P pauses, M mutes.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const P1_LEFT = 'KeyA';
const P1_RIGHT = 'KeyD';
const P1_JUMP = 'KeyW';
const P1_BLOCK = 'KeyS';
const P1_JAB = 'KeyF';
const P1_KICK = 'KeyG';
const P1_SPECIAL = 'KeyH';

const P2_LEFT = 'ArrowLeft';
const P2_RIGHT = 'ArrowRight';
const P2_JUMP = 'ArrowUp';
const P2_BLOCK = 'ArrowDown';
const P2_JAB = 'KeyK';
const P2_KICK = 'KeyL';
const P2_SPECIAL = 'Semicolon';

const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);

export function createInput(target) {
  const held = new Set();
  const pressed = new Set();
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) {
      if (CONFIRM.has(event.code) || PAUSE.has(event.code) || MUTE.has(event.code)) event.preventDefault();
      return;
    }
    held.add(event.code);
    pressed.add(event.code);
    if (CONFIRM.has(event.code)) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(event.code)) actions |= ACTION_PAUSE;
    else if (MUTE.has(event.code)) actions |= ACTION_MUTE;
    if (CONFIRM.has(event.code) || PAUSE.has(event.code) || MUTE.has(event.code)
      || event.code.startsWith('Arrow') || event.code === 'Space') event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.clear();
    pressed.clear();
  });
  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  function fighterInput(left, right, jump, block, jab, kick, special) {
    return {
      move: (held.has(right) ? 1 : 0) - (held.has(left) ? 1 : 0),
      jump: pressed.has(jump),
      block: held.has(block),
      jab: pressed.has(jab),
      kick: pressed.has(kick),
      special: pressed.has(special),
    };
  }

  return {
    /** The held + pressed input for both fighters this step; clears the pressed set. */
    takeFighterInputs() {
      const in1 = fighterInput(P1_LEFT, P1_RIGHT, P1_JUMP, P1_BLOCK, P1_JAB, P1_KICK, P1_SPECIAL);
      const in2 = fighterInput(P2_LEFT, P2_RIGHT, P2_JUMP, P2_BLOCK, P2_JAB, P2_KICK, P2_SPECIAL);
      pressed.clear();
      return [in1, in2];
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
