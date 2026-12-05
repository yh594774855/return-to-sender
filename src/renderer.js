import { FLOORS, TUTORIAL_PROMPTS } from './content.js';

const WORLD_WIDTH = 1000;
const WORLD_HEIGHT = 640;
const DARKNESS_SCALE = 0.25;

const FLOOR_STYLES = [
  { skyTop: '#111d2a', skyBottom: '#080e18', wall: '#2b3945', wallInner: '#3a302b', floorTop: '#243241', floorMid: '#1b2a38', floorBottom: '#162331', trim: 'rgba(239, 194, 136, 0.28)', tileLight: 'rgba(190, 171, 139, 0.035)', tileDark: 'rgba(2, 8, 15, 0.035)', tileLine: 'rgba(206, 191, 166, 0.045)' },
  { skyTop: '#1c1b23', skyBottom: '#090e16', wall: '#4b4035', wallInner: '#39302b', floorTop: '#343238', floorMid: '#272a30', floorBottom: '#1d232a', trim: 'rgba(231, 185, 116, 0.38)', tileLight: 'rgba(218, 175, 105, 0.035)', tileDark: 'rgba(2, 8, 15, 0.045)', tileLine: 'rgba(220, 175, 105, 0.08)' },
  { skyTop: '#171827', skyBottom: '#080a13', wall: '#313147', wallInner: '#28283b', floorTop: '#25283b', floorMid: '#1a1e30', floorBottom: '#111625', trim: 'rgba(168, 157, 204, 0.27)', tileLight: 'rgba(170, 164, 206, 0.026)', tileDark: 'rgba(1, 4, 12, 0.07)', tileLine: 'rgba(148, 140, 178, 0.055)' },
  { skyTop: '#17212a', skyBottom: '#0b1119', wall: '#41494a', wallInner: '#363a3b', floorTop: '#343d40', floorMid: '#293237', floorBottom: '#20272c', trim: 'rgba(222, 169, 111, 0.34)', tileLight: 'rgba(230, 199, 156, 0.035)', tileDark: 'rgba(2, 8, 15, 0.045)', tileLine: 'rgba(220, 196, 160, 0.065)' },
  { skyTop: '#10232e', skyBottom: '#070e17', wall: '#2d4652', wallInner: '#203642', floorTop: '#1d3846', floorMid: '#152c39', floorBottom: '#0e202b', trim: 'rgba(126, 190, 202, 0.32)', tileLight: 'rgba(151, 201, 205, 0.03)', tileDark: 'rgba(2, 8, 15, 0.055)', tileLine: 'rgba(126, 190, 202, 0.05)' },
];

export function createRenderer() {
  const roomCanvases = FLOOR_STYLES.map((_, index) => {
    const canvas = document.createElement('canvas');
    canvas.width = WORLD_WIDTH;
    canvas.height = WORLD_HEIGHT;
    const roomContext = canvas.getContext('2d');
    if (!roomContext) throw new Error('The mailroom could not be drawn.');
    drawRoomBackdrop(roomContext, index + 1);
    return canvas;
  });
  const dressingCanvases = FLOORS.map((floor, floorIndex) => Array.from(
    { length: floor.rooms.length + Number(Boolean(floor.boss)) },
    (_, roomIndex) => createRoomDressingCanvas(floorIndex + 1, roomIndex + 1),
  ));

  const darknessCanvas = document.createElement('canvas');
  darknessCanvas.width = WORLD_WIDTH * DARKNESS_SCALE;
  darknessCanvas.height = WORLD_HEIGHT * DARKNESS_SCALE;
  const darknessContext = darknessCanvas.getContext('2d');
  if (!darknessContext) throw new Error('The archive lanterns could not be drawn.');
  darknessContext.setTransform(DARKNESS_SCALE, 0, 0, DARKNESS_SCALE, 0, 0);

  const glow = createGlowSprite();

  return function render(context, width, height, state, options = {}) {
    context.clearRect(0, 0, width, height);
    context.fillStyle = '#070c14';
    context.fillRect(0, 0, width, height);

    const scale = Math.min(width / WORLD_WIDTH, height / WORLD_HEIGHT);
    const offsetX = (width - WORLD_WIDTH * scale) * 0.5;
    const offsetY = (height - WORLD_HEIGHT * scale) * 0.5;
    const shakeStrength = options.settings?.shake === false ? 0 : state.shake.strength;
    const shakeX = Math.sin(state.time * 87) * shakeStrength;
    const shakeY = Math.cos(state.time * 109) * shakeStrength * 0.72;

    context.save();
    context.translate(offsetX, offsetY);
    context.scale(scale, scale);
    context.translate(shakeX, shakeY);
    context.drawImage(roomCanvases[state.floor - 1] ?? roomCanvases[0], 0, 0);
    const roomDressing = dressingCanvases[state.floor - 1]?.[state.room - 1];
    if (roomDressing) context.drawImage(roomDressing, 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    drawFloorMotion(context, state);
    drawFloorHazards(context, state);
    if (state.phase === 'combat' && state.floor === 1 && state.room === 1 && state.tutorialStep < TUTORIAL_PROMPTS.length) {
      const fade = state.enemies.length === 0 ? Math.max(0, 1 - state.clearTimer / 0.24) : 1;
      if (fade > 0) drawTutorialInk(context, state.tutorialStep, state.time, fade);
    }
    if (state.phase === 'title') {
      context.restore();
      drawTitle(context, width, height, state.titleTime, state.showHowTo, options.bests);
      return;
    }
    if (state.phase === 'combat' && (state.enemies.length > 0 || state.clearTimer > 0)) {
      const openProgress = state.enemies.length === 0 ? Math.min(1, state.clearTimer / 0.8) : 0;
      drawDoorSeals(context, openProgress);
      if (state.enemies.length === 0) drawRoomClear(context, state.clearTimer);
    }
    drawDecals(context, state.decals);
    drawTelegraphs(context, state.enemies, state.time);
    drawEnemies(context, state.enemies, state.time);
    drawProjectiles(context, glow, state.projectiles);
    drawPlayer(context, state.player, state.time);
    drawGlaive(context, state.glaive, glow);
    drawParticles(context, state.particles);
    if (state.floor === 3) drawArchiveDarkness(context, darknessContext, darknessCanvas, state);
    context.restore();

    drawHud(context, width, height, state, options);
    if (options.userPaused) drawPauseMenu(context, width, height, options.settings, options.pauseSelection);
    else if (options.paused) drawVeil(context, width, height, 'SHIFT PAUSED', 'Press Esc or P to resume');
    if (state.dead) drawVeil(context, width, height, 'DELIVERY FAILED', 'Press Enter to restart this room');
    if (state.phase === 'upgrade') drawUpgradePicker(context, width, height, state.upgradeOptions);
    if (state.phase === 'ending') drawEnding(context, width, height, state);
  };
}

function drawTutorialInk(context, step, time, fade) {
  const prompt = TUTORIAL_PROMPTS[step];
  if (!prompt) return;

  context.save();
  context.translate(500, 124);
  context.rotate(-0.025 + Math.sin(time * 0.8) * 0.003);
  context.textAlign = 'center';
  context.globalAlpha = 0.8 * fade;
  context.strokeStyle = 'rgba(166, 75, 61, 0.58)';
  context.lineWidth = 1.5;
  context.beginPath();
  context.ellipse(0, 0, 190, 35, 0, 0.12, Math.PI * 1.92);
  context.stroke();
  context.beginPath();
  context.moveTo(-142, 24);
  context.quadraticCurveTo(-22, 29, 132, 23);
  context.stroke();
  context.fillStyle = '#b76250';
  context.font = '600 9px ui-monospace, SFMono-Regular, Menlo, monospace';
  context.letterSpacing = '0.2em';
  context.fillText(`SORTING HALL  /  ${String(step + 1).padStart(2, '0')}`, 0, -18);
  context.letterSpacing = '0.06em';
  context.font = 'italic 600 18px "Segoe Print", "Bradley Hand", cursive';
  context.fillText(prompt.action, 0, 3);
  context.font = 'italic 500 13px "Segoe Print", "Bradley Hand", cursive';
  context.fillText(prompt.instruction, 0, 20);
  context.textAlign = 'right';
  context.globalAlpha = 0.62;
  context.font = '600 8px ui-monospace, SFMono-Regular, Menlo, monospace';
  context.letterSpacing = '0.08em';
  context.fillText('H  SKIP', 187, 39);
  context.restore();
}

function drawRoomClear(context, clearTimer) {
  const progress = Math.min(1, clearTimer / 0.8);
  const alpha = Math.sin(progress * Math.PI) * 0.9;
  if (alpha <= 0.01) return;
  context.save();
  context.globalAlpha = alpha;
  context.translate(500, 320 - progress * 12);
  context.strokeStyle = 'rgba(232, 178, 115, 0.56)';
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(-143, 0);
  context.lineTo(-112, 0);
  context.moveTo(112, 0);
  context.lineTo(143, 0);
  context.stroke();
  context.textAlign = 'center';
  context.fillStyle = '#f2d29c';
  context.font = '600 22px Georgia, serif';
  context.fillText('ROOM CLEARED', 0, 5);
  context.fillStyle = 'rgba(238, 218, 184, 0.8)';
  context.font = '600 8px ui-monospace, SFMono-Regular, Menlo, monospace';
  context.letterSpacing = '0.18em';
  context.fillText('MAIL SORTED', 0, 24);
  context.restore();
}

function drawDoorSeals(context, openProgress) {
  const travel = Math.min(1, openProgress) * 34;
  const alpha = 0.68 * (1 - Math.min(1, openProgress) * 0.35);
  context.fillStyle = `rgba(182, 63, 57, ${alpha})`;
  context.fillRect(462, 52, 38 - travel, 8);
  context.fillRect(500 + travel, 52, 38 - travel, 8);
  context.fillRect(462, 582, 38 - travel, 8);
  context.fillRect(500 + travel, 582, 38 - travel, 8);
  context.fillRect(28, 346, 8, 34 - travel);
  context.fillRect(28, 380 + travel, 8, 34 - travel);
  context.fillRect(964, 346, 8, 34 - travel);
  context.fillRect(964, 380 + travel, 8, 34 - travel);
}

function drawTitle(context, width, height, time, showHowTo, bests = {}) {
  context.save();
  const veil = context.createLinearGradient(0, 0, width, height);
  veil.addColorStop(0, 'rgba(4, 8, 14, 0.83)');
  veil.addColorStop(0.58, 'rgba(4, 8, 14, 0.58)');
  veil.addColorStop(1, 'rgba(4, 8, 14, 0.84)');
  context.fillStyle = veil;
  context.fillRect(0, 0, width, height);

  const left = Math.max(32, width * 0.09);
  const stampRadius = Math.min(width, height) * 0.145;
  const stampX = width * 0.79;
  const stampY = height * 0.43;
  const textWidth = Math.max(180, stampX - stampRadius - left - 30);
  let titleSize = Math.max(34, Math.min(74, width * 0.072));
  context.textAlign = 'left';
  context.fillStyle = '#d99a60';
  context.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  context.letterSpacing = '0.22em';
  context.fillText('THE NIGHT SHIFT', left + 3, height * 0.2);
  context.letterSpacing = '0';
  context.fillStyle = '#f3e5c7';
  context.font = `700 ${titleSize}px Georgia, 'Times New Roman', serif`;
  const headlineWidth = Math.max(context.measureText('RETURN TO').width, context.measureText('SENDER').width);
  if (headlineWidth > textWidth) {
    titleSize *= textWidth / headlineWidth;
    context.font = `700 ${titleSize}px Georgia, 'Times New Roman', serif`;
  }
  context.fillText('RETURN TO', left, height * 0.34);
  context.fillText('SENDER', left, height * 0.34 + titleSize * 0.92);
  context.fillStyle = 'rgba(231, 224, 207, 0.78)';
  const taglineSize = Math.max(13, Math.min(17, width * 0.017));
  context.font = `500 ${taglineSize}px ui-sans-serif, system-ui, sans-serif`;
  wrapText(
    context,
    'One enchanted letter-opener. Every letter comes back around.',
    left + 2,
    height * 0.34 + titleSize * 1.36,
    textWidth,
    taglineSize * 1.4,
  );

  context.fillStyle = 'rgba(229, 179, 115, 0.8)';
  context.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  context.letterSpacing = '0.06em';
  const bestTime = Number.isFinite(bests.bestTime) ? formatTime(bests.bestTime) : '--:--';
  const bestScore = Number.isFinite(bests.bestScore) ? String(bests.bestScore).padStart(6, '0') : '------';
  context.fillText(`PERSONAL BEST   TIME ${bestTime}   SCORE ${bestScore}`, left + 2, height * 0.67);

  context.fillStyle = `rgba(245, 195, 135, ${0.75 + Math.sin(time * 2.2) * 0.12})`;
  context.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
  context.letterSpacing = '0.12em';
  context.fillText('PRESS ENTER OR CLICK TO BEGIN', left + 2, height * 0.77);
  context.letterSpacing = '0';
  context.fillStyle = 'rgba(231, 224, 207, 0.64)';
  context.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
  context.fillText('H  HOW TO PLAY', left + 2, height * 0.83);
  drawPostmark(context, stampX, stampY, stampRadius, time);

  if (showHowTo) drawHowTo(context, width, height);
  context.restore();
}

function drawPostmark(context, x, y, radius, time) {
  context.save();
  context.translate(x, y);
  context.rotate(Math.sin(time * 0.4) * 0.04 - 0.12);
  context.strokeStyle = 'rgba(227, 167, 106, 0.72)';
  context.lineWidth = 2;
  context.beginPath();
  context.arc(0, 0, radius, 0, Math.PI * 2);
  context.stroke();
  context.beginPath();
  context.arc(0, 0, radius * 0.82, 0, Math.PI * 2);
  context.stroke();
  context.fillStyle = 'rgba(231, 186, 131, 0.82)';
  context.textAlign = 'center';
  context.font = `600 ${Math.max(11, radius * 0.19)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  context.fillText('RETURN', 0, -radius * 0.1);
  context.fillText('TO SENDER', 0, radius * 0.18);
  context.restore();
}

function drawHowTo(context, width, height) {
  context.fillStyle = 'rgba(3, 7, 12, 0.88)';
  context.fillRect(0, 0, width, height);
  const cardWidth = Math.min(650, width - 44);
  const cardHeight = Math.min(410, height - 52);
  const left = (width - cardWidth) / 2;
  const top = (height - cardHeight) / 2;
  context.fillStyle = '#172332';
  context.fillRect(left, top, cardWidth, cardHeight);
  context.strokeStyle = 'rgba(232, 177, 112, 0.62)';
  context.lineWidth = 1.4;
  context.strokeRect(left + 0.5, top + 0.5, cardWidth - 1, cardHeight - 1);
  context.textAlign = 'left';
  context.fillStyle = '#f2e3c7';
  context.font = '600 28px Georgia, serif';
  context.fillText('How to play', left + 34, top + 52);
  const rows = [
    ['MOVE', 'WASD or arrow keys'],
    ['AIM', 'Move the mouse toward your target'],
    ['THROW / RECALL', 'Left click or J. Press again or hold to recall'],
    ['DASH', 'Right click, Space, or Shift. Dash through a lodged glaive to snatch it'],
    ['RETURN TO SENDER', 'The glaive reflects enemy shots. Line up the return path for combos.'],
  ];
  let rowY = top + 103;
  for (const [label, detail] of rows) {
    context.fillStyle = '#dda56c';
    context.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    context.fillText(label, left + 36, rowY);
    context.fillStyle = 'rgba(238, 229, 212, 0.84)';
    context.font = '13px ui-sans-serif, system-ui, sans-serif';
    wrapText(context, detail, left + 36, rowY + 23, cardWidth - 72, 18, 'left');
    rowY += 54;
  }
  context.fillStyle = '#dda56c';
  context.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  context.fillText('H TO CLOSE  ·  ENTER OR CLICK TO START', left + 36, top + cardHeight - 25);
}

function drawPauseMenu(context, width, height, settings, selected) {
  context.save();
  context.fillStyle = 'rgba(4, 8, 14, 0.84)';
  context.fillRect(0, 0, width, height);
  const cardWidth = Math.min(520, width - 40);
  const cardHeight = 420;
  const left = (width - cardWidth) / 2;
  const top = (height - cardHeight) / 2;
  context.fillStyle = '#172332';
  context.fillRect(left, top, cardWidth, cardHeight);
  context.strokeStyle = 'rgba(232, 177, 112, 0.62)';
  context.lineWidth = 1.4;
  context.strokeRect(left + 0.5, top + 0.5, cardWidth - 1, cardHeight - 1);
  context.textAlign = 'left';
  context.fillStyle = '#f2e3c7';
  context.font = '600 28px Georgia, serif';
  context.fillText('Shift paused', left + 32, top + 48);

  const rows = [
    ['MASTER VOLUME', `${Math.round(settings.volume * 100)}%`],
    ['SCREEN SHAKE', settings.shake ? 'ON' : 'OFF'],
    ['AIM ASSIST', settings.aimAssist ? 'ON' : 'OFF'],
    ['KEYBOARD ONLY', settings.keyboardOnly ? 'ON' : 'OFF'],
    ['RESUME SHIFT', 'ENTER'],
  ];
  rows.forEach(([label, value], index) => {
    const rowY = top + 94 + index * 52;
    const active = selected === index;
    context.fillStyle = active ? 'rgba(221, 156, 92, 0.17)' : 'transparent';
    context.fillRect(left + 22, rowY - 24, cardWidth - 44, 42);
    context.fillStyle = active ? '#e5ae72' : 'rgba(236, 226, 208, 0.72)';
    context.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    context.fillText(`${active ? '›' : ' '}  ${label}`, left + 36, rowY);
    context.textAlign = 'right';
    context.fillStyle = '#f1e3c9';
    context.fillText(value, left + cardWidth - 36, rowY);
    context.textAlign = 'left';
    if (index === 0) {
      const trackX = left + cardWidth - 112;
      context.fillStyle = 'rgba(3, 7, 12, 0.72)';
      context.fillRect(trackX, rowY + 9, 76, 5);
      context.fillStyle = '#df9f63';
      context.fillRect(trackX, rowY + 9, 76 * settings.volume, 5);
    }
  });
  context.textAlign = 'center';
  context.fillStyle = 'rgba(235, 226, 208, 0.65)';
  context.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
  context.fillText('↑ ↓ SELECT  ·  ← → VOLUME  ·  ENTER CHANGE  ·  ESC RESUME', width / 2, top + cardHeight - 20);
  context.restore();
}

function drawRoomBackdrop(context, floorNumber) {
  const style = FLOOR_STYLES[floorNumber - 1];
  const background = context.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
  background.addColorStop(0, style.skyTop);
  background.addColorStop(1, style.skyBottom);
  context.fillStyle = background;
  context.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  context.fillStyle = style.wall;
  context.fillRect(26, 51, WORLD_WIDTH - 52, WORLD_HEIGHT - 76);
  context.fillStyle = style.wallInner;
  context.fillRect(32, 58, WORLD_WIDTH - 64, WORLD_HEIGHT - 90);

  const floor = context.createLinearGradient(0, 74, 0, 590);
  floor.addColorStop(0, style.floorTop);
  floor.addColorStop(0.55, style.floorMid);
  floor.addColorStop(1, style.floorBottom);
  context.fillStyle = floor;
  context.fillRect(48, 74, 904, 512);

  for (let row = 0; row < 12; row += 1) {
    for (let column = 0; column < 21; column += 1) {
      const x = 50 + column * 43;
      const y = 76 + row * 42;
      const shade = (row * 7 + column * 11) % 5;
      context.fillStyle = shade === 0 ? style.tileLight : style.tileDark;
      context.fillRect(x, y, 42, 41);
      context.strokeStyle = style.tileLine;
      context.lineWidth = 1;
      context.strokeRect(x + 0.5, y + 0.5, 41, 40);
    }
  }

  if (floorNumber === 1) {
    drawShelf(context, 62, 92, 114, 26);
    drawShelf(context, 824, 92, 114, 26);
    drawShelf(context, 63, 535, 116, 28);
    drawShelf(context, 821, 535, 116, 28);
    drawMailSack(context, 210, 113, 20);
    drawMailSack(context, 790, 540, 18);
  } else if (floorNumber === 2) drawPneumaticTubes(context);
  else if (floorNumber === 3) drawArchiveShelves(context);
  else if (floorNumber === 4) drawConveyorBelts(context);
  else drawRooftop(context);

  drawDoor(context, WORLD_WIDTH / 2, 58, false);
  drawDoor(context, WORLD_WIDTH / 2, 588, true);
  drawDoor(context, 32, WORLD_HEIGHT / 2, true, true);
  drawDoor(context, 968, WORLD_HEIGHT / 2, false, true);

  context.strokeStyle = style.trim;
  context.lineWidth = 2;
  context.strokeRect(42, 68, 916, 524);

  const vignette = context.createRadialGradient(500, 315, 150, 500, 315, 570);
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(3, 7, 13, 0.5)');
  context.fillStyle = vignette;
  context.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
}

function createRoomDressingCanvas(floor, room) {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD_WIDTH / 2;
  canvas.height = WORLD_HEIGHT / 2;
  const context = canvas.getContext('2d');
  context.scale(0.5, 0.5);
  drawRoomDressing(context, floor, room);
  return canvas;
}

function drawRoomDressing(context, floor, room) {
  const placements = [
    [134, 148], [864, 148], [138, 506], [860, 504],
    [356, 132], [645, 532], [392, 526], [612, 143],
    [180, 316], [820, 318], [324, 555], [678, 104],
  ];
  const offset = (floor * 3 + room * 5) % placements.length;
  context.save();
  context.globalAlpha = 0.78;
  for (let index = 0; index < 10; index += 1) {
    const [x, y] = placements[(index + offset) % placements.length];
    const kind = (floor + room + index) % 4;
    const rotation = ((floor * 3 + room + index * 2) % 7 - 3) * 0.08;
    if (kind === 0) drawParcelStack(context, x, y, rotation);
    else if (kind === 1) drawScatteredLetters(context, x, y, rotation);
    else if (kind === 2) drawMailSack(context, x, y, 14 + (index % 2) * 2);
    else drawPostmark(context, x, y, 13 + index % 3, rotation * 0.5);
  }
  context.restore();
}

function drawParcelStack(context, x, y, rotation) {
  context.save();
  context.translate(x, y);
  context.rotate(rotation);
  context.fillStyle = 'rgba(4, 7, 11, 0.38)';
  context.beginPath();
  context.ellipse(0, 9, 27, 11, 0, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#534235';
  context.strokeStyle = 'rgba(210, 169, 116, 0.36)';
  context.lineWidth = 1.5;
  context.fillRect(-24, -10, 29, 20);
  context.strokeRect(-23.5, -9.5, 28, 19);
  context.fillStyle = '#6b523a';
  context.fillRect(-4, -18, 27, 18);
  context.strokeRect(-3.5, -17.5, 26, 17);
  context.strokeStyle = 'rgba(223, 190, 142, 0.32)';
  context.beginPath();
  context.moveTo(-12, -10);
  context.lineTo(-12, 9);
  context.moveTo(8, -18);
  context.lineTo(8, -1);
  context.stroke();
  context.restore();
}

function drawScatteredLetters(context, x, y, rotation) {
  context.save();
  context.translate(x, y);
  context.rotate(rotation);
  context.fillStyle = 'rgba(4, 7, 11, 0.35)';
  context.beginPath();
  context.ellipse(0, 7, 24, 9, 0, 0, Math.PI * 2);
  context.fill();
  for (const [offsetX, offsetY, angle] of [[-7, 1, -0.18], [8, -3, 0.16]]) {
    context.save();
    context.translate(offsetX, offsetY);
    context.rotate(angle);
    context.fillStyle = '#9b8d72';
    context.strokeStyle = 'rgba(231, 211, 174, 0.34)';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(-13, -8);
    context.lineTo(12, -8);
    context.lineTo(13, 7);
    context.lineTo(-12, 8);
    context.closePath();
    context.fill();
    context.stroke();
    context.strokeStyle = 'rgba(52, 46, 43, 0.54)';
    context.beginPath();
    context.moveTo(-12, -7);
    context.lineTo(0, 1);
    context.lineTo(12, -7);
    context.moveTo(0, 1);
    context.lineTo(-2, 7);
    context.stroke();
    context.restore();
  }
  context.restore();
}

function drawPneumaticTubes(context) {
  context.save();
  context.lineCap = 'round';
  for (const route of [
    [[76, 168], [250, 168], [250, 122]],
    [[924, 472], [750, 472], [750, 518]],
    [[76, 454], [145, 454], [145, 400]],
    [[924, 186], [855, 186], [855, 132]],
  ]) {
    context.beginPath();
    context.moveTo(...route[0]);
    for (const point of route.slice(1)) context.lineTo(...point);
    context.strokeStyle = 'rgba(20, 17, 18, 0.88)';
    context.lineWidth = 15;
    context.stroke();
    context.strokeStyle = '#8b6943';
    context.lineWidth = 10;
    context.stroke();
    context.strokeStyle = 'rgba(241, 193, 117, 0.58)';
    context.lineWidth = 2;
    context.stroke();
    const [x, y] = route[0];
    context.fillStyle = '#c39155';
    context.beginPath();
    context.arc(x, y, 12, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#40332b';
    context.beginPath();
    context.arc(x, y, 7, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}

function drawArchiveShelves(context) {
  for (const [x, y, height] of [[68, 156, 128], [68, 356, 132], [858, 156, 128], [858, 356, 132]]) {
    context.fillStyle = 'rgba(5, 7, 15, 0.9)';
    context.fillRect(x, y, 74, height);
    context.fillStyle = 'rgba(122, 104, 129, 0.68)';
    context.fillRect(x, y, 74, 4);
    context.fillRect(x, y + height - 4, 74, 4);
    for (let row = 0; row < 4; row += 1) {
      const rowY = y + 12 + row * 28;
      context.fillStyle = row % 2 ? '#39364b' : '#514454';
      context.fillRect(x + 7, rowY, 25, 20);
      context.fillStyle = '#282b3d';
      context.fillRect(x + 37, rowY + 2, 29, 18);
      context.strokeStyle = 'rgba(194, 171, 148, 0.28)';
      context.lineWidth = 1;
      context.strokeRect(x + 7.5, rowY + 0.5, 24, 19);
    }
  }
  drawLantern(context, 184, 168);
  drawLantern(context, 816, 472);
}

function drawLantern(context, x, y) {
  context.save();
  context.fillStyle = '#b78956';
  context.beginPath();
  context.arc(x, y, 8, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#ffe0a0';
  context.beginPath();
  context.arc(x, y, 3, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function drawConveyorBelts(context) {
  for (const [y, direction] of [[248, 1], [386, -1]]) {
    context.fillStyle = 'rgba(9, 15, 19, 0.78)';
    context.fillRect(88, y, 824, 66);
    context.fillStyle = '#4b5150';
    context.fillRect(88, y + 4, 824, 4);
    context.fillRect(88, y + 58, 824, 4);
    context.fillStyle = 'rgba(175, 137, 93, 0.28)';
    context.fillRect(88, y + 13, 824, 40);
    context.strokeStyle = 'rgba(219, 181, 130, 0.34)';
    context.lineWidth = 2;
    for (let x = 112; x < 900; x += 48) {
      context.beginPath();
      context.moveTo(x, y + 16);
      context.lineTo(x + 20, y + 33);
      context.lineTo(x, y + 50);
      context.stroke();
    }
    context.fillStyle = direction > 0 ? '#d6a269' : '#95a99d';
    context.fillRect(92, y + 27, 5, 10);
    context.fillRect(903, y + 27, 5, 10);
  }
}

function drawRooftop(context) {
  context.fillStyle = '#0b1720';
  context.fillRect(48, 75, 904, 512);
  let x = 50;
  for (let index = 0; index < 22; index += 1) {
    const width = 26 + (index * 17 % 22);
    const height = 12 + (index * 29 % 27);
    context.fillStyle = index % 2 ? '#142630' : '#192d37';
    context.fillRect(x, 72 - height, width, height);
    for (let light = 0; light < 3; light += 1) {
      context.fillStyle = (index + light) % 3 ? 'rgba(232, 180, 116, 0.45)' : 'rgba(150, 205, 211, 0.38)';
      context.fillRect(x + 5 + light * 7, 69 - height + 5, 3, 3);
    }
    x += width + 13;
  }
  context.strokeStyle = 'rgba(151, 191, 199, 0.22)';
  context.lineWidth = 2;
  context.strokeRect(49, 76, 902, 509);
}

function drawFloorMotion(context, state) {
  if (state.floor === 3) {
    const pulse = 0.28 + (Math.sin(state.time * 2.4) + 1) * 0.12;
    context.fillStyle = `rgba(243, 169, 91, ${pulse})`;
    context.beginPath();
    context.arc(184, 168, 19 + Math.sin(state.time * 3) * 2, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(816, 472, 19 + Math.sin(state.time * 3 + 1) * 2, 0, Math.PI * 2);
    context.fill();
  } else if (state.floor === 4) {
    drawConveyorArrows(context, state.time);
  } else if (state.floor === 5) {
    drawRain(context, state.time);
    drawStormWind(context, state.time, state.environment.windDirection);
  }
}

function drawFloorHazards(context, state) {
  if (state.floor === 2) drawTubeVent(context, state.environment, state.time);
  else if (state.floor === 5) drawLightningTarget(context, state.environment, state.time);
}

function drawTubeVent(context, environment, time) {
  const [x, y] = environment.ventIndex === 0 ? [250, 168] : [750, 472];
  const warning = environment.ventTelegraph > 0;
  const active = environment.ventBurst > 0;
  if (!warning && !active) return;

  context.save();
  context.translate(x, y);
  if (warning) {
    const pulse = 0.68 + Math.sin(time * 18) * 0.16;
    context.strokeStyle = `rgba(243, 163, 94, ${pulse})`;
    context.lineWidth = 2;
    context.setLineDash([8, 7]);
    context.beginPath();
    context.arc(0, 0, 31 + Math.sin(time * 9) * 3, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
    context.fillStyle = 'rgba(241, 159, 89, 0.14)';
    context.beginPath();
    context.arc(0, 0, 15, 0, Math.PI * 2);
    context.fill();
  } else {
    const reach = 38 + Math.sin(time * 24) * 5;
    context.strokeStyle = 'rgba(248, 184, 112, 0.68)';
    context.lineWidth = 3;
    for (let index = 0; index < 8; index += 1) {
      const angle = index * Math.PI / 4 + time * 1.8;
      context.beginPath();
      context.moveTo(Math.cos(angle) * 13, Math.sin(angle) * 13);
      context.lineTo(Math.cos(angle) * reach, Math.sin(angle) * reach);
      context.stroke();
    }
    context.strokeStyle = 'rgba(249, 196, 133, 0.45)';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(0, 0, 25 + (time * 42 % 18), 0, Math.PI * 2);
    context.stroke();
  }
  context.restore();
}

function drawLightningTarget(context, environment, time) {
  const { lightningX: x, lightningY: y } = environment;
  if (environment.lightningTelegraph > 0) {
    const pulse = 0.62 + Math.sin(time * 20) * 0.2;
    const radius = 62 + Math.sin(time * 10) * 3;
    context.save();
    context.fillStyle = 'rgba(218, 89, 75, 0.13)';
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = `rgba(255, 159, 112, ${pulse})`;
    context.lineWidth = 2;
    context.setLineDash([7, 6]);
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
    context.beginPath();
    context.moveTo(x - 12, y);
    context.lineTo(x + 12, y);
    context.moveTo(x, y - 12);
    context.lineTo(x, y + 12);
    context.stroke();
    context.restore();
  } else if (environment.lightningStrike > 0) {
    context.save();
    context.strokeStyle = 'rgba(255, 242, 196, 0.92)';
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(x - 10, 58);
    context.lineTo(x + 8, y - 56);
    context.lineTo(x - 12, y - 24);
    context.lineTo(x + 4, y - 8);
    context.lineTo(x, y + 8);
    context.stroke();
    context.strokeStyle = 'rgba(255, 220, 143, 0.6)';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(x, y, 66, 0, Math.PI * 2);
    context.stroke();
    context.restore();
  }
}

function drawConveyorArrows(context, time) {
  context.save();
  for (const [y, direction] of [[248, 1], [386, -1]]) {
    context.save();
    context.beginPath();
    context.rect(90, y + 13, 820, 40);
    context.clip();
    const offset = (time * 72 * direction) % 78;
    context.strokeStyle = 'rgba(239, 201, 150, 0.45)';
    context.lineWidth = 2;
    for (let x = 104 - 78 + offset; x < 930; x += 78) {
      context.beginPath();
      if (direction > 0) {
        context.moveTo(x - 6, y + 25);
        context.lineTo(x + 4, y + 33);
        context.lineTo(x - 6, y + 41);
      } else {
        context.moveTo(x + 6, y + 25);
        context.lineTo(x - 4, y + 33);
        context.lineTo(x + 6, y + 41);
      }
      context.stroke();
    }
    context.restore();
  }
  context.restore();
}

function drawRain(context, time) {
  context.save();
  context.beginPath();
  context.rect(48, 74, 904, 512);
  context.clip();
  context.strokeStyle = 'rgba(157, 206, 215, 0.24)';
  context.lineWidth = 1.1;
  for (let index = 0; index < 58; index += 1) {
    const seed = Math.imul(index + 1, 2654435761) >>> 0;
    const x = 48 + (seed % 904 + time * 84) % 904;
    const y = 74 + ((seed >>> 10) % 512 + time * 280) % 512;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x - 7, y + 18);
    context.stroke();
  }
  context.restore();
}

function drawStormWind(context, time, direction) {
  context.save();
  context.beginPath();
  context.rect(48, 74, 904, 512);
  context.clip();
  const offset = (time * 96 * direction) % 180;
  context.strokeStyle = 'rgba(173, 213, 218, 0.19)';
  context.lineWidth = 1.5;
  for (let index = 0; index < 7; index += 1) {
    const x = 94 + index * 142 + offset;
    const y = 112 + (index % 4) * 118;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + direction * 32, y + 4);
    context.lineTo(x + direction * 25, y + 1);
    context.moveTo(x + direction * 32, y + 4);
    context.lineTo(x + direction * 25, y + 8);
    context.stroke();
  }
  context.restore();
}

function drawArchiveDarkness(context, darknessContext, darknessCanvas, state) {
  darknessContext.globalCompositeOperation = 'source-over';
  darknessContext.fillStyle = 'rgba(3, 5, 12, 0.84)';
  darknessContext.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  darknessContext.globalCompositeOperation = 'destination-out';
  clearLight(darknessContext, 184, 168, 118);
  clearLight(darknessContext, 816, 472, 118);
  clearLight(darknessContext, state.player.x, state.player.y, 182);
  const glaiveRadius = state.glaive.mode === 'held' ? 125 : 160;
  clearLight(darknessContext, state.glaive.x, state.glaive.y, glaiveRadius);
  darknessContext.globalCompositeOperation = 'source-over';
  context.drawImage(darknessCanvas, 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
}

function clearLight(context, x, y, radius) {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, 'rgba(0, 0, 0, 0.98)');
  gradient.addColorStop(0.68, 'rgba(0, 0, 0, 0.72)');
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = gradient;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
}

function drawShelf(context, x, y, width, height) {
  context.fillStyle = '#151c25';
  context.fillRect(x - 4, y - 4, width + 8, height + 8);
  context.fillStyle = '#5b4635';
  context.fillRect(x, y, width, 5);
  context.fillRect(x, y + height - 5, width, 5);
  context.fillStyle = '#777063';
  context.fillRect(x + 8, y + 6, 25, height - 12);
  context.fillStyle = '#57493e';
  context.fillRect(x + 39, y + 7, 20, height - 14);
  context.fillStyle = '#8b7255';
  context.fillRect(x + 68, y + 6, 36, height - 12);
  context.fillStyle = 'rgba(235, 208, 166, 0.35)';
  context.fillRect(x + width * 0.49, y + 7, 2, height - 14);
}

function drawMailSack(context, x, y, size) {
  context.fillStyle = '#332e2c';
  context.beginPath();
  context.ellipse(x, y, size, size * 0.72, -0.18, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = 'rgba(204, 171, 126, 0.32)';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(x - size * 0.4, y - size * 0.08);
  context.quadraticCurveTo(x, y + size * 0.42, x + size * 0.45, y - size * 0.02);
  context.stroke();
}

function drawDoor(context, x, y, vertical, sideDoor = false) {
  context.save();
  context.translate(x, y);
  if (sideDoor) context.rotate(Math.PI / 2);
  context.fillStyle = '#121821';
  context.fillRect(-39, -5, 78, 15);
  context.fillStyle = '#776047';
  context.fillRect(-37, -7, 74, 3);
  context.fillStyle = '#25252a';
  context.fillRect(-33, -1, 66, 9);
  context.fillStyle = 'rgba(233, 174, 103, 0.38)';
  context.fillRect(-2, 0, 4, 7);
  if (!vertical) {
    context.fillStyle = '#aa8052';
    context.fillRect(-37, 11, 74, 3);
  }
  context.restore();
}

function createGlowSprite() {
  const sprite = document.createElement('canvas');
  sprite.width = 64;
  sprite.height = 64;
  const context = sprite.getContext('2d');
  const gradient = context.createRadialGradient(32, 32, 1, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255, 222, 170, 0.72)');
  gradient.addColorStop(0.2, 'rgba(255, 172, 97, 0.4)');
  gradient.addColorStop(1, 'rgba(255, 172, 97, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  return sprite;
}

function drawDecals(context, decals) {
  for (const decal of decals) {
    const alpha = 0.13 * Math.min(1, decal.life / 18);
    context.fillStyle = decal.color;
    context.globalAlpha = alpha;
    context.beginPath();
    context.ellipse(decal.x, decal.y, decal.radius, decal.radius * 0.67, decal.x * 0.013, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;
}

function drawTelegraphs(context, enemies, time) {
  for (const enemy of enemies) {
    if (enemy.telegraph <= 0) continue;
    const pulse = 0.65 + Math.sin(time * 28) * 0.2;
    context.strokeStyle = `rgba(221, 91, 75, ${pulse})`;
    context.lineWidth = 2.5;
    context.beginPath();
    context.arc(enemy.x, enemy.y, enemy.radius + 10 + Math.sin(time * 12) * 2, 0, Math.PI * 2);
    context.stroke();
    context.strokeStyle = 'rgba(242, 188, 126, 0.45)';
    context.beginPath();
    context.moveTo(enemy.x, enemy.y);
    context.lineTo(enemy.x + Math.cos(enemy.angle) * 90, enemy.y + Math.sin(enemy.angle) * 90);
    context.stroke();
  }
}

function drawEnemies(context, enemies, time) {
  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    const movement = Math.min(1, Math.hypot(enemy.vx, enemy.vy) / 210);
    const breathing = Math.sin(time * 6 + enemy.id * 1.7);
    const scaleX = (1.12 + movement * 0.08 + breathing * 0.018) * 1.8;
    const scaleY = (1.12 - movement * 0.05 - breathing * 0.018) * 1.8;
    const bob = Math.sin(time * 8 + enemy.id * 2.3) * (1 + movement * 1.5);
    context.save();
    context.translate(enemy.x, enemy.y + bob);
    context.scale(scaleX, scaleY);
    context.translate(-enemy.x, -enemy.y);
    if (enemy.type === 'paperling') drawPaperling(context, enemy);
    else if (enemy.type === 'spitter') drawSpitter(context, enemy);
    else if (enemy.type === 'stampede') drawStampede(context, enemy);
    else if (enemy.type === 'clerk') drawClerk(context, enemy);
    else if (enemy.type === 'splitter') drawSplitter(context, enemy);
    else if (enemy.type === 'bomber') drawBomber(context, enemy);
    else if (enemy.type === 'turret') drawTurret(context, enemy);
    else drawBoss(context, enemy);
    if (enemy.maxHealth > 1) drawEnemyHealth(context, enemy);
    context.restore();
  }
}

function drawPaperling(context, enemy) {
  context.save();
  context.translate(enemy.x, enemy.y);
  context.rotate(enemy.angle + Math.PI / 2);
  context.fillStyle = 'rgba(0, 0, 0, 0.26)';
  context.beginPath();
  context.ellipse(0, 8, 15, 7, 0, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = enemy.flash > 0 ? '#fff8e9' : '#d8ceb5';
  context.strokeStyle = '#766b5d';
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(0, -18);
  context.lineTo(15, -3);
  context.lineTo(12, 15);
  context.lineTo(0, 20);
  context.lineTo(-12, 15);
  context.lineTo(-15, -3);
  context.closePath();
  context.fill();
  context.stroke();
  context.strokeStyle = 'rgba(84, 73, 62, 0.55)';
  context.beginPath();
  context.moveTo(-15, -3);
  context.lineTo(0, 7);
  context.lineTo(15, -3);
  context.stroke();
  context.fillStyle = 'rgba(255, 249, 225, 0.28)';
  context.beginPath();
  context.moveTo(-13, -3);
  context.lineTo(0, 5);
  context.lineTo(0, -14);
  context.closePath();
  context.fill();
  context.strokeStyle = 'rgba(119, 99, 79, 0.72)';
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(-5, -4);
  context.lineTo(-3, -11);
  context.moveTo(5, -4);
  context.lineTo(3, -11);
  context.stroke();
  context.fillStyle = '#26252a';
  context.beginPath();
  context.arc(-5, -4, 1.8, 0, Math.PI * 2);
  context.arc(5, -4, 1.8, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function drawSpitter(context, enemy) {
  context.save();
  context.translate(enemy.x, enemy.y);
  context.rotate(enemy.angle);
  context.fillStyle = 'rgba(0, 0, 0, 0.27)';
  context.beginPath();
  context.ellipse(0, 9, 21, 9, 0, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = enemy.flash > 0 ? '#fff8e9' : '#34435b';
  context.strokeStyle = '#8392a5';
  context.lineWidth = 2;
  context.beginPath();
  context.ellipse(0, 0, 19, 16, 0, 0, Math.PI * 2);
  context.fill();
  context.stroke();
  context.fillStyle = '#d66d60';
  context.beginPath();
  context.ellipse(13, 0, 7, 5.5, 0, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = 'rgba(220, 235, 229, 0.58)';
  context.lineWidth = 1.4;
  context.beginPath();
  context.ellipse(-2, 0, 15, 12, 0, -2.4, 2.35);
  context.stroke();
  context.fillStyle = '#f8d49b';
  context.beginPath();
  context.arc(2, -5, 3.5, 0, Math.PI * 2);
  context.arc(2, 5, 3, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function drawStampede(context, enemy) {
  context.save();
  context.translate(enemy.x, enemy.y);
  context.rotate(enemy.angle);
  context.fillStyle = 'rgba(0, 0, 0, 0.3)';
  context.beginPath();
  context.ellipse(0, 9, 23, 9, 0, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = enemy.flash > 0 ? '#fff4df' : '#9f4542';
  context.strokeStyle = '#e9a06b';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(21, 0);
  context.lineTo(5, -18);
  context.lineTo(-18, -13);
  context.lineTo(-14, 13);
  context.lineTo(5, 18);
  context.closePath();
  context.fill();
  context.stroke();
  context.fillStyle = '#f0c385';
  context.beginPath();
  context.moveTo(7, -7);
  context.lineTo(17, 0);
  context.lineTo(7, 7);
  context.closePath();
  context.fill();
  context.fillStyle = '#241e24';
  context.beginPath();
  context.arc(8, -5, 2, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function drawClerk(context, enemy) {
  context.save();
  context.translate(enemy.x, enemy.y);
  context.rotate(enemy.angle);
  context.fillStyle = '#d8ceb5';
  context.strokeStyle = '#887a67';
  context.lineWidth = 2;
  context.beginPath();
  context.ellipse(-5, 0, 14, 17, 0, 0, Math.PI * 2);
  context.fill();
  context.stroke();
  context.fillStyle = enemy.flash > 0 ? '#fff4df' : '#694c3b';
  context.fillRect(5, -17, 15, 34);
  context.strokeStyle = '#d9ae74';
  context.strokeRect(5.5, -16.5, 14, 33);
  context.strokeStyle = 'rgba(246, 224, 180, 0.66)';
  context.beginPath();
  context.moveTo(9, -8);
  context.lineTo(17, -8);
  context.moveTo(9, -1);
  context.lineTo(17, -1);
  context.moveTo(9, 6);
  context.lineTo(17, 6);
  context.stroke();
  context.fillStyle = '#2b3040';
  context.beginPath();
  context.arc(-8, -5, 2, 0, Math.PI * 2);
  context.arc(0, -5, 2, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#a8423e';
  context.beginPath();
  context.moveTo(7, -17);
  context.lineTo(20, -17);
  context.lineTo(20, -3);
  context.closePath();
  context.fill();
  context.restore();
}

function drawSplitter(context, enemy) {
  context.save();
  context.translate(enemy.x, enemy.y);
  context.rotate(enemy.angle * 0.35);
  context.fillStyle = enemy.flash > 0 ? '#fff6e2' : '#e4d8c0';
  context.strokeStyle = '#b9695d';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(-20, -12);
  context.lineTo(3, -18);
  context.lineTo(21, -7);
  context.lineTo(17, 13);
  context.lineTo(-4, 18);
  context.lineTo(-21, 5);
  context.closePath();
  context.fill();
  context.stroke();
  context.strokeStyle = '#a98b6d';
  context.beginPath();
  context.moveTo(-20, -12);
  context.lineTo(1, 1);
  context.lineTo(21, -7);
  context.moveTo(1, 1);
  context.lineTo(-4, 18);
  context.stroke();
  context.fillStyle = '#49333a';
  context.fillRect(-6, -4, 3, 3);
  context.fillRect(3, -4, 3, 3);
  context.fillStyle = 'rgba(255, 250, 226, 0.42)';
  context.beginPath();
  context.moveTo(-17, -10);
  context.lineTo(3, -16);
  context.lineTo(16, -6);
  context.lineTo(1, -1);
  context.closePath();
  context.fill();
  context.restore();
}

function drawBomber(context, enemy) {
  context.save();
  context.translate(enemy.x, enemy.y);
  context.rotate(enemy.angle * 0.3);
  context.fillStyle = enemy.flash > 0 ? '#fff4df' : '#81583e';
  context.strokeStyle = '#d69a59';
  context.lineWidth = 2;
  context.fillRect(-17, -15, 34, 30);
  context.strokeRect(-16, -14, 32, 28);
  context.strokeStyle = 'rgba(249, 214, 159, 0.65)';
  context.beginPath();
  context.moveTo(-17, -4);
  context.lineTo(17, 4);
  context.moveTo(-4, -15);
  context.lineTo(4, 15);
  context.stroke();
  context.strokeStyle = 'rgba(35, 25, 22, 0.74)';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(-17, 0);
  context.lineTo(17, 0);
  context.moveTo(0, -15);
  context.lineTo(0, 15);
  context.stroke();
  context.fillStyle = '#edbd72';
  context.beginPath();
  context.arc(0, 0, 5, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = enemy.fuse > 0 ? '#f3c36d' : '#3c2c27';
  context.beginPath();
  context.arc(0, -20, enemy.fuse > 0 ? 5 : 3, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function drawTurret(context, enemy) {
  context.save();
  context.translate(enemy.x, enemy.y);
  context.fillStyle = 'rgba(0, 0, 0, 0.32)';
  context.beginPath();
  context.ellipse(0, 10, 26, 10, 0, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = enemy.flash > 0 ? '#fff4df' : '#8c5148';
  context.strokeStyle = '#e6b77f';
  context.lineWidth = 2;
  context.beginPath();
  context.arc(0, 0, 20, 0, Math.PI * 2);
  context.fill();
  context.stroke();
  context.fillStyle = '#292f3a';
  context.beginPath();
  context.arc(0, 0, 8, 0, Math.PI * 2);
  context.fill();
  for (let index = 0; index < 8; index += 1) {
    const angle = index * Math.PI / 4;
    context.fillStyle = '#e8c18a';
    context.beginPath();
    context.arc(Math.cos(angle) * 24, Math.sin(angle) * 24, 3.5, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}

function drawBoss(context, enemy) {
  const colors = {
    franking: ['#a64e47', '#f0b476'],
    waxKnight: ['#715c67', '#dfaa72'],
    postmaster: ['#29394d', '#e5bd83'],
  };
  const [bodyColor, trimColor] = colors[enemy.type];
  context.save();
  context.translate(enemy.x, enemy.y);
  context.rotate(enemy.angle * 0.12);
  context.globalCompositeOperation = 'lighter';
  context.fillStyle = 'rgba(231, 170, 104, 0.12)';
  context.beginPath();
  context.arc(0, 0, 52, 0, Math.PI * 2);
  context.fill();
  context.globalCompositeOperation = 'source-over';
  context.fillStyle = enemy.flash > 0 ? '#fff4df' : bodyColor;
  context.strokeStyle = trimColor;
  context.lineWidth = 3;
  context.beginPath();
  context.roundRect(-35, -37, 70, 74, enemy.type === 'postmaster' ? 25 : 9);
  context.fill();
  context.stroke();
  context.fillStyle = trimColor;
  if (enemy.type === 'franking') {
    context.fillRect(-25, -47, 50, 10);
    context.fillRect(-5, -58, 10, 16);
    context.fillStyle = '#f0d7a7';
    context.fillRect(-23, -4, 46, 15);
    context.fillStyle = '#543e3d';
    context.fillRect(-18, 1, 36, 4);
    context.fillStyle = trimColor;
    context.fillRect(-20, 13, 40, 5);
  } else if (enemy.type === 'waxKnight') {
    context.beginPath();
    context.moveTo(0, -33);
    context.lineTo(25, -12);
    context.lineTo(18, 27);
    context.lineTo(0, 34);
    context.lineTo(-18, 27);
    context.lineTo(-25, -12);
    context.closePath();
    context.fill();
    context.fillStyle = '#473e48';
    context.fillRect(-14, -6, 28, 15);
    context.fillStyle = trimColor;
    context.beginPath();
    context.arc(0, 2, 5, 0, Math.PI * 2);
    context.fill();
  } else {
    context.beginPath();
    context.moveTo(-35, -20);
    context.lineTo(0, -47);
    context.lineTo(35, -20);
    context.closePath();
    context.fill();
    context.fillStyle = '#b45048';
    context.beginPath();
    context.arc(0, 8, 12, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#e8d6b6';
    context.beginPath();
    context.arc(-9, -6, 3, 0, Math.PI * 2);
    context.arc(9, -6, 3, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#d8aa70';
    context.fillRect(-25, 25, 50, 4);
  }
  context.restore();
}

function drawEnemyHealth(context, enemy) {
  const boss = enemy.type === 'franking' || enemy.type === 'waxKnight' || enemy.type === 'postmaster';
  const width = boss ? 74 : 28;
  const height = boss ? 6 : 4;
  const x = enemy.x - width / 2;
  const y = enemy.y - enemy.radius - 10;
  context.fillStyle = 'rgba(5, 9, 15, 0.72)';
  context.fillRect(x, y, width, height);
  context.fillStyle = '#d78268';
  context.fillRect(x, y, width * Math.max(0, enemy.health / enemy.maxHealth), height);
}

function drawProjectiles(context, glow, projectiles) {
  for (const projectile of projectiles) {
    context.globalAlpha = 0.6;
    context.drawImage(glow, projectile.x - 18, projectile.y - 18, 36, 36);
    context.globalAlpha = 1;
    context.fillStyle = projectile.color;
    context.beginPath();
    context.arc(projectile.x, projectile.y, projectile.radius, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = projectile.reflected ? '#fff0cf' : 'rgba(15, 21, 33, 0.7)';
    context.beginPath();
    context.arc(projectile.x - 1.5, projectile.y - 1.5, projectile.radius * 0.42, 0, Math.PI * 2);
    context.fill();
  }
}

function drawPlayer(context, player, time) {
  if (player.dashTime > 0) {
    for (let index = 3; index >= 1; index -= 1) {
      context.globalAlpha = 0.055 * (4 - index);
      drawCourierBody(context, player.x - player.dashX * index * 9, player.y - player.dashY * index * 9, player.aimX, player.aimY, false, true, time, 0);
    }
    context.globalAlpha = 1;
  }
  const flashing = player.hurtFlash > 0 || (player.invulnerable > 0 && Math.floor(player.invulnerable * 24) % 2 === 0);
  drawCourierBody(context, player.x, player.y, player.aimX, player.aimY, player.moving, flashing, time, player.dashTime > 0 ? 1 : 0);
}

function drawCourierBody(context, x, y, aimX, aimY, moving, flashing, time, dash) {
  context.save();
  const stride = Math.sin(time * 15) * Number(moving);
  const bob = moving ? Math.abs(stride) * 1.8 : Math.sin(time * 2.6) * 0.8;
  context.translate(x, y + bob - dash * 2);
  context.scale(1.8, 1.8);
  context.rotate(Math.atan2(aimY, aimX) + Math.PI / 2);
  context.scale(1 + Math.abs(stride) * 0.035, 1 - Math.abs(stride) * 0.04);
  context.fillStyle = 'rgba(0, 0, 0, 0.34)';
  context.beginPath();
  context.ellipse(0, 8, 19, 9, 0, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = flashing ? '#fff8e8' : '#553b31';
  context.fillRect(-15, 4 + stride, 9, 15);
  context.fillRect(6, 4 - stride, 9, 15);
  context.fillStyle = flashing ? '#fff8e8' : '#293c52';
  context.strokeStyle = '#91a0aa';
  context.lineWidth = 1.6;
  context.beginPath();
  context.moveTo(-18, -4);
  context.lineTo(-12, -14);
  context.lineTo(12, -14);
  context.lineTo(18, -4);
  context.lineTo(15, 13);
  context.lineTo(-15, 13);
  context.closePath();
  context.fill();
  context.stroke();
  context.fillStyle = 'rgba(127, 161, 178, 0.55)';
  context.beginPath();
  context.moveTo(-12, -12);
  context.lineTo(0, -6);
  context.lineTo(12, -12);
  context.lineTo(0, 0);
  context.closePath();
  context.fill();
  context.strokeStyle = 'rgba(189, 203, 198, 0.58)';
  context.lineWidth = 1.2;
  context.beginPath();
  context.moveTo(-12, -12);
  context.lineTo(0, -2);
  context.lineTo(12, -12);
  context.stroke();
  context.fillStyle = '#dca669';
  context.fillRect(-7, 6, 14, 3);
  context.fillStyle = '#eee0c1';
  context.fillRect(1, 7, 2, 2);
  context.fillStyle = flashing ? '#fff8e8' : '#9a6947';
  context.fillRect(9, -7, 8, 13);
  context.fillStyle = 'rgba(48, 31, 27, 0.35)';
  context.fillRect(10, -5, 1, 7);
  context.fillStyle = flashing ? '#fff8e8' : '#e7d6b7';
  context.beginPath();
  context.arc(0, -17, 9, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = '#a3947d';
  context.lineWidth = 1.1;
  context.stroke();
  context.fillStyle = flashing ? '#fff8e8' : '#263348';
  context.beginPath();
  context.moveTo(-10, -18);
  context.lineTo(-1, -29);
  context.lineTo(10, -18);
  context.closePath();
  context.fill();
  context.fillStyle = '#d88259';
  context.fillRect(-8, -21, 16, 3);
  context.fillStyle = '#293547';
  context.beginPath();
  context.arc(-3, -16, 1.3, 0, Math.PI * 2);
  context.arc(3, -16, 1.3, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#e7d6b7';
  context.beginPath();
  context.moveTo(-9, -21);
  context.lineTo(0, -31);
  context.lineTo(9, -21);
  context.closePath();
  context.fill();
  context.strokeStyle = '#263348';
  context.lineWidth = 2;
  context.stroke();
  context.fillStyle = '#d88259';
  context.fillRect(-6, -23, 12, 2);
  if (moving) {
    context.fillStyle = '#d9aa71';
    context.fillRect(-13, 14, 7, 3);
    context.fillRect(6, 14, 7, 3);
  }
  context.restore();
}

function drawGlaive(context, glaive, glow) {
  if (glaive.trail.length > 1 && glaive.mode !== 'held') {
    context.save();
    context.globalCompositeOperation = 'lighter';
    for (let index = 1; index < glaive.trail.length; index += 1) {
      const previous = glaive.trail[index - 1];
      const current = glaive.trail[index];
      const alpha = index / glaive.trail.length;
      context.lineCap = 'round';
      context.beginPath();
      context.moveTo(previous.x, previous.y);
      context.lineTo(current.x, current.y);
      context.strokeStyle = glaive.inkTrail
        ? `rgba(232, 96, 78, ${alpha * 0.16})`
        : `rgba(255, 196, 112, ${alpha * 0.17})`;
      context.lineWidth = 8 + alpha * 8;
      context.stroke();
      context.beginPath();
      context.moveTo(previous.x, previous.y);
      context.lineTo(current.x, current.y);
      context.strokeStyle = glaive.inkTrail
        ? `rgba(255, 136, 109, ${alpha * 0.74})`
        : `rgba(255, 224, 159, ${alpha * 0.72})`;
      context.lineWidth = 1 + alpha * 5;
      context.stroke();
    }
    context.restore();
  }

  context.save();
  context.translate(glaive.x, glaive.y);
  context.rotate(glaive.angle + (glaive.mode === 'held' ? 0 : glaive.spin));
  context.globalCompositeOperation = 'lighter';
  context.globalAlpha = glaive.mode === 'held' ? 0.42 : 0.75;
  context.drawImage(glow, -34, -34, 68, 68);
  context.globalAlpha = 1;
  context.scale(2.15, 2.15);
  context.fillStyle = 'rgba(249, 201, 135, 0.22)';
  context.beginPath();
  context.ellipse(0, 0, 29, 12, 0, 0, Math.PI * 2);
  context.fill();
  context.globalCompositeOperation = 'source-over';
  context.fillStyle = '#35291f';
  context.fillRect(-15, -2.5, 8, 5);
  context.fillStyle = '#c38a4c';
  context.fillRect(-10, -4, 4, 8);
  context.fillStyle = '#f2e5c8';
  context.beginPath();
  context.moveTo(-8, -3.5);
  context.lineTo(13, -2.2);
  context.lineTo(21, 0);
  context.lineTo(13, 2.2);
  context.lineTo(-8, 3.5);
  context.closePath();
  context.fill();
  context.strokeStyle = '#fff4d7';
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(-5, -1.5);
  context.lineTo(17, 0);
  context.stroke();
  context.strokeStyle = '#d79659';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(-4, -7);
  context.lineTo(-4, 7);
  context.stroke();
  context.restore();
}

function drawParticles(context, particles) {
  context.save();
  context.globalCompositeOperation = 'lighter';
  for (const particle of particles) {
    context.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    context.fillStyle = particle.color;
    context.save();
    context.translate(particle.x, particle.y);
    context.rotate(particle.rotation);
    context.fillRect(-particle.size * 0.65, -particle.size * 0.65, particle.size * 1.3, particle.size * 2.2);
    context.restore();
  }
  context.restore();
}

function drawHud(context, width, height, state, options) {
  context.save();
  context.textAlign = 'left';
  const pixelRatio = options.pixelRatio ?? 1;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  const panelWidth = Math.min(310, Math.max(220, width * 0.28));

  context.fillStyle = 'rgba(7, 12, 20, 0.72)';
  context.fillRect(16, 15, panelWidth, 74);
  context.strokeStyle = 'rgba(232, 177, 112, 0.36)';
  context.lineWidth = 1;
  context.strokeRect(16.5, 15.5, panelWidth - 1, 73);
  context.fillStyle = '#d7965d';
  context.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  context.letterSpacing = '0.16em';
  context.fillText(`FLOOR ${state.floor} · ${state.floorName.toUpperCase()}`, 28, 32);
  context.letterSpacing = '0';
  context.fillStyle = 'rgba(237, 226, 203, 0.58)';
  context.font = '500 9px ui-monospace, SFMono-Regular, Menlo, monospace';
  context.fillText(state.isBoss ? 'BOSS ENCOUNTER' : `ROOM ${state.room} / ${state.roomCount}`, 28, 47);
  drawHearts(context, state.player.hearts, state.player.maxHearts, 29, 72);
  context.fillStyle = 'rgba(245, 235, 216, 0.76)';
  context.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  context.textAlign = 'right';
  context.fillText(String(state.score).padStart(6, '0'), 16 + panelWidth - 13, 72);

  const status = state.glaive.mode === 'held' ? 'GLAIVE · READY' : state.glaive.mode === 'returning' ? 'RECALLING' : state.glaive.mode === 'lodged' ? 'LODGED · RECALL' : 'OUTBOUND';
  const statusColor = state.glaive.mode === 'held' ? '#89b78f'
    : state.glaive.mode === 'returning' ? '#f3c67f'
      : state.glaive.mode === 'lodged' ? '#d77c65' : '#8dbdcc';
  context.fillStyle = 'rgba(7, 12, 20, 0.76)';
  context.fillRect(width - 175, 15, 159, 60);
  context.strokeStyle = 'rgba(232, 177, 112, 0.3)';
  context.strokeRect(width - 174.5, 15.5, 158, 59);
  context.fillStyle = statusColor;
  context.fillRect(width - 163, 34, 3, 8);
  context.fillStyle = state.glaive.mode === 'returning' ? '#f3c67f' : '#e4d4b8';
  context.textAlign = 'center';
  context.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  context.fillText(status, width - 95, 42);
  context.strokeStyle = 'rgba(232, 177, 112, 0.18)';
  context.beginPath();
  context.moveTo(width - 162, 51.5);
  context.lineTo(width - 29, 51.5);
  context.stroke();
  context.fillStyle = 'rgba(237, 226, 203, 0.72)';
  context.font = '500 8px ui-monospace, SFMono-Regular, Menlo, monospace';
  context.fillText(`RUN ${formatTime(state.time)} · THROWS ${String(state.throws).padStart(2, '0')}`, width - 95, 66);

  context.fillStyle = 'rgba(7, 12, 20, 0.72)';
  context.fillRect(16, height - 53, Math.min(width - 32, 690), 37);
  context.fillStyle = 'rgba(237, 226, 203, 0.82)';
  context.textAlign = 'left';
  context.font = '500 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  context.fillText('WASD MOVE   ·   LMB / J THROW   ·   AGAIN OR HOLD RECALL   ·   SPACE / SHIFT DASH', 28, height - 30);

  if (state.comboTimer > 0 && state.combo >= 2) {
    context.globalAlpha = Math.min(1, state.comboTimer * 2);
    context.textAlign = 'center';
    context.fillStyle = '#f4c77e';
    context.font = `700 ${Math.min(34, 22 + state.combo * 2)}px Georgia, serif`;
    context.fillText(`${state.combo}× RETURN COMBO`, width / 2, height * 0.22);
    context.globalAlpha = 1;
  }

  if (options.pointerSeen && !options.paused) drawCrosshair(context, options.pointerX, options.pointerY);
  if (options.showMuteHint) {
    context.textAlign = 'right';
    context.fillStyle = 'rgba(235, 228, 214, 0.5)';
    context.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
    context.fillText(options.muted ? 'SOUND OFF · M' : 'M · MUTE', width - 18, height - 18);
  }
  if (state.isBoss) drawBossHealth(context, width, state);
  context.restore();
}

function drawBossHealth(context, width, state) {
  const boss = state.enemies.find((enemy) => enemy.type === 'franking' || enemy.type === 'waxKnight' || enemy.type === 'postmaster');
  if (!boss) return;
  const barWidth = Math.min(330, width - 40);
  const x = (width - barWidth) / 2;
  context.fillStyle = 'rgba(7, 12, 20, 0.78)';
  context.fillRect(x, 15, barWidth, 44);
  context.strokeStyle = 'rgba(232, 177, 112, 0.38)';
  context.strokeRect(x + 0.5, 15.5, barWidth - 1, 43);
  context.textAlign = 'center';
  context.fillStyle = '#f0d5ac';
  context.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  const name = boss.type === 'franking' ? 'THE FRANKING MACHINE' : boss.type === 'waxKnight' ? 'SIR SEALING-WAX' : 'THE POSTMASTER';
  context.fillText(name, width / 2, 31);
  context.fillStyle = 'rgba(3, 7, 13, 0.8)';
  context.fillRect(x + 13, 39, barWidth - 26, 8);
  context.fillStyle = '#bd5e55';
  context.fillRect(x + 13, 39, (barWidth - 26) * Math.max(0, boss.health / boss.maxHealth), 8);
}

function drawUpgradePicker(context, width, height, upgrades) {
  context.save();
  context.fillStyle = 'rgba(4, 8, 14, 0.82)';
  context.fillRect(0, 0, width, height);
  context.textAlign = 'center';
  context.fillStyle = '#f0dfc0';
  context.font = '600 30px Georgia, serif';
  context.fillText('Choose your next delivery', width / 2, height * 0.29);
  context.fillStyle = 'rgba(233, 222, 203, 0.72)';
  context.font = '13px ui-sans-serif, system-ui, sans-serif';
  context.fillText('A new floor waits beyond the sorting desk', width / 2, height * 0.29 + 26);

  const gap = 14;
  const cardWidth = Math.min(238, (width - 56 - gap * 2) / 3);
  const cardHeight = 174;
  const totalWidth = cardWidth * 3 + gap * 2;
  const startX = (width - totalWidth) / 2;
  const top = height * 0.42;
  upgrades.forEach((upgrade, index) => {
    const x = startX + index * (cardWidth + gap);
    context.fillStyle = 'rgba(25, 35, 47, 0.98)';
    context.fillRect(x, top, cardWidth, cardHeight);
    context.strokeStyle = 'rgba(232, 177, 112, 0.64)';
    context.lineWidth = 1.2;
    context.strokeRect(x + 0.5, top + 0.5, cardWidth - 1, cardHeight - 1);
    context.fillStyle = '#e9b578';
    context.font = '32px Georgia, serif';
    context.fillText(upgrade.icon, x + cardWidth / 2, top + 48);
    context.fillStyle = '#f1e3c9';
    context.font = '600 14px ui-sans-serif, system-ui, sans-serif';
    context.fillText(upgrade.name, x + cardWidth / 2, top + 81);
    context.fillStyle = 'rgba(236, 226, 208, 0.72)';
    context.font = '12px ui-sans-serif, system-ui, sans-serif';
    wrapText(context, upgrade.description, x + cardWidth / 2, top + 106, cardWidth - 28, 17);
    context.fillStyle = '#dca26b';
    context.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    context.fillText(`PRESS ${index + 1}`, x + cardWidth / 2, top + cardHeight - 16);
  });
  context.restore();
}

function wrapText(context, text, centerX, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let lineIndex = 0;
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (context.measureText(candidate).width > maxWidth && line) {
      context.fillText(line, centerX, y + lineIndex * lineHeight);
      line = word;
      lineIndex += 1;
    } else line = candidate;
  }
  if (line) context.fillText(line, centerX, y + lineIndex * lineHeight);
}

function drawEnding(context, width, height, state) {
  context.save();
  context.fillStyle = 'rgba(4, 8, 14, 0.86)';
  context.fillRect(0, 0, width, height);
  context.textAlign = 'center';
  context.fillStyle = '#d99c61';
  context.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  context.letterSpacing = '0.2em';
  context.fillText('THE LAST DELIVERY', width / 2, height * 0.28);
  context.letterSpacing = '0';
  context.fillStyle = '#f3e5c7';
  context.font = '600 42px Georgia, serif';
  context.fillText('RETURN TO SENDER', width / 2, height * 0.39);
  const rank = state.score >= 5000 ? 'S' : state.score >= 3000 ? 'A' : state.score >= 1500 ? 'B' : 'C';
  context.fillStyle = '#f0c17f';
  context.font = '700 30px Georgia, serif';
  context.fillText(`RANK ${rank}`, width / 2, height * 0.51);
  context.fillStyle = 'rgba(233, 222, 203, 0.82)';
  context.font = '14px ui-sans-serif, system-ui, sans-serif';
  context.fillText(`TIME  ${formatTime(state.completedAt)}     THROWS  ${state.throws}     DEATHS  ${state.deaths}`, width / 2, height * 0.59);
  context.fillText(`SCORE  ${String(state.score).padStart(6, '0')}     BEST COMBO  ${state.bestCombo}×`, width / 2, height * 0.64);
  if (state.newBestTime || state.newBestScore) {
    context.fillStyle = '#dfa66a';
    context.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    const records = [state.newBestTime && 'NEW BEST TIME', state.newBestScore && 'NEW BEST SCORE'].filter(Boolean);
    context.fillText(records.join('     ·     '), width / 2, height * 0.7);
  }
  context.fillStyle = '#e5b373';
  context.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
  context.fillText('PRESS ENTER TO PLAY AGAIN', width / 2, height * 0.78);
  context.restore();
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60);
  return `${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`;
}

function drawHearts(context, hearts, maxHearts, x, y) {
  context.textAlign = 'left';
  for (let index = 0; index < maxHearts; index += 1) {
    const centerX = x + index * 20;
    context.fillStyle = index < hearts ? '#df7864' : 'rgba(207, 199, 182, 0.23)';
    context.beginPath();
    context.moveTo(centerX, y + 5);
    context.bezierCurveTo(centerX - 3, y + 2, centerX - 8, y - 1, centerX - 7, y - 5);
    context.bezierCurveTo(centerX - 6, y - 10, centerX, y - 9, centerX, y - 4);
    context.bezierCurveTo(centerX, y - 9, centerX + 6, y - 10, centerX + 7, y - 5);
    context.bezierCurveTo(centerX + 8, y - 1, centerX + 3, y + 2, centerX, y + 5);
    context.fill();
  }
  context.textAlign = 'left';
}

function drawCrosshair(context, x, y) {
  context.strokeStyle = 'rgba(244, 219, 174, 0.8)';
  context.lineWidth = 1.2;
  context.beginPath();
  context.arc(x, y, 7, 0, Math.PI * 2);
  context.moveTo(x - 12, y);
  context.lineTo(x - 5, y);
  context.moveTo(x + 5, y);
  context.lineTo(x + 12, y);
  context.moveTo(x, y - 12);
  context.lineTo(x, y - 5);
  context.moveTo(x, y + 5);
  context.lineTo(x, y + 12);
  context.stroke();
}

function drawVeil(context, width, height, title, subtitle) {
  context.save();
  context.fillStyle = 'rgba(4, 8, 14, 0.76)';
  context.fillRect(0, 0, width, height);
  context.textAlign = 'center';
  context.fillStyle = '#f0dfc0';
  context.font = '600 32px Georgia, serif';
  context.fillText(title, width / 2, height / 2 - 9);
  context.fillStyle = 'rgba(233, 222, 203, 0.72)';
  context.font = '14px ui-sans-serif, system-ui, sans-serif';
  context.fillText(subtitle, width / 2, height / 2 + 23);
  context.restore();
}
