const ACTION_KEYS = new Map([
  ['KeyJ', 'glaive'],
  ['Space', 'dash'],
  ['ShiftLeft', 'dash'],
  ['ShiftRight', 'dash'],
  ['KeyK', 'dash'],
  ['Escape', 'pause'],
  ['KeyP', 'pause'],
  ['KeyM', 'mute'],
  ['KeyH', 'help'],
  ['ArrowUp', 'menu-up'],
  ['ArrowDown', 'menu-down'],
  ['ArrowLeft', 'menu-left'],
  ['ArrowRight', 'menu-right'],
  ['Enter', 'confirm'],
  ['Digit1', 'upgrade1'],
  ['Digit2', 'upgrade2'],
  ['Digit3', 'upgrade3'],
]);

const MOVEMENT_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight',
]);

export function createInput(canvas) {
  const heldKeys = new Set();
  const pressedActions = new Set();
  const previousGamepadActions = new Set();
  const pointer = { x: 0, y: 0, left: false, right: false, seen: false };
  let connectedGamepad = null;
  let disposed = false;

  function rememberPointer(event) {
    const bounds = canvas.getBoundingClientRect();
    pointer.x = event.clientX - bounds.left;
    pointer.y = event.clientY - bounds.top;
  }

  function onKeyDown(event) {
    const code = event.code;
    if (MOVEMENT_KEYS.has(code) || ACTION_KEYS.has(code)) event.preventDefault();
    if (event.repeat) return;
    heldKeys.add(code);
    const action = ACTION_KEYS.get(code);
    if (action) pressedActions.add(action);
  }

  function onKeyUp(event) {
    heldKeys.delete(event.code);
  }

  function onPointerDown(event) {
    rememberPointer(event);
    pointer.seen = true;
    canvas.focus({ preventScroll: true });
    if (event.button === 0) {
      pointer.left = true;
      pressedActions.add('glaive');
    }
    if (event.button === 2) {
      pointer.right = true;
      pressedActions.add('dash');
    }
  }

  function onPointerUp(event) {
    rememberPointer(event);
    if (event.button === 0) pointer.left = false;
    if (event.button === 2) pointer.right = false;
  }

  function onPointerMove(event) {
    rememberPointer(event);
    pointer.seen = true;
  }

  function onContextMenu(event) {
    event.preventDefault();
  }

  function onGamepadConnected(event) {
    connectedGamepad = event.gamepad.index;
  }

  function onGamepadDisconnected(event) {
    if (connectedGamepad === event.gamepad.index) {
      connectedGamepad = null;
      previousGamepadActions.clear();
    }
  }

  function clearHeldInput() {
    heldKeys.clear();
    pointer.left = false;
    pointer.right = false;
    previousGamepadActions.clear();
  }

  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', clearHeldInput);
  window.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('gamepadconnected', onGamepadConnected);
  window.addEventListener('gamepaddisconnected', onGamepadDisconnected);

  function sampleGamepad() {
    const pads = navigator.getGamepads?.();
    if (!pads) return null;
    const preferred = connectedGamepad === null ? null : pads[connectedGamepad];
    const pad = preferred?.connected ? preferred : [...pads].find((item) => item?.connected);
    if (!pad) {
      previousGamepadActions.clear();
      return null;
    }
    connectedGamepad = pad.index;

    const actions = new Set();
    if ((pad.buttons[7]?.value ?? 0) > 0.55) actions.add('glaive');
    if ((pad.buttons[0]?.pressed ?? false) || (pad.buttons[6]?.value ?? 0) > 0.55) actions.add('dash');
    if (pad.buttons[9]?.pressed) actions.add('pause');

    for (const action of actions) {
      if (!previousGamepadActions.has(action)) pressedActions.add(action);
    }
    previousGamepadActions.clear();
    for (const action of actions) previousGamepadActions.add(action);

    return {
      moveX: deadZone(pad.axes[0] ?? 0),
      moveY: deadZone(pad.axes[1] ?? 0),
      aimX: deadZone(pad.axes[2] ?? 0),
      aimY: deadZone(pad.axes[3] ?? 0),
      glaiveHeld: actions.has('glaive'),
      dashHeld: actions.has('dash'),
    };
  }

  function consume() {
    const gamepad = sampleGamepad();
    let moveX = Number(heldKeys.has('KeyD') || heldKeys.has('ArrowRight'))
      - Number(heldKeys.has('KeyA') || heldKeys.has('ArrowLeft'));
    let moveY = Number(heldKeys.has('KeyS') || heldKeys.has('ArrowDown'))
      - Number(heldKeys.has('KeyW') || heldKeys.has('ArrowUp'));

    if (gamepad && Math.hypot(gamepad.moveX, gamepad.moveY) > Math.hypot(moveX, moveY)) {
      moveX = gamepad.moveX;
      moveY = gamepad.moveY;
    }

    const pressed = new Set(pressedActions);
    pressedActions.clear();
    return {
      moveX,
      moveY,
      pointer: { x: pointer.x, y: pointer.y },
      pointerSeen: pointer.seen,
      gamepadAim: gamepad ? { x: gamepad.aimX, y: gamepad.aimY } : null,
      glaiveHeld: heldKeys.has('KeyJ') || pointer.left || Boolean(gamepad?.glaiveHeld),
      dashHeld: heldKeys.has('Space') || heldKeys.has('ShiftLeft') || heldKeys.has('ShiftRight') || pointer.right || Boolean(gamepad?.dashHeld),
      glaivePressed: pressed.has('glaive'),
      dashPressed: pressed.has('dash'),
      pausePressed: pressed.has('pause'),
      mutePressed: pressed.has('mute'),
      helpPressed: pressed.has('help'),
      menuUpPressed: pressed.has('menu-up'),
      menuDownPressed: pressed.has('menu-down'),
      menuLeftPressed: pressed.has('menu-left'),
      menuRightPressed: pressed.has('menu-right'),
      confirmPressed: pressed.has('confirm'),
      upgradeChoice: pressed.has('upgrade1') ? 1 : pressed.has('upgrade2') ? 2 : pressed.has('upgrade3') ? 3 : 0,
      pressed,
    };
  }

  function dispose() {
    if (disposed) return;
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', clearHeldInput);
    window.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('contextmenu', onContextMenu);
    window.removeEventListener('gamepadconnected', onGamepadConnected);
    window.removeEventListener('gamepaddisconnected', onGamepadDisconnected);
    disposed = true;
  }

  return { consume, dispose };
}

function deadZone(value) {
  return Math.abs(value) < 0.16 ? 0 : value;
}
