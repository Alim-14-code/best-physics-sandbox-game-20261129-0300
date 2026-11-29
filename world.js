// RUNTUH world — the game's state and rules, with no drawing and no browser in it:
// spawning parts, the four preset scenes, explosions, particles, the collapse test
// and the score (height held, parts standing, collapse meter).
import { BALL_COLORS, MATERIALS, PHYSICS, WORLD } from './config.js';
import { createBody, createJoint, explode, stepPhysics } from './physics.js';
import { randomInt, randomPick } from './random.js';

export const TEST_SECONDS = 4;

function groundBody() {
  return createBody({
    kind: 'box', x: WORLD.width / 2, y: WORLD.groundY + 80, w: WORLD.width + 400, h: 160,
    material: MATERIALS.stone, materialName: 'stone', fixed: true, group: -1,
  });
}

function wallBody(x) {
  return createBody({
    kind: 'box', x, y: WORLD.height / 2, w: 40, h: WORLD.height * 2,
    material: MATERIALS.stone, materialName: 'stone', fixed: true, group: -1,
  });
}

export function createWorld(random) {
  const state = {
    bodies: [],
    joints: [],
    particles: [],
    flashes: [],
    gravity: PHYSICS.gravityDefault,
    wind: 0,
    paused: false,
    tool: 'block',
    drive: 0,
    shake: 0,
    testTimer: 0,
    testRunning: false,
    result: null,
    bestHeight: 0,
    placed: 0,
    time: 0,
  };

  function addStaticBounds() {
    state.bodies.push(groundBody(), wallBody(WORLD.wallLeft), wallBody(WORLD.wallRight));
  }

  function reset() {
    state.bodies = [];
    state.joints = [];
    state.particles = [];
    state.flashes = [];
    state.testTimer = 0;
    state.testRunning = false;
    state.result = null;
    state.bestHeight = 0;
    state.placed = 0;
    state.time = 0;
    state.shake = 0;
    addStaticBounds();
  }

  function dynamicBodies() {
    return state.bodies.filter((b) => !b.fixed && !b.broken);
  }

  function addBody(body) {
    if (dynamicBodies().length >= PHYSICS.maxBodies) return null;
    state.bodies.push(body);
    state.placed += 1;
    return body;
  }

  function spawnBlock(x, y, angle = 0, materialName = 'wood', size = 0) {
    const s = size > 0 ? size : 54 + random() * 10;
    return addBody(createBody({
      kind: 'box', x, y, w: s, h: s, angle,
      material: MATERIALS[materialName], materialName, group: 1,
    }));
  }

  function spawnBeam(x, y, angle = 0, materialName = 'wood', width = 150) {
    return addBody(createBody({
      kind: 'box', x, y, w: width, h: 20, angle,
      material: MATERIALS[materialName], materialName, group: 1,
    }));
  }

  function spawnWheel(x, y) {
    return addBody(createBody({
      kind: 'ball', x, y, r: 26,
      material: MATERIALS.rubber, materialName: 'rubber', group: 1,
    }));
  }

  function spawnBall(x, y) {
    const color = randomPick(random, BALL_COLORS);
    const body = addBody(createBody({
      kind: 'ball', x, y, r: 20 + random() * 8,
      material: MATERIALS.ball, materialName: 'ball', group: 1,
    }));
    if (body) body.color = color;
    return body;
  }

  function spawnRope(x1, y1, x2, y2) {
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length < 30) return null;
    const segments = Math.max(3, Math.min(14, Math.round(length / 26)));
    const anchor = createBody({
      kind: 'ball', x: x1, y: y1, r: 4,
      material: MATERIALS.metal, materialName: 'metal', fixed: true, group: 2,
    });
    state.bodies.push(anchor);
    let previous = anchor;
    let prevX = x1;
    let prevY = y1;
    for (let i = 1; i <= segments; i += 1) {
      const t = i / segments;
      const x = x1 + (x2 - x1) * t;
      const y = y1 + (y2 - y1) * t;
      const link = addBody(createBody({
        kind: 'ball', x, y, r: 6,
        material: MATERIALS.metal, materialName: 'metal', group: 2,
      }));
      if (!link) break;
      state.joints.push(createJoint(previous, link, prevX - previous.x, prevY - previous.y, 0, 0, { breakForce: 900 }));
      previous = link;
      prevX = x;
      prevY = y;
    }
    return previous;
  }

  function explodeAt(x, y) {
    const hit = explode(state.bodies, state.joints, x, y, 190, 6200);
    state.flashes.push({ x, y, radius: 190, life: 0.35, maxLife: 0.35 });
    for (let i = 0; i < 26; i += 1) {
      const a = random() * Math.PI * 2;
      const speed = 120 + random() * 420;
      state.particles.push({
        x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 120,
        life: 0.4 + random() * 0.5, maxLife: 0.9, size: 3 + random() * 5,
        color: randomPick(random, ['#f2a541', '#e4572e', '#7d7d7d', '#3a3a3a']),
      });
    }
    state.shake = Math.max(state.shake, 14);
    return hit.length;
  }

  function eraseAt(x, y) {
    let best = null;
    let bestDist = 70;
    for (const body of dynamicBodies()) {
      const d = Math.hypot(body.x - x, body.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = body;
      }
    }
    if (!best) return false;
    best.broken = true;
    for (const joint of state.joints) {
      if (joint.a === best || joint.b === best) joint.broken = true;
    }
    return true;
  }

  function bodyAt(x, y) {
    let best = null;
    let bestDist = 60;
    for (const body of dynamicBodies()) {
      const d = Math.hypot(body.x - x, body.y - y);
      const reach = body.kind === 'ball' ? body.r + 14 : Math.hypot(body.w, body.h) / 2;
      if (d < Math.max(bestDist, reach) && d < reach + 30) {
        bestDist = d;
        best = body;
      }
    }
    return best;
  }

  // ---- presets ----

  function presetTower() {
    const cx = WORLD.width / 2;
    const base = WORLD.groundY;
    // A pyramid of fixed 56 px blocks: each level sits exactly on the one
    // below, so the tower stands still until something knocks it.
    for (let level = 0; level < 7; level += 1) {
      const count = 7 - level;
      const y = base - 28 - level * 56;
      for (let i = 0; i < count; i += 1) {
        const x = cx + (i - (count - 1) / 2) * 58 + (random() - 0.5) * 2;
        spawnBlock(x, y, (random() - 0.5) * 0.015, level % 2 === 0 ? 'wood' : 'stone', 56);
      }
    }
    // A beam cap and two balls on the crown.
    spawnBeam(cx, base - 7 * 56 - 10, 0, 'wood', 170);
    spawnBall(cx - 40, base - 7 * 56 - 44);
    spawnBall(cx + 50, base - 7 * 56 - 44);
    spawnWheel(cx - 170, base - 26);
    spawnWheel(cx + 180, base - 26);
  }

  function presetBridge() {
    const gapY = WORLD.groundY;
    // Stone pillars on both banks.
    for (const px of [300, 980]) {
      for (let i = 0; i < 4; i += 1) {
        spawnBlock(px, gapY - 28 - i * 56, 0, 'stone', 56);
      }
    }
    // The deck is two rigid beams resting on the pillar tops and meeting in
    // the middle, where one weak link holds them together: the deck stands on
    // its own, but a heavy vehicle crossing the middle snaps the link and the
    // two halves give way. Each link is two distance joints with a wide
    // vertical spread, so the pair resists rotation.
    function link(a, b, ax, ay, bx, by, breakForce) {
      state.joints.push(createJoint(a, b, ax, ay - 40, bx, by - 40, { breakForce }));
      state.joints.push(createJoint(a, b, ax, ay + 40, bx, by + 40, { breakForce }));
    }
    const leftBeam = spawnBeam(470, gapY - 234, 0, 'wood', 340);
    const rightBeam = spawnBeam(810, gapY - 234, 0, 'wood', 340);
    if (leftBeam && rightBeam) link(leftBeam, rightBeam, 168, 0, -168, 0, 700);
    // Anchor the deck ends to the pillar tops.
    const pillarL = state.bodies.find((b) => b.materialName === 'stone' && Math.abs(b.x - 300) < 5 && b.y < gapY - 150);
    const pillarR = state.bodies.find((b) => b.materialName === 'stone' && Math.abs(b.x - 980) < 5 && b.y < gapY - 150);
    if (leftBeam && pillarL) link(pillarL, leftBeam, 0, -24, -168, 0, 500);
    if (rightBeam && pillarR) link(pillarR, rightBeam, 0, -24, 168, 0, 500);
  }

  function presetCatapult() {
    const baseX = 260;
    const baseY = WORLD.groundY;
    // Fulcrum + base blocks.
    spawnBlock(baseX, baseY - 28, 0, 'stone', 56);
    spawnBlock(baseX - 60, baseY - 28, 0, 'stone', 56);
    spawnBlock(baseX + 60, baseY - 28, 0, 'stone', 56);
    const fulcrum = spawnBlock(baseX, baseY - 84, 0, 'stone', 56);
    // Arm tilted with the ball end down; the counterweight sits on the high end.
    const arm = spawnBeam(baseX + 40, baseY - 130, 0.3, 'wood', 150);
    const weight = spawnBlock(baseX - 31, baseY - 178, 0, 'stone', 56);
    const shot = spawnBall(baseX + 125, baseY - 108);
    if (arm && fulcrum) state.joints.push(createJoint(fulcrum, arm, 0, -24, -30, 0, { breakForce: 800 }));
    if (arm && weight) state.joints.push(createJoint(arm, weight, -104, -8, 0, 24, { breakForce: 800 }));
    if (arm && shot) state.joints.push(createJoint(arm, shot, 104, 8, 0, 0, { breakForce: 30 }));
    state.catapult = { arm, shot, fired: false };
  }

  function fireCatapult() {
    const cat = state.catapult;
    if (!cat || cat.fired || !cat.arm) return;
    cat.fired = true;
    // The arm swings up; the ball leaves the cup on a high arc to the right.
    cat.arm.angVel = -6;
    if (cat.shot) {
      for (const joint of state.joints) {
        if ((joint.a === cat.arm && joint.b === cat.shot) || (joint.a === cat.shot && joint.b === cat.arm)) joint.broken = true;
      }
      cat.shot.vx = 560;
      cat.shot.vy = -740;
    }
  }

  function presetVehicle() {
    const x = 300;
    const y = WORLD.groundY;
    const chassis = spawnBeam(x, y - 62, 0, 'metal');
    const cabin = spawnBlock(x - 20, y - 110, 0, 'glass');
    const wheelL = spawnWheel(x - 52, y - 26);
    const wheelR = spawnWheel(x + 52, y - 26);
    if (chassis && wheelL) state.joints.push(createJoint(chassis, wheelL, -52, 0, 0, 0, { breakForce: 600 }));
    if (chassis && wheelR) state.joints.push(createJoint(chassis, wheelR, 52, 0, 0, 0, { breakForce: 600 }));
    if (chassis && cabin) state.joints.push(createJoint(chassis, cabin, -20, -8, 0, 26, { breakForce: 600 }));
    state.vehicle = { wheels: [wheelL, wheelR].filter(Boolean), chassis };
  }

  /** A vehicle standing on the bridge deck, for the play screenshot: it drives right. */
  function presetVehicleOnBridge() {
    const x = 380;
    const y = WORLD.groundY - 244;
    const chassis = spawnBeam(x, y - 62, 0, 'metal');
    const cabin = spawnBlock(x - 20, y - 110, 0, 'glass');
    const wheelL = spawnWheel(x - 52, y - 26);
    const wheelR = spawnWheel(x + 52, y - 26);
    if (chassis && wheelL) state.joints.push(createJoint(chassis, wheelL, -52, 0, 0, 0, { breakForce: 600 }));
    if (chassis && wheelR) state.joints.push(createJoint(chassis, wheelR, 52, 0, 0, 0, { breakForce: 600 }));
    if (chassis && cabin) state.joints.push(createJoint(chassis, cabin, -20, -8, 0, 26, { breakForce: 600 }));
    state.vehicle = { wheels: [wheelL, wheelR].filter(Boolean), chassis };
  }

  function preset(name) {
    reset();
    if (name === 'tower') presetTower();
    else if (name === 'bridge') presetBridge();
    else if (name === 'catapult') presetCatapult();
    else if (name === 'vehicle') presetVehicle();
  }

  // ---- scoring ----

  function isStanding(body) {
    const dx = Math.abs(body.x - body.spawnX);
    const dy = Math.abs(body.y - body.spawnY);
    let da = Math.abs(body.angle - body.spawnAngle) % (Math.PI * 2);
    if (da > Math.PI) da = Math.PI * 2 - da;
    return dx < 45 && dy < 45 && da < 0.6;
  }

  /** Visible result of the player's construction: height held, parts standing, collapse. */
  function computeResult() {
    const parts = dynamicBodies().filter((b) => b.group === 1);
    let standing = 0;
    let top = WORLD.groundY;
    for (const body of parts) {
      if (!isStanding(body)) continue;
      standing += 1;
      const bodyTop = body.kind === 'ball' ? body.y - body.r : body.y - Math.hypot(body.w, body.h) / 2;
      if (bodyTop < top) top = bodyTop;
    }
    const heightPx = Math.max(0, WORLD.groundY - top);
    const heightM = heightPx / 40;
    const collapse = parts.length === 0 ? 0 : Math.round((1 - standing / parts.length) * 100);
    const verdict = parts.length === 0
      ? 'Bangun dulu, bos.'
      : collapse <= 10 && heightM >= 4
        ? 'KOKOH! Menara baja.'
        : collapse <= 35
          ? 'Lumayan kokoh.'
          : collapse <= 70
            ? 'Goyang… hampir runtuh.'
            : 'RUNTUH! Bangun lagi.';
    if (heightM > state.bestHeight) state.bestHeight = heightM;
    return { parts: parts.length, standing, heightM, collapse, verdict, bestHeight: state.bestHeight };
  }

  function startTest() {
    if (state.testRunning) return;
    state.testRunning = true;
    state.testTimer = TEST_SECONDS;
    state.result = null;
    state.wind = 420;
    state.shake = 10;
  }

  function finishTest() {
    state.testRunning = false;
    state.wind = 0;
    state.result = computeResult();
  }

  // ---- stepping ----

  function step(dt) {
    state.time += dt;
    if (state.testRunning) {
      state.testTimer -= dt;
      if (state.testTimer <= 0) finishTest();
    }
    for (const body of dynamicBodies()) {
      if (state.vehicle && state.vehicle.wheels.includes(body)) body.drive = state.drive;
    }
    // Mouse grab: pull the held body toward the pointer with a strong spring.
    if (state.grab && state.grab.body && !state.grab.body.broken && !state.grab.body.fixed) {
      const b = state.grab.body;
      const pull = Math.min(1, 12 * dt);
      b.vx += (Math.max(-900, Math.min(900, (state.grab.x - b.x) * 10)) - b.vx) * pull;
      b.vy += (Math.max(-900, Math.min(900, (state.grab.y - b.y) * 10)) - b.vy) * pull;
      b.angVel *= 0.9;
    }
    // Two half-steps: the smaller intrusion per step keeps tall stacks and
    // long beams from slowly sinking while the solver catches up.
    stepPhysics(state.bodies, state.joints, dt / 2, state.gravity, state.wind);
    stepPhysics(state.bodies, state.joints, dt / 2, state.gravity, state.wind);
    for (const p of state.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 900 * dt;
    }
    state.particles = state.particles.filter((p) => p.life > 0);
    for (const f of state.flashes) f.life -= dt;
    state.flashes = state.flashes.filter((f) => f.life > 0);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 30);
    // Falling out of the world is a loss, not a leak: drop it.
    for (const body of dynamicBodies()) {
      if (body.y > WORLD.height + 200) body.broken = true;
    }
  }

  reset();
  return {
    state,
    reset,
    preset,
    step,
    spawnBlock,
    spawnBeam,
    spawnWheel,
    spawnBall,
    spawnRope,
    explodeAt,
    eraseAt,
    bodyAt,
    computeResult,
    startTest,
    finishTest,
    fireCatapult,
    presetVehicleOnBridge,
    dynamicBodies,
  };
}
