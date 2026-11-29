// RUNTUH boot and the one loop: the toolbar and HUD are DOM, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there. Mouse places parts,
// drags bodies, draws ropes and drops bombs; keys 1-8 pick tools, arrows drive
// vehicles, Space pauses, T runs the collapse test, F fires the catapult.
//
// ?seed=N fixes the jitter. ?shot=start|play|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady.
import { PHYSICS, PRESETS, TOOLS, WORLD } from './config.js';
import { mulberry32 } from './random.js';
import { createWorld } from './world.js';
import { ACTION_CLEAR, ACTION_FIRE, ACTION_PAUSE, ACTION_TEST, createInput } from './input.js';
import { createRenderer, SCREEN_PLAY, SCREEN_RESULT, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 7;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(mulberry32(seed));
const renderer = createRenderer(canvas);

const hudParts = document.getElementById('hud-parts');
const hudStanding = document.getElementById('hud-standing');
const hudHeight = document.getElementById('hud-height');
const hudCollapse = document.getElementById('hud-collapse');
const collapseFill = document.getElementById('collapse-fill');
const testButton = document.getElementById('btn-test');
const playButton = document.getElementById('btn-play');
const gravitySlider = document.getElementById('gravity');
const gravityValue = document.getElementById('gravity-value');
const windSlider = document.getElementById('wind');
const windValue = document.getElementById('wind-value');

function announce(message) {
  status.textContent = message;
}

/** Refresh the HUD numbers from the live score. */
function updateHud() {
  const result = world.computeResult();
  hudParts.textContent = String(result.parts);
  hudStanding.textContent = `${result.standing}/${result.parts}`;
  hudHeight.textContent = `${result.heightM.toFixed(1)} m`;
  hudCollapse.textContent = `${result.collapse}%`;
  collapseFill.style.width = `${result.collapse}%`;
}

function setTool(id) {
  world.state.tool = id;
  for (const button of document.querySelectorAll('[data-tool]')) {
    button.classList.toggle('active', button.dataset.tool === id);
  }
  const tool = TOOLS.find((t) => t.id === id);
  if (tool) announce(`Alat: ${tool.label}.`);
}

function setPaused(paused) {
  world.state.paused = paused;
  playButton.textContent = paused ? '▶ Lanjut' : '⏸ Jeda';
  announce(paused ? 'Jeda.' : 'Jalan.');
}

function runShot(name) {
  const scene = stageShot(name, world);
  updateHud();
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, null, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  // The renderer owns the view transform; invert it for pointer coordinates.
  const input = createInput(canvas, (px, py, rect) => {
    const scale = Math.min(rect.width / WORLD.width, rect.height / WORLD.height);
    const ox = (rect.width - WORLD.width * scale) / 2;
    const oy = (rect.height - WORLD.height * scale) / 2;
    return { x: (px - ox) / scale, y: (py - oy) / scale };
  });
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();
  let lastPlaced = null;
  let ghost = null;
  let ropePreview = null;
  let hudTimer = 0;

  for (const button of document.querySelectorAll('[data-tool]')) {
    button.addEventListener('click', () => setTool(button.dataset.tool));
  }
  for (const button of document.querySelectorAll('[data-preset]')) {
    button.addEventListener('click', () => {
      world.preset(button.dataset.preset);
      world.state.result = null;
      screen = SCREEN_PLAY;
      updateHud();
      announce(`Preset: ${PRESETS.find((p) => p.id === button.dataset.preset)?.label}.`);
    });
  }
  playButton.addEventListener('click', () => setPaused(!world.state.paused));
  testButton.addEventListener('click', () => {
    world.startTest();
    screen = SCREEN_PLAY;
  });
  document.getElementById('btn-clear').addEventListener('click', () => {
    world.reset();
    screen = SCREEN_TITLE;
    updateHud();
    announce('Arena dibersihkan.');
  });
  gravitySlider.addEventListener('input', () => {
    world.state.gravity = Number(gravitySlider.value);
    gravityValue.textContent = `${(world.state.gravity / 1000).toFixed(1)}×`;
  });
  windSlider.addEventListener('input', () => {
    world.state.wind = Number(windSlider.value);
    windValue.textContent = windSlider.value > 0 ? `→ ${windSlider.value}` : windSlider.value < 0 ? `← ${-windSlider.value}` : '0';
  });
  gravitySlider.value = String(world.state.gravity);
  gravityValue.textContent = `${(world.state.gravity / 1000).toFixed(1)}×`;
  window.addEventListener('keydown', (event) => {
    const tool = TOOLS.find((t) => t.key === event.key);
    if (tool) setTool(tool.id);
  });

  function placeAt(x, y) {
    world.state.result = null;
    screen = SCREEN_PLAY;
    const tool = world.state.tool;
    if (tool === 'block') world.spawnBlock(x, y, 0);
    else if (tool === 'beam') world.spawnBeam(x, y, 0);
    else if (tool === 'wheel') world.spawnWheel(x, y);
    else if (tool === 'ball') world.spawnBall(x, y);
    else if (tool === 'bomb') world.explodeAt(x, y);
    else if (tool === 'erase') world.eraseAt(x, y);
    lastPlaced = { x, y };
    updateHud();
  }

  function handlePointer() {
    const pointer = input.pointer();
    const tool = world.state.tool;
    ghost = null;
    ropePreview = null;
    if (pointer.inside) {
      if (tool === 'block') ghost = { kind: 'box', x: pointer.x, y: pointer.y, w: 58, h: 58 };
      else if (tool === 'beam') ghost = { kind: 'box', x: pointer.x, y: pointer.y, w: 150, h: 20 };
      else if (tool === 'wheel') ghost = { kind: 'ball', x: pointer.x, y: pointer.y, r: 26 };
      else if (tool === 'ball') ghost = { kind: 'ball', x: pointer.x, y: pointer.y, r: 24 };
    }
    if (!pointer.down) {
      world.state.grab = null;
      const end = input.takeDragEnd();
      const start = input.dragStart();
      if (tool === 'rope' && start && end && Math.hypot(end.x - start.x, end.y - start.y) >= 30) {
        world.spawnRope(start.x, start.y, end.x, end.y);
        input.clearDragStart();
        updateHud();
      }
      return;
    }
    const start = input.dragStart();
    if (tool === 'rope' && start) {
      ropePreview = { x1: start.x, y1: start.y, x2: pointer.x, y2: pointer.y };
      return;
    }
    if (tool === 'grab') {
      if (!world.state.grab) {
        const body = world.bodyAt(pointer.x, pointer.y);
        if (body) world.state.grab = { body, x: pointer.x, y: pointer.y };
      }
      if (world.state.grab) {
        world.state.grab.x = pointer.x;
        world.state.grab.y = pointer.y;
      }
      return;
    }
    if (tool === 'bomb' || tool === 'erase') {
      placeAt(pointer.x, pointer.y);
      return;
    }
    if (lastPlaced && Math.hypot(pointer.x - lastPlaced.x, pointer.y - lastPlaced.y) < 50) return;
    placeAt(pointer.x, pointer.y);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_PAUSE) setPaused(!world.state.paused);
    if (actions & ACTION_TEST) world.startTest();
    if (actions & ACTION_CLEAR) {
      world.reset();
      screen = SCREEN_TITLE;
      updateHud();
    }
    if (actions & ACTION_FIRE) world.fireCatapult();
  }

  function step() {
    world.state.drive = input.drive();
    handlePointer();
    if (!world.state.paused) world.step(PHYSICS.step);
    if (world.state.result) screen = SCREEN_RESULT;
    else if (screen === SCREEN_RESULT) screen = SCREEN_PLAY;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    while (accumulator >= PHYSICS.step) {
      step();
      accumulator -= PHYSICS.step;
    }
    hudTimer += 1;
    if (hudTimer % 12 === 0) updateHud();
    renderer.draw(world.state, screen, ghost, ropePreview);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !world.state.paused) setPaused(true);
  });

  setTool('block');
  world.preset('tower');
  updateHud();
  announce('RUNTUH. Pilih alat, bangun, lalu tekan UJI RUNTUH.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
