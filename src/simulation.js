import { FLOOR_UPGRADES, FLOORS, TUTORIAL_PROMPTS, UPGRADES } from './content.js';

const ARENA = Object.freeze({ left: 48, right: 952, top: 74, bottom: 586 });
const MAX_PARTICLES = 320;
const MAX_DECALS = 90;

export function createGameState() {
  const state = {
    floor: 1,
    room: 1,
    phase: 'combat',
    tutorialStep: 0,
    showHowTo: false,
    time: 0,
    titleTime: 0,
    score: 0,
    throws: 0,
    newBestTime: false,
    newBestScore: false,
    combo: 0,
    bestCombo: 0,
    comboTimer: 0,
    hits: 0,
    reflectedHits: 0,
    kills: 0,
    deaths: 0,
    clearTimer: 0,
    upgradeOptions: [],
    upgrades: [],
    upgradeEffects: {},
    damageDisabled: false,
    dead: false,
    nextEntityId: 1,
    randomSeed: 0x6d2b79f5,
    hitstop: 0,
    shake: { time: 0, strength: 0 },
    environment: createEnvironment(1),
    player: {
      x: 500,
      y: 378,
      previousX: 500,
      previousY: 378,
      vx: 0,
      vy: 0,
      radius: 17,
      speed: 270,
      accel: 2500,
      decel: 3300,
      aimX: 1,
      aimY: 0,
      dashX: 0,
      dashY: 0,
      dashTime: 0,
      dashCooldown: 0,
      invulnerable: 0,
      hurtCooldown: 0,
      hearts: 5,
      maxHearts: 5,
      hurtFlash: 0,
      moving: false,
      dashHits: new Set(),
    },
    glaive: {
      mode: 'held',
      x: 500,
      y: 378,
      previousX: 500,
      previousY: 378,
      vx: 0,
      vy: 0,
      angle: 0,
      spin: 0,
      radius: 11,
      bounceCount: 0,
      maxBounces: 2,
      throwSpeed: 800,
      recallDamageBonus: 0,
      catchRadiusBonus: 0,
      splitRecall: false,
      inkTrail: false,
      recallSpeed: 0,
      recallDistance: 0,
      tripKills: 0,
      holdTime: 0,
      travelled: 0,
      trail: [],
      hitEnemies: new Set(),
      hitProjectiles: new Set(),
    },
    enemies: [],
    projectiles: [],
    particles: [],
    decals: [],
  };

  loadEncounter(state);
  state.phase = 'title';
  return state;
}

export function stepGame(state, controls, delta) {
  if (state.dead || state.phase === 'ending') return [];
  if (state.phase === 'title') {
    state.titleTime += delta;
    if (controls.helpPressed) state.showHowTo = !state.showHowTo;
    if (controls.confirmPressed || controls.glaivePressed) state.phase = 'combat';
    return [];
  }
  if (state.phase === 'upgrade') {
    if (controls.upgradeChoice) chooseUpgrade(state, controls.upgradeChoice - 1);
    return [];
  }
  if (controls.helpPressed && isTutorialRoom(state)) state.tutorialStep = TUTORIAL_PROMPTS.length;
  const events = [];
  state.time += delta;
  updateTimers(state, delta);
  state.player.previousX = state.player.x;
  state.player.previousY = state.player.y;
  state.glaive.previousX = state.glaive.x;
  state.glaive.previousY = state.glaive.y;
  for (const enemy of state.enemies) {
    enemy.previousX = enemy.x;
    enemy.previousY = enemy.y;
  }

  const aim = normalize(controls.aimX, controls.aimY, state.player.aimX, state.player.aimY);
  state.player.aimX = aim.x;
  state.player.aimY = aim.y;

  const oldPlayer = { x: state.player.x, y: state.player.y };
  updatePlayer(state, controls, delta, events);
  updateEnemies(state, delta, events);
  moveProjectiles(state, oldPlayer, delta, events);
  updateGlaive(state, controls, delta, events);
  advanceTutorial(state, events);
  updateFloorGimmicks(state, delta, events);
  updateParticles(state, delta);
  updateShake(state, delta);
  state.enemies = state.enemies.filter((enemy) => enemy.alive);
  state.projectiles = state.projectiles.filter((projectile) => projectile.alive);
  if (state.phase === 'combat') {
    state.clearTimer = state.enemies.length === 0 ? state.clearTimer + delta : 0;
    if (state.clearTimer >= 0.8) finishEncounter(state, events);
  }
  return events;
}

function advanceTutorial(state, events) {
  if (!isTutorialRoom(state) || state.tutorialStep >= TUTORIAL_PROMPTS.length) return;
  const prompt = TUTORIAL_PROMPTS[state.tutorialStep];
  if (events.some((event) => event.type === prompt.event)) state.tutorialStep += 1;
}

function isTutorialRoom(state) {
  return state.floor === 1 && state.room === 1;
}

export function loadEncounter(state) {
  if (!state.environment || state.environment.floor !== state.floor) {
    state.environment = createEnvironment(state.floor);
  }
  const floor = FLOORS[state.floor - 1];
  if (!floor) return;
  state.floorName = floor.name;
  state.roomCount = floor.rooms.length + Number(Boolean(floor.boss));
  state.isBoss = Boolean(floor.boss && state.room > floor.rooms.length);
  state.phase = 'combat';
  state.clearTimer = 0;
  state.enemies = [];
  state.projectiles = [];
  if (floor.boss && state.room > floor.rooms.length) {
    const [type, x, y, health] = floor.boss;
    addEnemy(state, type, x, y, { health, radius: 34, speed: 65 });
    return;
  }
  const room = floor.rooms[state.room - 1] ?? floor.rooms[0];
  for (const [type, x, y] of room) addEnemy(state, type, x, y);
}

export function restartCurrentRoom(state) {
  state.deaths += 1;
  state.dead = false;
  state.phase = 'combat';
  state.player.x = 500;
  state.player.y = 378;
  state.player.previousX = 500;
  state.player.previousY = 378;
  state.player.vx = 0;
  state.player.vy = 0;
  state.player.hearts = state.player.maxHearts;
  state.player.invulnerable = 0.7;
  state.player.hurtCooldown = 0;
  state.player.dashTime = 0;
  state.player.dashCooldown = 0;
  state.environment = createEnvironment(state.floor);
  state.glaive.mode = 'held';
  state.glaive.x = 523;
  state.glaive.y = 378;
  state.glaive.previousX = 523;
  state.glaive.previousY = 378;
  state.glaive.vx = 0;
  state.glaive.vy = 0;
  state.glaive.bounceCount = 0;
  state.glaive.recallDistance = 0;
  state.glaive.tripKills = 0;
  state.glaive.holdTime = 0;
  state.glaive.recallSpeed = 0;
  state.glaive.hitEnemies.clear();
  state.glaive.hitProjectiles.clear();
  state.glaive.trail = [];
  state.particles = [];
  state.projectiles = [];
  loadEncounter(state);
  return state;
}

function createEnvironment(floor) {
  return {
    floor,
    ventIndex: 1,
    ventTimer: 1.7,
    ventTelegraph: 0,
    ventBurst: 0,
    windDirection: 1,
    windTimer: 3.2,
    lightningIndex: -1,
    lightningTimer: 2.7,
    lightningTelegraph: 0,
    lightningStrike: 0,
    lightningX: 0,
    lightningY: 0,
  };
}

function updateFloorGimmicks(state, delta, events) {
  if (state.floor === 2) updateTubeVents(state, delta, events);
  else if (state.floor === 4) moveWithConveyors(state, delta);
  else if (state.floor === 5) updateStorm(state, delta, events);
}

function updateTubeVents(state, delta, events) {
  const environment = state.environment;
  if (environment.ventTelegraph > 0) {
    environment.ventTelegraph = Math.max(0, environment.ventTelegraph - delta);
    if (environment.ventTelegraph === 0) {
      environment.ventBurst = 0.78;
      const [x, y] = ventPosition(environment.ventIndex);
      emit(events, 'vent-burst', { x, y, vent: environment.ventIndex });
    }
  } else if (environment.ventBurst > 0) {
    environment.ventBurst = Math.max(0, environment.ventBurst - delta);
  } else {
    environment.ventTimer -= delta;
    if (environment.ventTimer <= 0) {
      environment.ventIndex = (environment.ventIndex + 1) % 2;
      environment.ventTelegraph = 0.72;
      environment.ventTimer = 3.25;
      const [x, y] = ventPosition(environment.ventIndex);
      emit(events, 'vent-warning', { x, y, vent: environment.ventIndex });
    }
  }

  if (environment.ventBurst > 0) pushFromVent(state, delta, environment.ventIndex);
}

function ventPosition(index) {
  return index === 0 ? [250, 168] : [750, 472];
}

function pushFromVent(state, delta, index) {
  const [ventX, ventY] = ventPosition(index);
  const radius = 280;

  for (const entity of [state.player, ...state.enemies]) {
    if (!entity.alive && entity !== state.player) continue;
    const direction = normalize(entity.x - ventX, entity.y - ventY, 1, 0);
    const distance = Math.hypot(entity.x - ventX, entity.y - ventY);
    if (distance >= radius) continue;
    const strength = (1 - distance / radius) * 82 * delta;
    entity.x = clamp(entity.x + direction.x * strength, ARENA.left + entity.radius, ARENA.right - entity.radius);
    entity.y = clamp(entity.y + direction.y * strength, ARENA.top + entity.radius, ARENA.bottom - entity.radius);
    entity.vx += direction.x * strength * 2.1;
    entity.vy += direction.y * strength * 2.1;
  }

  const glaive = state.glaive;
  if (glaive.mode === 'held') return;
  const direction = normalize(glaive.x - ventX, glaive.y - ventY, 1, 0);
  const distance = Math.hypot(glaive.x - ventX, glaive.y - ventY);
  if (distance >= radius) return;
  const strength = (1 - distance / radius) * 210 * delta;
  glaive.x = clamp(glaive.x + direction.x * strength, ARENA.left + glaive.radius, ARENA.right - glaive.radius);
  glaive.y = clamp(glaive.y + direction.y * strength, ARENA.top + glaive.radius, ARENA.bottom - glaive.radius);
  glaive.vx += direction.x * strength * 1.8;
  glaive.vy += direction.y * strength * 1.8;
}

function moveWithConveyors(state, delta) {
  const lanes = [
    { top: 248, bottom: 314, direction: 1 },
    { top: 386, bottom: 452, direction: -1 },
  ];
  const laneFor = (y) => lanes.find((lane) => y >= lane.top && y <= lane.bottom);
  const playerLane = laneFor(state.player.y);
  if (playerLane) {
    state.player.x = clamp(state.player.x + playerLane.direction * 74 * delta, ARENA.left + state.player.radius, ARENA.right - state.player.radius);
  }

  for (const enemy of state.enemies) {
    const lane = laneFor(enemy.y);
    if (!lane) continue;
    enemy.x = clamp(enemy.x + lane.direction * 62 * delta, ARENA.left + enemy.radius, ARENA.right - enemy.radius);
  }

  const glaive = state.glaive;
  if (glaive.mode !== 'held') {
    const lane = laneFor(glaive.y);
    if (lane) glaive.x = clamp(glaive.x + lane.direction * 92 * delta, ARENA.left + glaive.radius, ARENA.right - glaive.radius);
  }
}

function updateStorm(state, delta, events) {
  const environment = state.environment;
  environment.windTimer -= delta;
  if (environment.windTimer <= 0) {
    environment.windDirection *= -1;
    environment.windTimer = 3.6;
    emit(events, 'wind-shift', { direction: environment.windDirection });
  }

  const wind = environment.windDirection * 28 * delta;
  state.player.x = clamp(state.player.x + wind, ARENA.left + state.player.radius, ARENA.right - state.player.radius);
  for (const enemy of state.enemies) {
    enemy.x = clamp(enemy.x + wind * 1.25, ARENA.left + enemy.radius, ARENA.right - enemy.radius);
  }
  if (state.glaive.mode !== 'held') {
    const glaiveWind = environment.windDirection * (state.glaive.mode === 'lodged' ? 82 : 116) * delta;
    state.glaive.x = clamp(state.glaive.x + glaiveWind, ARENA.left + state.glaive.radius, ARENA.right - state.glaive.radius);
  }

  for (const projectile of state.projectiles) {
    projectile.vx += environment.windDirection * 26 * delta;
  }

  if (environment.lightningTelegraph > 0) {
    environment.lightningTelegraph = Math.max(0, environment.lightningTelegraph - delta);
    if (environment.lightningTelegraph === 0) strikeLightning(state, events);
  } else if (environment.lightningStrike > 0) {
    environment.lightningStrike = Math.max(0, environment.lightningStrike - delta);
  } else {
    environment.lightningTimer -= delta;
    if (environment.lightningTimer <= 0) warnLightning(state, events);
  }
}

function warnLightning(state, events) {
  const environment = state.environment;
  const strikeZones = [[300, 230], [760, 400], [500, 500], [220, 480], [740, 190]];
  environment.lightningIndex = (environment.lightningIndex + 1) % strikeZones.length;
  [environment.lightningX, environment.lightningY] = strikeZones[environment.lightningIndex];
  environment.lightningTelegraph = 0.92;
  environment.lightningTimer = 4.35;
  emit(events, 'lightning-warning', { x: environment.lightningX, y: environment.lightningY });
}

function strikeLightning(state, events) {
  const environment = state.environment;
  const { lightningX: x, lightningY: y } = environment;
  const radius = 62;
  environment.lightningStrike = 0.18;
  addParticles(state, x, y, '#f6d790', 26, 300);
  addDecal(state, x, y, '#d5c18e', 8, 28);
  if (Math.hypot(state.player.x - x, state.player.y - y) < radius + state.player.radius) {
    hurtPlayer(state, events, x, y);
  }
  for (const enemy of state.enemies) {
    if (!enemy.alive || Math.hypot(enemy.x - x, enemy.y - y) >= radius + enemy.radius) continue;
    damageEnemy(state, enemy, 2, Math.sign(enemy.x - x), Math.sign(enemy.y - y), events, 'lightning');
  }
  emit(events, 'lightning-strike', { x, y });
  kickShake(state, 0.32, 8);
}

function finishEncounter(state, events) {
  const floor = FLOORS[state.floor - 1];
  const encounterCount = floor.rooms.length + Number(Boolean(floor.boss));
  if (state.room < encounterCount) {
    state.room += 1;
    loadEncounter(state);
    emit(events, 'room-enter', { floor: state.floor, room: state.room });
    return;
  }

  if (state.floor === FLOORS.length) {
    state.phase = 'ending';
    state.completedAt = state.time;
    emit(events, 'run-complete', { score: state.score, deaths: state.deaths });
    return;
  }

  state.phase = 'upgrade';
  state.clearTimer = 0;
  state.projectiles = [];
  state.glaive.mode = 'held';
  state.glaive.x = state.player.x + state.player.aimX * 23;
  state.glaive.y = state.player.y + state.player.aimY * 23;
  state.glaive.vx = 0;
  state.glaive.vy = 0;
  state.glaive.recallSpeed = 0;
  state.glaive.trail = [];
  state.upgradeOptions = FLOOR_UPGRADES[state.floor - 1].map((id) => ({ id, ...UPGRADES[id] }));
  state.player.hearts = Math.min(state.player.maxHearts, state.player.hearts + 1);
  emit(events, 'upgrade-room', { floor: state.floor });
}

function chooseUpgrade(state, index) {
  const choice = state.upgradeOptions[index];
  if (!choice) return;
  state.upgrades.push(choice.id);
  state.upgradeEffects[choice.id] = (state.upgradeEffects[choice.id] ?? 0) + 1;
  if (choice.id === 'extraRicochet') state.glaive.maxBounces += 1;
  else if (choice.id === 'quickHands') state.glaive.throwSpeed += 150;
  else if (choice.id === 'secondWind') {
    state.player.maxHearts += 1;
    state.player.hearts = Math.min(state.player.maxHearts, state.player.hearts + 1);
  } else if (choice.id === 'heavyRecall') state.glaive.recallDamageBonus += 0.65;
  else if (choice.id === 'magnetCatch') state.glaive.catchRadiusBonus += 32;
  else if (choice.id === 'splitRecall') state.glaive.splitRecall = true;
  else if (choice.id === 'inkTrail') state.glaive.inkTrail = true;

  state.floor += 1;
  state.room = 1;
  loadEncounter(state);
}

export function createEnemy(state, type, x, y, options = {}) {
  return addEnemy(state, type, x, y, options);
}

export function spawnProjectile(state, x, y, velocityX, velocityY, ownerId, options = {}) {
  const projectile = {
    id: state.nextEntityId++,
    x,
    y,
    previousX: x,
    previousY: y,
    vx: velocityX,
    vy: velocityY,
    radius: options.radius ?? 7,
    damage: options.damage ?? 1,
    ownerId,
    reflected: false,
    alive: true,
    color: options.color ?? '#8393bf',
  };
  state.projectiles.push(projectile);
  return projectile;
}

export function damageEnemy(state, enemy, damage, directionX, directionY, events, source) {
  if (!enemy.alive) return false;
  enemy.health -= damage;
  enemy.flash = 0.11;
  enemy.vx += directionX * (source === 'recall' ? 210 : 125);
  enemy.vy += directionY * (source === 'recall' ? 210 : 125);
  state.hits += 1;
  addDecal(state, enemy.x, enemy.y, source === 'recall' ? '#e8a267' : '#b2c5d6', 4, 8);
  emit(events, source === 'recall' ? 'recall-hit' : 'throw-hit', { x: enemy.x, y: enemy.y });
  addParticles(state, enemy.x, enemy.y, source === 'recall' ? '#f2d8a5' : '#c9d8e5', 6, 150);
  kickShake(state, source === 'recall' ? 0.17 : 0.1, 4.5);

  if (enemy.health <= 0) {
    enemy.alive = false;
    state.kills += 1;
    state.score += enemy.type === 'paperling' ? 100
      : enemy.type === 'franking' || enemy.type === 'waxKnight' || enemy.type === 'postmaster' ? 1200 : 180;
    addDecal(state, enemy.x, enemy.y, '#182235', 10, 22);
    const isBoss = enemy.type === 'franking' || enemy.type === 'waxKnight' || enemy.type === 'postmaster';
    addParticles(state, enemy.x, enemy.y, enemy.type === 'spitter' ? '#d25e54' : '#e8dfc9', 16, isBoss ? 300 : 250);
    emit(events, 'enemy-down', { x: enemy.x, y: enemy.y, source });
    if (source === 'recall') state.glaive.tripKills += 1;
    if (enemy.type === 'splitter') {
      addEnemy(state, 'paperling', enemy.x - 13, enemy.y - 9, { radius: 11, speed: 122 });
      addEnemy(state, 'paperling', enemy.x + 13, enemy.y + 9, { radius: 11, speed: 122 });
      emit(events, 'split', { x: enemy.x, y: enemy.y });
    }
    state.hitstop = Math.max(state.hitstop, source === 'recall' ? 0.065 : 0.045);
    kickShake(state, 0.25, 7);
    return true;
  }

  state.hitstop = Math.max(state.hitstop, 0.035);
  return false;
}

function addEnemy(state, type, x, y, options = {}) {
  const defaultHealth = type === 'paperling' ? 1
    : type === 'franking' || type === 'waxKnight' || type === 'postmaster' ? 16
      : type === 'splitter' || type === 'clerk' ? 3 : 2;
  const enemy = {
    id: state.nextEntityId++,
    type,
    x,
    y,
    previousX: x,
    previousY: y,
    vx: 0,
    vy: 0,
    radius: options.radius ?? (type === 'paperling' ? 15 : type === 'franking' || type === 'waxKnight' || type === 'postmaster' ? 34 : 20),
    health: options.health ?? defaultHealth,
    maxHealth: options.health ?? defaultHealth,
    speed: options.speed ?? (type === 'paperling' ? 95 : 0),
    cooldown: options.cooldown ?? 0.6 + random(state) * 0.7,
    telegraph: type === 'stampede' ? 0.7 : type === 'turret' ? 0.55 : 0,
    chargeTime: 0,
    stunned: 0,
    fuse: 0,
    phase: 0,
    shielded: type === 'clerk',
    flash: 0,
    alive: true,
    angle: 0,
  };
  state.enemies.push(enemy);
  return enemy;
}

function updateTimers(state, delta) {
  state.comboTimer = Math.max(0, state.comboTimer - delta);
  const player = state.player;
  player.dashCooldown = Math.max(0, player.dashCooldown - delta);
  player.invulnerable = Math.max(0, player.invulnerable - delta);
  player.hurtCooldown = Math.max(0, player.hurtCooldown - delta);
  player.hurtFlash = Math.max(0, player.hurtFlash - delta);
  for (const enemy of state.enemies) {
    enemy.flash = Math.max(0, enemy.flash - delta);
  }
  for (const particle of state.particles) particle.life -= delta;
  for (const decal of state.decals) decal.life -= delta;
  state.particles = state.particles.filter((particle) => particle.life > 0);
  state.decals = state.decals.filter((decal) => decal.life > 0);
}

function updatePlayer(state, controls, delta, events) {
  const player = state.player;
  const movementLength = Math.hypot(controls.moveX, controls.moveY);
  const moveX = movementLength > 1 ? controls.moveX / movementLength : controls.moveX;
  const moveY = movementLength > 1 ? controls.moveY / movementLength : controls.moveY;
  const oldX = player.x;
  const oldY = player.y;

  if (controls.dashPressed && player.dashCooldown <= 0) {
    const dashDirection = normalize(moveX, moveY, player.aimX, player.aimY);
    player.dashX = dashDirection.x;
    player.dashY = dashDirection.y;
    player.dashTime = 0.155;
    player.dashCooldown = 0.76;
    player.invulnerable = Math.max(player.invulnerable, 0.21);
    player.vx = player.dashX * 870;
    player.vy = player.dashY * 870;
    player.dashHits.clear();
    emit(events, 'dash', { x: player.x, y: player.y });
    kickShake(state, 0.14, 3.4);
    addParticles(state, player.x, player.y, '#e7caa0', 8, 100);
  }

  if (player.dashTime > 0) {
    player.dashTime = Math.max(0, player.dashTime - delta);
    player.vx = player.dashX * 870;
    player.vy = player.dashY * 870;
  } else {
    const targetX = moveX * player.speed;
    const targetY = moveY * player.speed;
    const acceleration = movementLength > 0.001 ? player.accel : player.decel;
    player.vx = approach(player.vx, targetX, acceleration * delta);
    player.vy = approach(player.vy, targetY, acceleration * delta);
  }

  player.x = clamp(player.x + player.vx * delta, ARENA.left + player.radius, ARENA.right - player.radius);
  player.y = clamp(player.y + player.vy * delta, ARENA.top + player.radius, ARENA.bottom - player.radius);
  player.moving = Math.hypot(player.vx, player.vy) > 14;

  if (player.dashTime > 0 && state.glaive.mode === 'lodged') {
    const distance = distanceToSegment(state.glaive.x, state.glaive.y, oldX, oldY, player.x, player.y);
    if (distance < player.radius + state.glaive.radius + 10) catchGlaive(state, events, 'snatch');
  }

  if (player.dashTime > 0 && state.upgradeEffects.dashEcho) {
    for (const enemy of state.enemies) {
      if (!enemy.alive || player.dashHits.has(enemy.id)) continue;
      if (distanceToSegment(enemy.x, enemy.y, oldX, oldY, player.x, player.y) >= enemy.radius + 12) continue;
      player.dashHits.add(enemy.id);
      damageEnemy(state, enemy, 1, player.dashX, player.dashY, events, 'dash');
    }
  }

  for (const enemy of state.enemies) {
    if (!enemy.alive || player.invulnerable > 0 || player.hurtCooldown > 0) continue;
    if (Math.hypot(enemy.x - player.x, enemy.y - player.y) < enemy.radius + player.radius) {
      hurtPlayer(state, events, enemy.x, enemy.y);
      break;
    }
  }
}

function updateEnemies(state, delta, events) {
  const player = state.player;
  for (const enemy of state.enemies) {
    if (!enemy.alive) continue;
    if (enemy.type === 'paperling') {
      const direction = normalize(player.x - enemy.x, player.y - enemy.y, 0, 0);
      enemy.angle = Math.atan2(direction.y, direction.x);
      enemy.vx = approach(enemy.vx, direction.x * enemy.speed, 410 * delta);
      enemy.vy = approach(enemy.vy, direction.y * enemy.speed, 410 * delta);
      enemy.x += enemy.vx * delta;
      enemy.y += enemy.vy * delta;
    } else if (enemy.type === 'spitter') {
      const direction = normalize(player.x - enemy.x, player.y - enemy.y, 0, 1);
      enemy.angle = Math.atan2(direction.y, direction.x);
      if (enemy.telegraph > 0) {
        enemy.telegraph = Math.max(0, enemy.telegraph - delta);
        if (enemy.telegraph === 0) {
          const speed = 215;
          spawnProjectile(state, enemy.x, enemy.y, direction.x * speed, direction.y * speed, enemy.id);
          emit(events, 'spit', { x: enemy.x, y: enemy.y });
        }
      } else {
        enemy.cooldown -= delta;
        if (enemy.cooldown <= 0) {
          enemy.telegraph = 0.52;
          enemy.cooldown = 1.55 + random(state) * 0.4;
        }
      }
    } else if (enemy.type === 'stampede') {
      updateStampede(state, enemy, delta, events);
    } else if (enemy.type === 'clerk' || enemy.type === 'splitter' || enemy.type === 'bomber') {
      const speed = enemy.type === 'bomber' ? 70 : enemy.type === 'clerk' ? 52 : 78;
      const direction = normalize(player.x - enemy.x, player.y - enemy.y, 0, 1);
      enemy.angle = Math.atan2(direction.y, direction.x);
      enemy.vx = approach(enemy.vx, direction.x * speed, 320 * delta);
      enemy.vy = approach(enemy.vy, direction.y * speed, 320 * delta);
      if (enemy.type === 'bomber') updateBomber(state, enemy, delta, events);
    } else if (enemy.type === 'turret') {
      enemy.telegraph -= delta;
      if (enemy.telegraph <= 0) {
        enemy.telegraph = 1.45;
        for (let index = 0; index < 8; index += 1) {
          const angle = Math.PI * 2 * index / 8;
          spawnProjectile(state, enemy.x, enemy.y, Math.cos(angle) * 155, Math.sin(angle) * 155, enemy.id, { radius: 6 });
        }
        emit(events, 'spit', { x: enemy.x, y: enemy.y });
      }
    } else if (enemy.type === 'franking' || enemy.type === 'waxKnight' || enemy.type === 'postmaster') {
      updateBoss(state, enemy, delta, events);
    }

    if (enemy.chargeTime <= 0) {
      enemy.vx *= Math.exp(-3.7 * delta);
      enemy.vy *= Math.exp(-3.7 * delta);
    }
    enemy.x = clamp(enemy.x, ARENA.left + enemy.radius, ARENA.right - enemy.radius);
    enemy.y = clamp(enemy.y, ARENA.top + enemy.radius, ARENA.bottom - enemy.radius);
  }
}

function updateStampede(state, enemy, delta, events) {
  if (enemy.stunned > 0) {
    enemy.stunned = Math.max(0, enemy.stunned - delta);
    return;
  }
  if (enemy.chargeTime > 0) {
    enemy.chargeTime -= delta;
    enemy.x += enemy.vx * delta;
    enemy.y += enemy.vy * delta;
    if (enemy.x <= ARENA.left + enemy.radius || enemy.x >= ARENA.right - enemy.radius
      || enemy.y <= ARENA.top + enemy.radius || enemy.y >= ARENA.bottom - enemy.radius) {
      enemy.x = clamp(enemy.x, ARENA.left + enemy.radius, ARENA.right - enemy.radius);
      enemy.y = clamp(enemy.y, ARENA.top + enemy.radius, ARENA.bottom - enemy.radius);
      enemy.vx = 0;
      enemy.vy = 0;
      enemy.chargeTime = 0;
      enemy.stunned = 0.75;
      emit(events, 'stun', { x: enemy.x, y: enemy.y });
    }
    return;
  }
  enemy.telegraph = Math.max(0, enemy.telegraph - delta);
  if (enemy.telegraph === 0) {
    const direction = normalize(state.player.x - enemy.x, state.player.y - enemy.y, 1, 0);
    enemy.angle = Math.atan2(direction.y, direction.x);
    enemy.vx = direction.x * 420;
    enemy.vy = direction.y * 420;
    enemy.chargeTime = 0.8;
    enemy.telegraph = 2.1;
  }
}

function updateBomber(state, enemy, delta, events) {
  if (Math.hypot(state.player.x - enemy.x, state.player.y - enemy.y) < 155) enemy.fuse = Math.max(enemy.fuse, 0.75);
  if (enemy.fuse <= 0) return;
  enemy.fuse -= delta;
  enemy.telegraph = enemy.fuse;
  if (enemy.fuse > 0) return;
  enemy.alive = false;
  emit(events, 'explosion', { x: enemy.x, y: enemy.y });
  addParticles(state, enemy.x, enemy.y, '#dc795f', 32, 260);
  kickShake(state, 0.24, 7);
  if (Math.hypot(state.player.x - enemy.x, state.player.y - enemy.y) < 92) hurtPlayer(state, events, enemy.x, enemy.y);
  for (const target of state.enemies) {
    if (target === enemy || !target.alive || Math.hypot(target.x - enemy.x, target.y - enemy.y) >= 92) continue;
    damageEnemy(state, target, 2, Math.sign(target.x - enemy.x), Math.sign(target.y - enemy.y), events, 'explosion');
  }
}

function updateBoss(state, boss, delta, events) {
  const player = state.player;
  const direction = normalize(player.x - boss.x, player.y - boss.y, 0, 1);
  boss.angle = Math.atan2(direction.y, direction.x);
  boss.cooldown -= delta;
  if (boss.type === 'waxKnight' && boss.telegraph > 0) {
    boss.telegraph = Math.max(0, boss.telegraph - delta);
    if (boss.telegraph === 0) {
      boss.vx = direction.x * 390;
      boss.vy = direction.y * 390;
      boss.chargeTime = 0.55;
    }
  } else if (boss.chargeTime > 0) {
    boss.chargeTime -= delta;
    boss.x = clamp(boss.x + boss.vx * delta, ARENA.left + boss.radius, ARENA.right - boss.radius);
    boss.y = clamp(boss.y + boss.vy * delta, ARENA.top + boss.radius, ARENA.bottom - boss.radius);
    if (boss.chargeTime <= 0) {
      boss.vx = 0;
      boss.vy = 0;
      boss.stunned = 0.45;
    }
  } else if (boss.stunned > 0) {
    boss.stunned = Math.max(0, boss.stunned - delta);
  } else {
    const speed = boss.type === 'waxKnight' ? 38 : 48;
    boss.vx = approach(boss.vx, direction.x * speed, 210 * delta);
    boss.vy = approach(boss.vy, direction.y * speed, 210 * delta);
    if (boss.cooldown <= 0) {
      boss.cooldown = boss.type === 'postmaster' ? 1.05 : 1.4;
      const count = boss.type === 'franking' ? 3 : boss.type === 'waxKnight' ? 5 : 7;
      const spread = boss.type === 'postmaster' ? 0.9 : 0.55;
      for (let index = 0; index < count; index += 1) {
        const offset = count === 1 ? 0 : (index / (count - 1) - 0.5) * spread;
        const angle = directionAngle(direction) + offset;
        const speedShot = boss.type === 'postmaster' ? 210 : 180;
        spawnProjectile(state, boss.x, boss.y, Math.cos(angle) * speedShot, Math.sin(angle) * speedShot, boss.id, { radius: 8, color: '#d87b69' });
      }
      if (boss.type === 'waxKnight') boss.telegraph = 0.62;
      if (boss.type === 'postmaster' && boss.health < boss.maxHealth * 0.5 && boss.phase === 0) {
        boss.phase = 1;
        addEnemy(state, 'paperling', boss.x - 55, boss.y + 35, { health: 2, speed: 112 });
        addEnemy(state, 'paperling', boss.x + 55, boss.y + 35, { health: 2, speed: 112 });
      }
    }
  }
}

function directionAngle(direction) {
  return Math.atan2(direction.y, direction.x);
}

function moveProjectiles(state, oldPlayer, delta, events) {
  for (const projectile of state.projectiles) {
    if (!projectile.alive) continue;
    projectile.previousX = projectile.x;
    projectile.previousY = projectile.y;
    projectile.x += projectile.vx * delta;
    projectile.y += projectile.vy * delta;

    if (projectile.reflected) {
      for (const enemy of state.enemies) {
        if (!enemy.alive || enemy.id === projectile.ownerId) continue;
        const hitDistance = distanceToSegment(enemy.x, enemy.y, projectile.previousX, projectile.previousY, projectile.x, projectile.y);
        if (hitDistance >= enemy.radius + projectile.radius) continue;
        damageEnemy(state, enemy, 1.15, Math.sign(projectile.vx), Math.sign(projectile.vy), events, 'reflect');
        state.reflectedHits += 1;
        if (state.upgradeEffects.postageDue && state.reflectedHits % 5 === 0) {
          state.player.hearts = Math.min(state.player.maxHearts, state.player.hearts + 1);
          emit(events, 'postage-paid', { x: state.player.x, y: state.player.y });
        }
        projectile.alive = false;
        emit(events, 'reflected-hit', { x: enemy.x, y: enemy.y });
        break;
      }
      continue;
    }

    const relativeStartX = projectile.previousX - oldPlayer.x;
    const relativeStartY = projectile.previousY - oldPlayer.y;
    const relativeEndX = projectile.x - state.player.x;
    const relativeEndY = projectile.y - state.player.y;
    const relativeDistance = distanceToSegment(0, 0, relativeStartX, relativeStartY, relativeEndX, relativeEndY);
    if (relativeDistance < state.player.radius + projectile.radius
      && state.player.invulnerable <= 0 && state.player.hurtCooldown <= 0) {
      hurtPlayer(state, events, projectile.x, projectile.y);
      projectile.alive = false;
    }
    if (projectile.x < ARENA.left - 18 || projectile.x > ARENA.right + 18
      || projectile.y < ARENA.top - 18 || projectile.y > ARENA.bottom + 18) projectile.alive = false;
  }
}

function updateGlaive(state, controls, delta, events) {
  const glaive = state.glaive;
  const player = state.player;
  glaive.spin += delta * (glaive.mode === 'returning' ? 26 : 17);

  if (glaive.mode === 'held') {
    glaive.x = player.x + player.aimX * 23;
    glaive.y = player.y + player.aimY * 23;
    glaive.angle = Math.atan2(player.aimY, player.aimX);
    if (controls.glaivePressed) throwGlaive(state, events);
    return;
  }

  if (controls.glaivePressed && glaive.mode !== 'returning') recallGlaive(state, events);
  if (glaive.mode === 'outbound' && controls.glaiveHeld) {
    glaive.holdTime += delta;
    if (glaive.holdTime > 0.21) recallGlaive(state, events);
  } else if (glaive.mode !== 'outbound') {
    glaive.holdTime = 0;
  }

  if (glaive.mode === 'outbound') moveOutboundGlaive(state, delta, events);
  else if (glaive.mode === 'returning') moveReturningGlaive(state, delta, events);
}

function throwGlaive(state, events) {
  const glaive = state.glaive;
  const player = state.player;
  if (glaive.mode !== 'held') return;
  state.throws += 1;
  glaive.mode = 'outbound';
  glaive.x = player.x + player.aimX * 20;
  glaive.y = player.y + player.aimY * 20;
  glaive.vx = player.aimX * glaive.throwSpeed;
  glaive.vy = player.aimY * glaive.throwSpeed;
  glaive.angle = Math.atan2(glaive.vy, glaive.vx);
  glaive.bounceCount = 0;
  glaive.travelled = 0;
  glaive.recallDistance = 0;
  glaive.tripKills = 0;
  glaive.holdTime = 0;
  glaive.hitEnemies.clear();
  glaive.hitProjectiles.clear();
  emit(events, 'throw', { x: glaive.x, y: glaive.y });
}

function recallGlaive(state, events) {
  const glaive = state.glaive;
  if (glaive.mode !== 'outbound' && glaive.mode !== 'lodged') return;
  glaive.mode = 'returning';
  glaive.recallSpeed = 320;
  glaive.recallDistance = 0;
  glaive.hitEnemies.clear();
  glaive.hitProjectiles.clear();
  emit(events, 'recall', { x: glaive.x, y: glaive.y });
}

function moveOutboundGlaive(state, delta, events) {
  const glaive = state.glaive;
  const previousX = glaive.x;
  const previousY = glaive.y;
  glaive.x += glaive.vx * delta;
  glaive.y += glaive.vy * delta;
  const distance = Math.hypot(glaive.x - previousX, glaive.y - previousY);
  glaive.travelled += distance;
  addTrailPoint(glaive, previousX, previousY, state.time);
  hitAlongGlaivePath(state, previousX, previousY, glaive.x, glaive.y, 'throw', events);
  reflectAlongGlaivePath(state, previousX, previousY, glaive.x, glaive.y, events);

  let collided = false;
  if (glaive.x < ARENA.left + glaive.radius || glaive.x > ARENA.right - glaive.radius) {
    glaive.vx *= -1;
    glaive.x = clamp(glaive.x, ARENA.left + glaive.radius, ARENA.right - glaive.radius);
    collided = true;
  }
  if (glaive.y < ARENA.top + glaive.radius || glaive.y > ARENA.bottom - glaive.radius) {
    glaive.vy *= -1;
    glaive.y = clamp(glaive.y, ARENA.top + glaive.radius, ARENA.bottom - glaive.radius);
    collided = true;
  }

  if (collided) {
    glaive.bounceCount += 1;
    if (glaive.bounceCount > glaive.maxBounces) {
      glaive.mode = 'lodged';
      glaive.vx = 0;
      glaive.vy = 0;
      emit(events, 'lodge', { x: glaive.x, y: glaive.y });
      addParticles(state, glaive.x, glaive.y, '#e6b378', 14, 180);
    } else {
      glaive.angle = Math.atan2(glaive.vy, glaive.vx);
      emit(events, 'ricochet', { x: glaive.x, y: glaive.y, bounce: glaive.bounceCount });
      addParticles(state, glaive.x, glaive.y, '#e6b378', 8, 190);
      kickShake(state, 0.12, 3 + glaive.bounceCount);
    }
  }
}

function moveReturningGlaive(state, delta, events) {
  const glaive = state.glaive;
  const player = state.player;
  const previousX = glaive.x;
  const previousY = glaive.y;
  const direction = normalize(player.x - glaive.x, player.y - glaive.y, -player.aimX, -player.aimY);
  glaive.recallSpeed = Math.min(1420, glaive.recallSpeed + 2500 * delta);
  glaive.vx = direction.x * glaive.recallSpeed;
  glaive.vy = direction.y * glaive.recallSpeed;
  glaive.x += glaive.vx * delta;
  glaive.y += glaive.vy * delta;
  glaive.angle = Math.atan2(glaive.vy, glaive.vx);
  const distance = Math.hypot(glaive.x - previousX, glaive.y - previousY);
  glaive.travelled += distance;
  glaive.recallDistance += distance;
  addTrailPoint(glaive, previousX, previousY, state.time);
  hitAlongGlaivePath(state, previousX, previousY, glaive.x, glaive.y, 'recall', events);
  reflectAlongGlaivePath(state, previousX, previousY, glaive.x, glaive.y, events);

  const catchDistance = player.radius + glaive.radius + 5 + glaive.catchRadiusBonus;
  if (Math.hypot(player.x - glaive.x, player.y - glaive.y) < catchDistance) catchGlaive(state, events, 'catch');
}

function hitAlongGlaivePath(state, startX, startY, endX, endY, source, events) {
  const glaive = state.glaive;
  for (const enemy of state.enemies) {
    if (!enemy.alive || glaive.hitEnemies.has(enemy.id)) continue;
    const direction = normalize(endX - startX, endY - startY, 1, 0);
    const reach = enemy.radius + glaive.radius + (source === 'recall' && glaive.splitRecall ? 14 : 0);
    if (distanceToSegment(enemy.x, enemy.y, startX, startY, endX, endY) > reach) continue;
    glaive.hitEnemies.add(enemy.id);
    if (enemy.shielded && !state.upgradeEffects.pierceShields) {
      const facingX = Math.cos(enemy.angle);
      const facingY = Math.sin(enemy.angle);
      if (direction.x * facingX + direction.y * facingY < -0.22) {
        emit(events, 'shield-block', { x: enemy.x, y: enemy.y });
        continue;
      }
    }
    const damage = source === 'recall'
      ? 1.45 + Math.min(0.8, glaive.recallDistance / 520) + glaive.recallDamageBonus + (glaive.inkTrail ? 0.35 : 0)
      : 1;
    damageEnemy(state, enemy, damage, direction.x, direction.y, events, source);
  }
}

function reflectAlongGlaivePath(state, startX, startY, endX, endY, events) {
  const glaive = state.glaive;
  for (const projectile of state.projectiles) {
    if (!projectile.alive || projectile.reflected || glaive.hitProjectiles.has(projectile.id)) continue;
    if (distanceToSegment(projectile.x, projectile.y, startX, startY, endX, endY) > projectile.radius + glaive.radius) continue;
    const shooter = state.enemies.find((enemy) => enemy.id === projectile.ownerId && enemy.alive);
    const direction = normalize((shooter?.x ?? startX) - projectile.x, (shooter?.y ?? startY) - projectile.y, -projectile.vx, -projectile.vy);
    const speed = Math.max(260, Math.hypot(projectile.vx, projectile.vy) * 2);
    projectile.vx = direction.x * speed;
    projectile.vy = direction.y * speed;
    projectile.ownerId = -1;
    projectile.reflected = true;
    projectile.color = '#ffd187';
    glaive.hitProjectiles.add(projectile.id);
    emit(events, 'reflect', { x: projectile.x, y: projectile.y });
    addParticles(state, projectile.x, projectile.y, '#ffd187', 10, 200);
    kickShake(state, 0.13, 3.5);
  }
}

function catchGlaive(state, events, kind) {
  const glaive = state.glaive;
  glaive.mode = 'held';
  glaive.x = state.player.x + state.player.aimX * 23;
  glaive.y = state.player.y + state.player.aimY * 23;
  glaive.vx = 0;
  glaive.vy = 0;
  glaive.holdTime = 0;
  glaive.recallSpeed = 0;
  addParticles(state, state.player.x, state.player.y, '#ffe5ae', 20, 230);
  emit(events, kind === 'snatch' ? 'snatch' : 'catch', { x: state.player.x, y: state.player.y, kills: glaive.tripKills });
  kickShake(state, 0.2, kind === 'snatch' ? 5 : 3.5);

  if (kind === 'catch' && glaive.tripKills >= 2) {
    state.combo = Math.max(2, state.combo + 1);
    state.bestCombo = Math.max(state.bestCombo, state.combo);
    state.comboTimer = 1.4;
    state.score += 75 * state.combo;
    emit(events, 'combo', { x: state.player.x, y: state.player.y, combo: state.combo });
    addParticles(state, state.player.x, state.player.y, '#e6aa54', 34, 270);
    state.hitstop = Math.max(state.hitstop, 0.085);
    kickShake(state, 0.38, 8 + state.combo);
  } else if (kind === 'catch') {
    state.combo = 0;
  }
  glaive.tripKills = 0;
}

function hurtPlayer(state, events, sourceX, sourceY) {
  const player = state.player;
  if (state.damageDisabled || player.invulnerable > 0 || player.hurtCooldown > 0) return;
  player.hearts = Math.max(0, player.hearts - 1);
  player.hurtCooldown = 0.9;
  player.invulnerable = 0.82;
  player.hurtFlash = 0.2;
  const direction = normalize(player.x - sourceX, player.y - sourceY, 1, 0);
  player.vx += direction.x * 190;
  player.vy += direction.y * 190;
  emit(events, 'player-hit', { x: player.x, y: player.y });
  addParticles(state, player.x, player.y, '#d95d55', 14, 170);
  kickShake(state, 0.3, 8);
  state.hitstop = Math.max(state.hitstop, 0.055);
  if (player.hearts <= 0) {
    state.dead = true;
    emit(events, 'player-down', { x: player.x, y: player.y });
  }
}

function updateParticles(state, delta) {
  for (const particle of state.particles) {
    particle.x += particle.vx * delta;
    particle.y += particle.vy * delta;
    particle.vx *= Math.exp(-2.2 * delta);
    particle.vy *= Math.exp(-2.2 * delta);
    particle.rotation += particle.spin * delta;
  }
}

function updateShake(state, delta) {
  state.shake.time = Math.max(0, state.shake.time - delta);
  if (state.shake.time <= 0) state.shake.strength = 0;
  else state.shake.strength *= Math.exp(-4.5 * delta);
}

function addTrailPoint(glaive, x, y, time) {
  glaive.trail.push({ x, y, time });
  while (glaive.trail.length > 18 || time - glaive.trail[0].time > 0.19) glaive.trail.shift();
}

function addParticles(state, x, y, color, count, speed) {
  const particleCount = Math.min(count, Math.max(0, MAX_PARTICLES - state.particles.length));
  for (let index = 0; index < particleCount; index += 1) {
    const angle = random(state) * Math.PI * 2;
    const velocity = speed * (0.28 + random(state) * 0.72);
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity,
      life: 0.26 + random(state) * 0.42,
      maxLife: 0.68,
      size: 1.4 + random(state) * 3.8,
      spin: (random(state) - 0.5) * 13,
      rotation: random(state) * Math.PI * 2,
      color,
    });
  }
}

function addDecal(state, x, y, color, minimum, maximum) {
  if (state.decals.length >= MAX_DECALS) state.decals.shift();
  const radius = minimum + random(state) * (maximum - minimum);
  state.decals.push({ x, y, radius, color, life: 90, maxLife: 90 });
}

function kickShake(state, duration, strength) {
  state.shake.time = Math.max(state.shake.time, duration);
  state.shake.strength = Math.max(state.shake.strength, strength);
}

function emit(events, type, detail = {}) {
  events.push({ type, ...detail });
}

function random(state) {
  let value = state.randomSeed;
  value ^= value << 13;
  value ^= value >>> 17;
  value ^= value << 5;
  state.randomSeed = value >>> 0;
  return state.randomSeed / 0x100000000;
}

function normalize(x, y, fallbackX, fallbackY) {
  const length = Math.hypot(x, y);
  if (length > 0.001) return { x: x / length, y: y / length };
  const fallbackLength = Math.hypot(fallbackX, fallbackY);
  if (fallbackLength > 0.001) return { x: fallbackX / fallbackLength, y: fallbackY / fallbackLength };
  return { x: 1, y: 0 };
}

function distanceToSegment(pointX, pointY, startX, startY, endX, endY) {
  const lineX = endX - startX;
  const lineY = endY - startY;
  const lengthSquared = lineX * lineX + lineY * lineY;
  if (lengthSquared === 0) return Math.hypot(pointX - startX, pointY - startY);
  const projection = clamp(((pointX - startX) * lineX + (pointY - startY) * lineY) / lengthSquared, 0, 1);
  const closestX = startX + lineX * projection;
  const closestY = startY + lineY * projection;
  return Math.hypot(pointX - closestX, pointY - closestY);
}

function approach(value, target, amount) {
  if (value < target) return Math.min(value + amount, target);
  if (value > target) return Math.max(value - amount, target);
  return value;
}

function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
}
