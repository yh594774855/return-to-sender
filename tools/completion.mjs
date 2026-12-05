// Clear every authored encounter by stepping the production simulation.

import { createGameState, loadEncounter, stepGame } from '../src/simulation.js';

const EXPECTED_ENCOUNTERS = new Set([
  '1:1', '1:2', '1:3',
  '2:1', '2:2', '2:3', '2:4',
  '3:1', '3:2', '3:3',
  '4:1', '4:2', '4:3', '4:4',
  '5:1', '5:2', '5:3', '5:4',
]);

const normalRun = runNormalDifficulty();
console.log(`Normal-difficulty bot cleared the route in ${normalRun.time.toFixed(1)} simulated seconds with ${normalRun.hearts} hearts remaining.`);
if (normalRun.throws < 1) throw new Error('Normal-difficulty run did not record any glaive throws.');

verifyRunClock();
verifyTutorialEvents();

const state = createGameState();
state.damageDisabled = true;

verifyFloorGimmicks();

const encounters = new Set();
let throws = 0;
let completed = false;

for (let tick = 0; tick < 100_000; tick += 1) {
  const controls = {
    moveX: 0,
    moveY: 0,
    aimX: state.player.aimX,
    aimY: state.player.aimY,
    glaivePressed: false,
    glaiveHeld: false,
    dashPressed: false,
    confirmPressed: state.phase === 'title',
    helpPressed: false,
    upgradeChoice: state.phase === 'upgrade' ? 1 : 0,
  };

  if (state.phase === 'combat' && state.enemies.length > 0) {
    const target = nearestEnemy(state);
    const directionX = target.x - state.player.x;
    const directionY = target.y - state.player.y;
    const distance = Math.hypot(directionX, directionY);

    controls.aimX = directionX;
    controls.aimY = directionY;
    if (distance < 115) {
      controls.moveX = distance > 0 ? -directionX / distance : 0;
      controls.moveY = distance > 0 ? -directionY / distance : 0;
    }

    if (state.glaive.mode === 'held') {
      controls.glaivePressed = true;
    } else if (state.glaive.mode === 'lodged') {
      controls.glaivePressed = true;
    } else if (state.glaive.mode === 'outbound' && glaivePassedEnemy(state)) {
      controls.glaivePressed = true;
    }
  }

  encounters.add(`${state.floor}:${state.room}`);
  const events = stepGame(state, controls, 1 / 120);
  throws += events.filter((event) => event.type === 'throw').length;

  if (state.dead) throw new Error(`Courier died at floor ${state.floor}, room ${state.room}.`);
  if (state.phase === 'ending') {
    completed = true;
    break;
  }
}

if (!completed) {
  throw new Error(`Route did not end. Last state was floor ${state.floor}, room ${state.room}, ${state.phase}.`);
}

const missing = [...EXPECTED_ENCOUNTERS].filter((encounter) => !encounters.has(encounter));
if (missing.length > 0) throw new Error(`Route skipped encounters: ${missing.join(', ')}.`);
if (throws !== state.throws) throw new Error(`Run throw stat mismatch: recorded ${state.throws}, observed ${throws}.`);
if (state.completedAt !== state.time) throw new Error('Ending time did not capture the completed run time.');

console.log(`Simulation bot cleared all ${encounters.size} encounters in ${state.time.toFixed(1)} simulated seconds with ${throws} throws.`);

function runNormalDifficulty() {
  const game = createGameState();
  for (let tick = 0; tick < 150_000; tick += 1) {
    const controls = neutralControls();
    controls.confirmPressed = game.phase === 'title';
    controls.upgradeChoice = game.phase === 'upgrade' ? 1 : 0;

    if (game.phase === 'combat' && game.enemies.length > 0) {
      const target = nearestEnemy(game);
      const directionX = target.x - game.player.x;
      const directionY = target.y - game.player.y;
      const distance = Math.hypot(directionX, directionY);
      controls.aimX = directionX;
      controls.aimY = directionY;
      if (distance < 115) {
        controls.moveX = distance > 0 ? -directionX / distance : 0;
        controls.moveY = distance > 0 ? -directionY / distance : 0;
      }

      if (game.glaive.mode === 'held') controls.glaivePressed = true;
      else if (game.glaive.mode === 'lodged') controls.glaivePressed = true;
      else if (game.glaive.mode === 'outbound' && glaivePassedEnemy(game)) controls.glaivePressed = true;

      const rangedOrBoss = ['spitter', 'turret', 'franking', 'postmaster'].includes(target.type);
      if (rangedOrBoss && distance < 185 && game.player.dashCooldown <= 0) {
        controls.dashPressed = true;
      }
      if (rangedOrBoss && distance < 145) {
        controls.moveX = game.player.x < target.x ? -1 : 1;
        controls.moveY = game.player.y < target.y ? -1 : 1;
      }
    }

    stepGame(game, controls, 1 / 120);
    if (game.dead) {
      throw new Error(`Normal-difficulty route died at floor ${game.floor}, room ${game.room}.`);
    }
    if (game.phase === 'ending') {
      return { time: game.time, hearts: game.player.hearts, throws: game.throws };
    }
  }

  throw new Error('Normal-difficulty route did not reach the ending.');
}

function verifyRunClock() {
  const game = createGameState();
  const controls = neutralControls();
  for (let tick = 0; tick < 240; tick += 1) stepGame(game, controls, 1 / 120);
  if (game.time !== 0 || Math.abs(game.titleTime - 2) > 1e-9) {
    throw new Error(`Title idle time leaked into run stats: ${game.time}, ${game.titleTime}.`);
  }
  stepGame(game, { ...controls, confirmPressed: true }, 1 / 120);
  if (game.time !== 0) throw new Error('Starting a run counted title-screen time.');
  stepGame(game, controls, 1 / 120);
  if (Math.abs(game.time - 1 / 120) > 1e-9) throw new Error('Run clock did not start with gameplay.');
}

function verifyFloorGimmicks() {
  const controls = neutralControls();
  const tubes = createGameState();
  tubes.floor = 2;
  loadEncounter(tubes);
  tubes.environment.ventIndex = 1;
  tubes.environment.ventTimer = 0;
  tubes.glaive.mode = 'lodged';
  tubes.glaive.x = 200;
  tubes.glaive.y = 168;
  const ventWarning = stepGame(tubes, controls, 1 / 120);
  if (!ventWarning.some((event) => event.type === 'vent-warning')) {
    throw new Error('Tube vents did not telegraph their burst.');
  }

  let ventBurst = false;
  for (let tick = 0; tick < 120 && !ventBurst; tick += 1) {
    const events = stepGame(tubes, controls, 1 / 120);
    ventBurst = events.some((event) => event.type === 'vent-burst');
  }
  if (!ventBurst || tubes.glaive.x >= 200) {
    throw new Error('Tube vent burst did not push the lodged glaive.');
  }

  const depot = createGameState();
  depot.floor = 4;
  loadEncounter(depot);
  depot.player.y = 280;
  stepGame(depot, controls, 1 / 120);
  if (depot.player.x <= 500) throw new Error('Conveyor lane did not move the courier.');

  const storm = createGameState();
  storm.floor = 5;
  loadEncounter(storm);
  storm.environment.windTimer = 0;
  storm.environment.lightningTimer = 0;
  const windEvents = stepGame(storm, controls, 1 / 120);
  if (storm.player.x >= 500 || !windEvents.some((event) => event.type === 'wind-shift')) {
    throw new Error('Storm wind did not shift and move the courier.');
  }
  if (!windEvents.some((event) => event.type === 'lightning-warning')) {
    throw new Error('Lightning strike did not telegraph.');
  }

  let lightningStrike = false;
  for (let tick = 0; tick < 120 && !lightningStrike; tick += 1) {
    const events = stepGame(storm, controls, 1 / 120);
    lightningStrike = events.some((event) => event.type === 'lightning-strike');
  }
  if (!lightningStrike) throw new Error('Telegraphed lightning did not strike.');
}

function verifyTutorialEvents() {
  const tutorial = createGameState();
  const controls = neutralControls();
  stepGame(tutorial, { ...controls, confirmPressed: true }, 1 / 120);

  const emitted = new Set();
  const advanceUntil = (eventType, action) => {
    let events = [];
    for (let tick = 0; tick < 90 && !emitted.has(eventType); tick += 1) {
      events = stepGame(tutorial, action(tick), 1 / 120);
      if (events.some((event) => event.type === eventType)) emitted.add(eventType);
    }
    if (!emitted.has(eventType)) throw new Error(`Tutorial event was not emitted: ${eventType}.`);
  };

  advanceUntil('throw', () => ({ ...controls, glaivePressed: true }));
  advanceUntil('recall', () => ({ ...controls, glaivePressed: true }));
  tutorial.glaive.mode = 'returning';
  tutorial.glaive.x = tutorial.player.x + 35;
  tutorial.glaive.y = tutorial.player.y;
  tutorial.glaive.hitEnemies.clear();
  tutorial.enemies = tutorial.enemies.slice(0, 1);
  tutorial.enemies[0].x = tutorial.player.x + 18;
  tutorial.enemies[0].y = tutorial.player.y;
  tutorial.enemies[0].health = 4;
  tutorial.enemies[0].maxHealth = 4;
  advanceUntil('recall-hit', () => controls);

  tutorial.glaive.mode = 'lodged';
  tutorial.glaive.x = tutorial.player.x + 34;
  tutorial.glaive.y = tutorial.player.y;
  advanceUntil('snatch', () => ({ ...controls, moveX: 1, dashPressed: true }));

  const shooter = tutorial.enemies[0];
  tutorial.glaive.mode = 'outbound';
  tutorial.glaive.x = tutorial.player.x - 80;
  tutorial.glaive.y = tutorial.player.y - 70;
  tutorial.glaive.vx = 600;
  tutorial.glaive.vy = 0;
  tutorial.projectiles = [{
    id: tutorial.nextEntityId++,
    x: tutorial.glaive.x + 2,
    y: tutorial.glaive.y,
    previousX: tutorial.glaive.x + 2,
    previousY: tutorial.glaive.y,
    vx: 0,
    vy: 0,
    radius: 5,
    ownerId: shooter.id,
    reflected: false,
    color: '#d87b69',
    alive: true,
  }];
  advanceUntil('reflect', () => controls);

  if (tutorial.tutorialStep !== 5) throw new Error(`Tutorial stopped at step ${tutorial.tutorialStep}.`);
  const skippedTutorial = createGameState();
  stepGame(skippedTutorial, { ...controls, confirmPressed: true }, 1 / 120);
  stepGame(skippedTutorial, { ...controls, helpPressed: true }, 1 / 120);
  if (skippedTutorial.tutorialStep !== 5) throw new Error('H did not skip the floor-one tutorial.');
  console.log('Tutorial emitted throw, recall, recall-hit, snatch, and reflect in sequence.');
}

function neutralControls() {
  return {
    moveX: 0,
    moveY: 0,
    aimX: 1,
    aimY: 0,
    glaivePressed: false,
    glaiveHeld: false,
    dashPressed: false,
    confirmPressed: false,
    helpPressed: false,
    upgradeChoice: 0,
  };
}

function nearestEnemy(game) {
  return game.enemies.reduce((nearest, enemy) => {
    const distance = Math.hypot(enemy.x - game.player.x, enemy.y - game.player.y);
    const nearestDistance = Math.hypot(nearest.x - game.player.x, nearest.y - game.player.y);
    return distance < nearestDistance ? enemy : nearest;
  }, game.enemies[0]);
}

function glaivePassedEnemy(game) {
  return game.enemies.some((enemy) => {
    const distance = Math.hypot(enemy.x - game.glaive.x, enemy.y - game.glaive.y);
    if (distance > enemy.radius + game.glaive.radius + 10) return false;
    const beyondEnemy = (game.glaive.x - enemy.x) * (enemy.x - game.player.x)
      + (game.glaive.y - enemy.y) * (enemy.y - game.player.y);
    return beyondEnemy > 0;
  });
}
