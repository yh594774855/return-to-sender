import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createRenderer } from './renderer.js';
import { createGameState, loadEncounter, restartCurrentRoom, stepGame } from './simulation.js';

const STEP = 1 / 120;
const MAX_FRAME_DELTA = 0.1;
const WORLD_WIDTH = 1000;
const WORLD_HEIGHT = 640;

export function startGame({ onFirstFrame, openGame, initiallyPaused = false }) {
  const canvas = document.getElementById('game');
  const context = canvas?.getContext('2d', { alpha: false, desynchronized: true });
  if (!canvas || !context) throw new Error('Canvas 2D is unavailable in this browser.');

  const input = createInput(canvas);
  const audio = createAudio();
  const draw = createRenderer();
  const settings = loadSettings();
  let bests = loadBests();
  audio.setMasterVolume(settings.volume);
  let game = createGameState();
  let width = 0;
  let height = 0;
  let pixelRatio = 1;
  let paused = false;
  let pauseSelection = 0;
  let systemPaused = document.hidden || initiallyPaused;
  let previousTime = performance.now();
  let accumulator = 0;
  let animationFrame = 0;
  let queuedGlaivePress = false;
  let queuedDashPress = false;
  let musicKey = '';
  let lastPointer = { x: 0, y: 0 };
  let pointerSeen = false;
  let stopHostMute = () => {};

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    width = Math.max(1, bounds.width);
    height = Math.max(1, bounds.height);
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(width * pixelRatio));
    canvas.height = Math.max(1, Math.round(height * pixelRatio));
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    render(0);
  }

  function update(delta) {
    const controls = input.consume();
    if (controls.mutePressed) audio.toggleMuted();
    if (controls.pausePressed) {
      paused = !paused;
      if (paused) pauseSelection = 0;
      return;
    }
    if (paused) {
      updatePauseMenu(controls);
      return;
    }

    if (game.dead) {
      syncMusic();
      if (controls.confirmPressed) restartCurrentRoom(game);
      return;
    }
    if (game.phase === 'ending') {
      syncMusic();
      if (controls.confirmPressed) {
        game = createGameState();
        game.phase = 'combat';
      }
      return;
    }

    if (game.hitstop > 0) {
      game.hitstop = Math.max(0, game.hitstop - delta);
      queuedGlaivePress ||= controls.glaivePressed;
      queuedDashPress ||= controls.dashPressed;
      return;
    }

    controls.glaivePressed ||= queuedGlaivePress;
    controls.dashPressed ||= queuedDashPress;
    queuedGlaivePress = false;
    queuedDashPress = false;
    aimAtPointer(game, controls);
    playEvents(stepGame(game, controls, delta), audio);
    if (game.phase === 'ending') recordRunBests();
    syncMusic();
  }

  function recordRunBests() {
    game.newBestTime = bests.bestTime === null || game.completedAt < bests.bestTime;
    game.newBestScore = bests.bestScore === null || game.score > bests.bestScore;
    bests = {
      bestTime: bests.bestTime === null ? game.completedAt : Math.min(bests.bestTime, game.completedAt),
      bestScore: bests.bestScore === null ? game.score : Math.max(bests.bestScore, game.score),
    };
    saveBests(bests);
  }

  function syncMusic() {
    if (game.dead || game.phase !== 'combat') {
      if (musicKey) audio.stopMusic();
      musicKey = '';
      return;
    }
    const nextMusicKey = `${game.floor}:${game.isBoss ? 'boss' : 'floor'}`;
    if (nextMusicKey === musicKey) return;
    musicKey = nextMusicKey;
    audio.startMusic(game.floor, game.isBoss);
  }

  function updatePauseMenu(controls) {
    if (controls.menuUpPressed) pauseSelection = (pauseSelection + 4) % 5;
    if (controls.menuDownPressed) pauseSelection = (pauseSelection + 1) % 5;
    if (controls.menuLeftPressed || controls.menuRightPressed) {
      if (pauseSelection === 0) {
        const direction = controls.menuRightPressed ? 1 : -1;
        settings.volume = Math.max(0, Math.min(1, Math.round((settings.volume + direction * 0.05) * 20) / 20));
        audio.setMasterVolume(settings.volume);
        saveSettings(settings);
      }
    }
    if (!controls.confirmPressed) return;
    if (pauseSelection === 4) {
      paused = false;
      return;
    }
    if (pauseSelection === 0) {
      settings.volume = settings.volume >= 1 ? 0 : Math.min(1, Math.round((settings.volume + 0.05) * 20) / 20);
      audio.setMasterVolume(settings.volume);
    } else if (pauseSelection === 1) settings.shake = !settings.shake;
    else if (pauseSelection === 2) settings.aimAssist = !settings.aimAssist;
    else if (pauseSelection === 3) settings.keyboardOnly = !settings.keyboardOnly;
    saveSettings(settings);
  }

  function render(interpolation) {
    if (!width || !height) return;
    draw(context, width, height, interpolateGameState(game, interpolation), {
      paused: paused || systemPaused,
      userPaused: paused,
      pauseSelection,
      settings,
      muted: audio.muted,
      pointerSeen,
      pointerX: lastPointer.x,
      pointerY: lastPointer.y,
      pixelRatio,
      showMuteHint: true,
      bests,
    });
  }

  function frame(now) {
    if (systemPaused) {
      accumulator = 0;
      previousTime = now;
      render(0);
      animationFrame = requestAnimationFrame(frame);
      return;
    }

    accumulator += Math.min((now - previousTime) / 1000, MAX_FRAME_DELTA);
    previousTime = now;
    let steps = 0;
    while (accumulator >= STEP && steps < 12) {
      update(STEP);
      accumulator -= STEP;
      steps += 1;
    }
    if (steps === 12 && accumulator >= STEP) accumulator = 0;
    render(accumulator / STEP);
    animationFrame = requestAnimationFrame(frame);
  }

  function onSystemPause(pausedByHost) {
    systemPaused = Boolean(pausedByHost);
    if (systemPaused) {
      audio.stopMusic();
      musicKey = '';
    }
    previousTime = performance.now();
  }

  function onVisibilityChange() {
    onSystemPause(document.hidden || !document.hasFocus());
  }

  function onBlur() {
    onSystemPause(true);
  }

  function onFocus() {
    onSystemPause(document.hidden);
  }

  function onHostPause(event) {
    onSystemPause(event.detail);
  }

  function dispose() {
    cancelAnimationFrame(animationFrame);
    window.removeEventListener('resize', resize);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('blur', onBlur);
    window.removeEventListener('focus', onFocus);
    window.removeEventListener('opengame-pause', onHostPause);
    window.removeEventListener('pagehide', dispose);
    stopHostMute();
    input.dispose();
    audio.dispose();
  }

  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('blur', onBlur);
  window.addEventListener('focus', onFocus);
  window.addEventListener('opengame-pause', onHostPause);
  window.addEventListener('pagehide', dispose, { once: true });
  try {
    stopHostMute = openGame.audio.onHostMute((muted) => audio.setHostMuted(muted)) ?? (() => {});
  } catch {
    // Standalone play does not have a host mute channel.
  }

  if (import.meta.env.MODE === 'testing') installTestHooks();
  resize();
  onFirstFrame();
  animationFrame = requestAnimationFrame(frame);
  return { dispose };

  function installTestHooks() {
    window.__rts = Object.freeze({
      startFloor(floor) { resetTestRoom(floor, 1); },
      startRoom(floor, room) { resetTestRoom(floor, room); },
      killAll() { game.enemies = []; game.projectiles = []; },
      killPlayer() { game.dead = true; game.player.hearts = 0; },
      godMode() { game.damageDisabled = true; },
      getState() {
        return {
          time: game.time,
          titleTime: game.titleTime,
          floor: game.floor,
          room: game.room,
          phase: game.phase,
          clearTimer: game.clearTimer,
          tutorialStep: game.tutorialStep,
          showHowTo: game.showHowTo,
          floorName: game.floorName,
          score: game.score,
          throws: game.throws,
          bestCombo: game.bestCombo,
          completedAt: game.completedAt,
          newBestTime: game.newBestTime,
          newBestScore: game.newBestScore,
          bests: { ...bests },
          kills: game.kills,
          combo: game.combo,
          hits: game.hits,
          reflectedHits: game.reflectedHits,
          dead: game.dead,
          deaths: game.deaths,
          paused,
          settings: { ...settings },
          pauseSelection,
          player: {
            x: game.player.x,
            y: game.player.y,
            hearts: game.player.hearts,
            aimX: game.player.aimX,
            aimY: game.player.aimY,
          },
          glaive: { mode: game.glaive.mode, x: game.glaive.x, y: game.glaive.y, bounces: game.glaive.bounceCount },
          enemies: game.enemies.map(({ id, type, x, y, health }) => ({ id, type, x, y, health })),
          projectiles: game.projectiles.map(({ id, x, y, reflected, ownerId }) => ({ id, x, y, reflected, ownerId })),
          upgrades: game.upgrades.slice(),
          upgradeOptions: game.upgradeOptions.map(({ id }) => id),
        };
      },
    });
  }

  function resetTestRoom(floor, room) {
    game = createGameState();
    game.floor = Math.max(1, Number(floor) || 1);
    game.room = Math.max(1, Number(room) || 1);
    loadEncounter(game);
    queuedGlaivePress = false;
    queuedDashPress = false;
  }

  function aimAtPointer(state, controls) {
    const gamepadAim = controls.gamepadAim;
    if (!settings.keyboardOnly && gamepadAim && Math.hypot(gamepadAim.x, gamepadAim.y) > 0.2) {
      controls.aimX = gamepadAim.x;
      controls.aimY = gamepadAim.y;
      pointerSeen = false;
      return;
    }

    lastPointer = controls.pointer;
    pointerSeen = controls.pointerSeen && !settings.keyboardOnly;
    if (settings.keyboardOnly) {
      aimAtNearestEnemy(state, controls);
      return;
    }
    if (!pointerSeen) {
      controls.aimX = state.player.aimX;
      controls.aimY = state.player.aimY;
      return;
    }

    const scale = Math.min(width / WORLD_WIDTH, height / WORLD_HEIGHT);
    const offsetX = (width - WORLD_WIDTH * scale) * 0.5;
    const offsetY = (height - WORLD_HEIGHT * scale) * 0.5;
    const cursorX = (controls.pointer.x - offsetX) / scale;
    const cursorY = (controls.pointer.y - offsetY) / scale;
    if (settings.aimAssist) {
      let target = null;
      let targetDistance = 78;
      for (const enemy of state.enemies) {
        if (!enemy.alive) continue;
        const distance = Math.hypot(enemy.x - cursorX, enemy.y - cursorY);
        if (distance >= targetDistance) continue;
        target = enemy;
        targetDistance = distance;
      }
      if (target) {
        controls.aimX = target.x - state.player.x;
        controls.aimY = target.y - state.player.y;
        return;
      }
    }
    controls.aimX = cursorX - state.player.x;
    controls.aimY = cursorY - state.player.y;
  }

  function aimAtNearestEnemy(state, controls) {
    let target = null;
    let targetDistance = Infinity;
    for (const enemy of state.enemies) {
      if (!enemy.alive) continue;
      const distance = Math.hypot(enemy.x - state.player.x, enemy.y - state.player.y);
      if (distance >= targetDistance) continue;
      target = enemy;
      targetDistance = distance;
    }
    if (!target) {
      controls.aimX = state.player.aimX;
      controls.aimY = state.player.aimY;
      return;
    }
    controls.aimX = target.x - state.player.x;
    controls.aimY = target.y - state.player.y;
  }
}

function loadSettings() {
  const defaults = { volume: 0.65, shake: true, aimAssist: false, keyboardOnly: false };
  try {
    const stored = JSON.parse(localStorage.getItem('rts-settings') ?? '{}');
    const saved = stored && typeof stored === 'object' ? stored : {};
    return {
      volume: Number.isFinite(saved.volume) ? Math.max(0, Math.min(1, saved.volume)) : defaults.volume,
      shake: typeof saved.shake === 'boolean' ? saved.shake : defaults.shake,
      aimAssist: typeof saved.aimAssist === 'boolean' ? saved.aimAssist : defaults.aimAssist,
      keyboardOnly: typeof saved.keyboardOnly === 'boolean' ? saved.keyboardOnly : defaults.keyboardOnly,
    };
  } catch {
    return defaults;
  }
}

function saveSettings(settings) {
  try {
    localStorage.setItem('rts-settings', JSON.stringify(settings));
  } catch {
    // Settings remain available for the current session when storage is unavailable.
  }
}

function loadBests() {
  try {
    const stored = JSON.parse(localStorage.getItem('rts-bests') ?? '{}');
    const saved = stored && typeof stored === 'object' ? stored : {};
    return {
      bestTime: Number.isFinite(saved.bestTime) && saved.bestTime >= 0 ? saved.bestTime : null,
      bestScore: Number.isSafeInteger(saved.bestScore) && saved.bestScore >= 0 ? saved.bestScore : null,
    };
  } catch {
    return { bestTime: null, bestScore: null };
  }
}

function saveBests(bests) {
  try {
    localStorage.setItem('rts-bests', JSON.stringify(bests));
  } catch {
    // Bests remain available for the current session when storage is unavailable.
  }
}

function interpolateGameState(state, alpha) {
  return {
    ...state,
    player: interpolateEntity(state.player, alpha),
    glaive: interpolateEntity(state.glaive, alpha),
    enemies: state.enemies.map((enemy) => interpolateEntity(enemy, alpha)),
    projectiles: state.projectiles.map((projectile) => interpolateEntity(projectile, alpha)),
  };
}

function interpolateEntity(entity, alpha) {
  const previousX = entity.previousX ?? entity.x;
  const previousY = entity.previousY ?? entity.y;
  return {
    ...entity,
    x: previousX + (entity.x - previousX) * alpha,
    y: previousY + (entity.y - previousY) * alpha,
  };
}

function playEvents(events, audio) {
  for (const event of events) {
    if (event.type === 'room-enter') audio.playTone({ frequency: 360, slideTo: 540, duration: 0.22, volume: 0.08 });
    else if (event.type === 'upgrade-room') audio.playTone({ frequency: 520, slideTo: 980, duration: 0.3, volume: 0.11 });
    else if (event.type === 'run-complete') audio.playTone({ frequency: 540, slideTo: 1200, duration: 0.6, volume: 0.16 });
    else if (event.type === 'vent-warning') audio.playTone({ frequency: 330, slideTo: 490, duration: 0.18, volume: 0.065, type: 'triangle' });
    else if (event.type === 'vent-burst') audio.playTone({ frequency: 170, slideTo: 82, duration: 0.24, volume: 0.09, type: 'sawtooth' });
    else if (event.type === 'wind-shift') audio.playTone({ frequency: 390, slideTo: 250, duration: 0.3, volume: 0.06, type: 'triangle' });
    else if (event.type === 'lightning-warning') audio.playTone({ frequency: 620, slideTo: 310, duration: 0.4, volume: 0.075, type: 'triangle' });
    else if (event.type === 'lightning-strike') audio.playTone({ frequency: 105, slideTo: 48, duration: 0.26, volume: 0.14, type: 'sawtooth' });
    else if (event.type === 'explosion') audio.playTone({ frequency: 110, slideTo: 42, duration: 0.3, volume: 0.16, type: 'sawtooth' });
    else if (event.type === 'shield-block') audio.playTone({ frequency: 240, slideTo: 135, duration: 0.09, volume: 0.08, type: 'square' });
    else if (event.type === 'stun') audio.playTone({ frequency: 160, slideTo: 380, duration: 0.18, volume: 0.1, type: 'triangle' });
    else if (event.type === 'split') audio.playTone({ frequency: 420, slideTo: 720, duration: 0.13, volume: 0.08, type: 'triangle' });
    else if (event.type === 'throw') audio.playTone({ frequency: 240, slideTo: 110, duration: 0.2, volume: 0.12 });
    else if (event.type === 'recall') audio.playTone({ frequency: 180, slideTo: 760, duration: 0.3, volume: 0.1 });
    else if (event.type === 'ricochet') audio.playTone({ frequency: 570 + event.bounce * 110, duration: 0.16, volume: 0.1, type: 'triangle' });
    else if (event.type === 'lodge') audio.playTone({ frequency: 300, slideTo: 180, duration: 0.16, volume: 0.12, type: 'triangle' });
    else if (event.type === 'reflect') audio.playTone({ frequency: 940, slideTo: 1500, duration: 0.12, volume: 0.11 });
    else if (event.type === 'catch') audio.playTone({ frequency: 660, slideTo: 1080, duration: 0.16, volume: 0.12 });
    else if (event.type === 'snatch') audio.playTone({ frequency: 760, slideTo: 1260, duration: 0.13, volume: 0.14 });
    else if (event.type === 'dash') audio.playTone({ frequency: 230, slideTo: 90, duration: 0.15, volume: 0.1 });
    else if (event.type === 'throw-hit' || event.type === 'recall-hit') audio.playTone({ frequency: event.type === 'recall-hit' ? 310 : 190, slideTo: 120, duration: 0.11, volume: 0.08 });
    else if (event.type === 'spit') audio.playTone({ frequency: 170, slideTo: 105, duration: 0.17, volume: 0.06 });
    else if (event.type === 'player-hit') audio.playTone({ frequency: 150, slideTo: 70, duration: 0.22, volume: 0.15, type: 'sawtooth' });
    else if (event.type === 'combo') audio.playTone({ frequency: 520 + event.combo * 80, slideTo: 1250, duration: 0.34, volume: 0.15 });
  }
}
