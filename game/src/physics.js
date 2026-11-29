// RUNTUH physics — a small custom 2D rigid-body engine, no library.
// Boxes and circles, gravity, SAT box-box collision with a clipped contact manifold,
// circle-box and circle-circle collision, sequential-impulse solving with friction
// and restitution, distance joints (ropes, axles, catapult arms) that can snap,
// and radial explosions. All units are pixels, kilograms-ish and seconds.
import { PHYSICS } from './config.js';

let nextId = 1;

/**
 * Contact skin, in pixels: a pair counts as touching while its gap is at most
 * this wide, with a negative depth. The velocity solver then cancels the fall
 * before the bodies overlap at all, so a resting stack never breathes down
 * one gap-step at a time; positional correction still only runs on real
 * penetration (depth over the slop).
 */
const SKIN = 2;

/** Create a body. kind 'box' uses w/h, kind 'ball' uses r. Fixed bodies never move. */
export function createBody(options) {
  const material = options.material;
  const body = {
    id: nextId,
    kind: options.kind,
    material: options.materialName,
    materialName: options.materialName,
    x: options.x,
    y: options.y,
    vx: 0,
    vy: 0,
    angle: options.angle ?? 0,
    angVel: 0,
    w: options.w ?? 0,
    h: options.h ?? 0,
    r: options.r ?? 0,
    restitution: material.restitution,
    friction: material.friction,
    fixed: options.fixed ?? false,
    // Spawn pose, for the standing/collapse score.
    spawnX: options.x,
    spawnY: options.y,
    spawnAngle: options.angle ?? 0,
    // Bookkeeping the world fills in.
    group: options.group ?? 0,
    drive: 0,
    broken: false,
  };
  nextId += 1;
  const area = body.kind === 'ball' ? Math.PI * body.r * body.r : body.w * body.h;
  body.mass = area * material.density;
  body.invMass = body.fixed ? 0 : 1 / body.mass;
  const inertia = body.kind === 'ball'
    ? 0.5 * body.mass * body.r * body.r
    : (body.mass * (body.w * body.w + body.h * body.h)) / 12;
  body.inertia = inertia;
  body.invInertia = body.fixed ? 0 : 1 / inertia;
  return body;
}

/** World-space corners of a box body, in order. */
export function boxVertices(body) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  const hw = body.w / 2;
  const hh = body.h / 2;
  return [
    { x: body.x + (-hw * c - -hh * s), y: body.y + (-hw * s + -hh * c) },
    { x: body.x + (hw * c - -hh * s), y: body.y + (hw * s + -hh * c) },
    { x: body.x + (hw * c - hh * s), y: body.y + (hw * s + hh * c) },
    { x: body.x + (-hw * c - hh * s), y: body.y + (-hw * s + hh * c) },
  ];
}

/** A distance joint between two anchor points on two bodies. rest 0 pins them together. */
export function createJoint(a, b, ax, ay, bx, by, options = {}) {
  const dx = (b.x + bx) - (a.x + ax);
  const dy = (b.y + by) - (a.y + ay);
  return {
    a,
    b,
    ax,
    ay,
    bx,
    by,
    rest: options.rest ?? Math.hypot(dx, dy),
    breakForce: options.breakForce ?? Infinity,
    broken: false,
    maxImpulse: 0,
  };
}

/** Rotate a local offset by a body's angle. */
function rotate(offsetX, offsetY, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: offsetX * c - offsetY * s, y: offsetX * s + offsetY * c };
}

function cross2(ax, ay, bx, by) {
  return ax * by - ay * bx;
}

/** Velocity of a point on a body (linear + angular at the offset). */
function pointVelocity(body, rx, ry) {
  return { x: body.vx - body.angVel * ry, y: body.vy + body.angVel * rx };
}

function applyImpulse(body, ix, iy, rx, ry) {
  if (body.invMass === 0) return;
  body.vx += ix * body.invMass;
  body.vy += iy * body.invMass;
  body.angVel += body.invInertia * cross2(rx, ry, ix, iy);
}

// ---- collision detection: each returns contacts {px, py, nx, ny, depth} ----

function collideCircleCircle(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distSq = dx * dx + dy * dy;
  const radii = a.r + b.r + SKIN;
  if (distSq >= radii * radii || distSq === 0) return [];
  const dist = Math.sqrt(distSq);
  return [{
    px: a.x + (dx / dist) * a.r,
    py: a.y + (dy / dist) * a.r,
    nx: dx / dist,
    ny: dy / dist,
    depth: a.r + b.r - dist,
  }];
}

function collideCircleBox(circle, box) {
  const c = Math.cos(-box.angle);
  const s = Math.sin(-box.angle);
  const dx = circle.x - box.x;
  const dy = circle.y - box.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  const hw = box.w / 2;
  const hh = box.h / 2;
  // Centre inside the box: push out along the shallowest face, not toward the
  // closest point (that direction points into the box).
  if (Math.abs(lx) <= hw && Math.abs(ly) <= hh) {
    const px = hw - Math.abs(lx);
    const py = hh - Math.abs(ly);
    let nx;
    let ny;
    let depth;
    let fx;
    let fy;
    if (px < py) {
      nx = lx >= 0 ? 1 : -1;
      ny = 0;
      depth = circle.r + px;
      fx = nx * hw;
      fy = ly;
    } else {
      nx = 0;
      ny = ly >= 0 ? 1 : -1;
      depth = circle.r + py;
      fx = lx;
      fy = ny * hh;
    }
    const wc = Math.cos(box.angle);
    const ws = Math.sin(box.angle);
    return [{
      px: box.x + fx * wc - fy * ws,
      py: box.y + fx * ws + fy * wc,
      nx: nx * wc - ny * ws,
      ny: nx * ws + ny * wc,
      depth,
    }];
  }
  const cx = Math.max(-hw, Math.min(hw, lx));
  const cy = Math.max(-hh, Math.min(hh, ly));
  const ddx = lx - cx;
  const ddy = ly - cy;
  const distSq = ddx * ddx + ddy * ddy;
  if (distSq > (circle.r + SKIN) * (circle.r + SKIN)) return [];
  let nx;
  let ny;
  let depth;
  if (distSq > 1e-9) {
    const dist = Math.sqrt(distSq);
    nx = ddx / dist;
    ny = ddy / dist;
    depth = circle.r - dist;
  } else {
    // Centre exactly on the box edge: push out along the shallowest axis.
    const px = hw - Math.abs(lx);
    const py = hh - Math.abs(ly);
    if (px < py) {
      nx = lx >= 0 ? 1 : -1;
      ny = 0;
      depth = circle.r + px;
    } else {
      nx = 0;
      ny = ly >= 0 ? 1 : -1;
      depth = circle.r + py;
    }
  }
  const wc = Math.cos(box.angle);
  const ws = Math.sin(box.angle);
  const worldNx = nx * wc - ny * ws;
  const worldNy = nx * ws + ny * wc;
  const closestX = box.x + (cx * wc - cy * ws);
  const closestY = box.y + (cx * ws + cy * wc);
  return [{ px: closestX, py: closestY, nx: worldNx, ny: worldNy, depth }];
}

/** Clip a segment against the half-plane dot(n, p) <= offset; returns 0-2 points. */
function clipSegment(p1, p2, nx, ny, offset) {
  const d1 = nx * p1.x + ny * p1.y - offset;
  const d2 = nx * p2.x + ny * p2.y - offset;
  const out = [];
  if (d1 <= 0) out.push(p1);
  if (d2 <= 0) out.push(p2);
  if (d1 * d2 < 0) {
    const t = d1 / (d1 - d2);
    out.push({ x: p1.x + (p2.x - p1.x) * t, y: p1.y + (p2.y - p1.y) * t });
  }
  return out;
}

function collideBoxBox(a, b) {
  const axes = [];
  const ca = Math.cos(a.angle);
  const sa = Math.sin(a.angle);
  const cb = Math.cos(b.angle);
  const sb = Math.sin(b.angle);
  axes.push({ x: ca, y: sa, owner: a });
  axes.push({ x: -sa, y: ca, owner: a });
  axes.push({ x: cb, y: sb, owner: b });
  axes.push({ x: -sb, y: cb, owner: b });
  const vertsA = boxVertices(a);
  const vertsB = boxVertices(b);
  let bestOverlap = Infinity;
  let bestAxis = null;
  for (const axis of axes) {
    let minA = Infinity;
    let maxA = -Infinity;
    let minB = Infinity;
    let maxB = -Infinity;
    for (const v of vertsA) {
      const p = v.x * axis.x + v.y * axis.y;
      if (p < minA) minA = p;
      if (p > maxA) maxA = p;
    }
    for (const v of vertsB) {
      const p = v.x * axis.x + v.y * axis.y;
      if (p < minB) minB = p;
      if (p > maxB) maxB = p;
    }
    const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (overlap <= -SKIN) return [];
    if (overlap < bestOverlap) {
      bestOverlap = overlap;
      bestAxis = axis;
    }
  }
  // Reference face: the box that owns the least-penetration axis.
  const ref = bestAxis.owner;
  const inc = ref === a ? b : a;
  const centreDelta = { x: inc.x - ref.x, y: inc.y - ref.y };
  let nx = bestAxis.x;
  let ny = bestAxis.y;
  if (nx * centreDelta.x + ny * centreDelta.y < 0) {
    nx = -nx;
    ny = -ny;
  }
  const refVerts = boxVertices(ref);
  const incVerts = boxVertices(inc);
  // Reference face = the face whose outward normal best matches (nx, ny).
  // Edge i runs from vertex i to vertex i+1, so the normals are top, right,
  // bottom, left in that order.
  let faceIndex = 0;
  let faceDot = -Infinity;
  const faceNormals = [
    { x: -Math.sin(ref.angle), y: -Math.cos(ref.angle) },
    { x: Math.cos(ref.angle), y: Math.sin(ref.angle) },
    { x: Math.sin(ref.angle), y: Math.cos(ref.angle) },
    { x: -Math.cos(ref.angle), y: -Math.sin(ref.angle) },
  ];
  for (let i = 0; i < 4; i += 1) {
    const d = faceNormals[i].x * nx + faceNormals[i].y * ny;
    if (d > faceDot) {
      faceDot = d;
      faceIndex = i;
    }
  }
  const refFace = [refVerts[faceIndex], refVerts[(faceIndex + 1) % 4]];
  // Incident face = the face most anti-parallel to the reference normal.
  let incIndex = 0;
  let incDot = Infinity;
  const incNormals = [
    { x: -Math.sin(inc.angle), y: -Math.cos(inc.angle) },
    { x: Math.cos(inc.angle), y: Math.sin(inc.angle) },
    { x: Math.sin(inc.angle), y: Math.cos(inc.angle) },
    { x: -Math.cos(inc.angle), y: -Math.sin(inc.angle) },
  ];
  for (let i = 0; i < 4; i += 1) {
    const d = incNormals[i].x * nx + incNormals[i].y * ny;
    if (d < incDot) {
      incDot = d;
      incIndex = i;
    }
  }
  const incFace = [incVerts[incIndex], incVerts[(incIndex + 1) % 4]];
  // Clip the incident face against the reference face's side planes.
  const refCentre = { x: (refFace[0].x + refFace[1].x) / 2, y: (refFace[0].y + refFace[1].y) / 2 };
  const tangent = { x: -ny, y: nx };
  const refOffset = nx * refCentre.x + ny * refCentre.y;
  const tan0 = tangent.x * refFace[0].x + tangent.y * refFace[0].y;
  const tan1 = tangent.x * refFace[1].x + tangent.y * refFace[1].y;
  const tanMin = Math.min(tan0, tan1);
  const tanMax = Math.max(tan0, tan1);
  let clipped = clipSegment(incFace[0], incFace[1], tangent.x, tangent.y, tanMax);
  if (clipped.length === 2) clipped = clipSegment(clipped[0], clipped[1], -tangent.x, -tangent.y, -tanMin);
  const contacts = [];
  for (const p of clipped) {
    const separation = nx * p.x + ny * p.y - refOffset;
    if (separation <= SKIN) {
      contacts.push({ px: p.x, py: p.y, nx, ny, depth: -separation });
    }
  }
  return contacts;
}

/** Contacts between two bodies, with every normal pointing from `a` to `b`. */
export function collide(a, b) {
  let contacts;
  if (a.kind === 'ball' && b.kind === 'ball') contacts = collideCircleCircle(a, b);
  else if (a.kind === 'ball') contacts = collideCircleBox(a, b);
  else if (b.kind === 'ball') contacts = collideCircleBox(b, a);
  else contacts = collideBoxBox(a, b);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  for (const contact of contacts) {
    if (contact.nx * dx + contact.ny * dy < 0) {
      contact.nx = -contact.nx;
      contact.ny = -contact.ny;
    }
  }
  return contacts;
}

// ---- solving ----

function solveContact(contact, a, b, dt) {
  const rxA = contact.px - a.x;
  const ryA = contact.py - a.y;
  const rxB = contact.px - b.x;
  const ryB = contact.py - b.y;
  const velA = pointVelocity(a, rxA, ryA);
  const velB = pointVelocity(b, rxB, ryB);
  const rvx = velB.x - velA.x;
  const rvy = velB.y - velA.y;
  const vn = rvx * contact.nx + rvy * contact.ny;
  const rnA = cross2(rxA, ryA, contact.nx, contact.ny);
  const rnB = cross2(rxB, ryB, contact.nx, contact.ny);
  const kn = a.invMass + b.invMass + a.invInertia * rnA * rnA + b.invInertia * rnB * rnB;
  if (kn === 0) return;
  const restitution = Math.max(a.restitution, b.restitution);
  // Restitution bounce for a hard hit, plus Baumgarte penetration bias: the
  // separating velocity that clears the overlap. The bias goes through the
  // same coupled solve as the velocity, so a stack of blocks shares the
  // correction instead of cancelling it contact by contact.
  const bounce = vn < -PHYSICS.restitutionThreshold ? -restitution * vn : 0;
  const penetration = Math.max(0, contact.depth - PHYSICS.positionSlop);
  const bias = bounce + (0.2 / dt) * penetration;
  let jn = (-(vn - bias)) / kn;
  const oldJn = contact.jn ?? 0;
  const newJn = Math.max(0, oldJn + jn);
  jn = newJn - oldJn;
  contact.jn = newJn;
  applyImpulse(a, -jn * contact.nx, -jn * contact.ny, rxA, ryA);
  applyImpulse(b, jn * contact.nx, jn * contact.ny, rxB, ryB);
  // Friction, clamped by the accumulated normal impulse.
  const velA2 = pointVelocity(a, rxA, ryA);
  const velB2 = pointVelocity(b, rxB, ryB);
  const tx = -contact.ny;
  const ty = contact.nx;
  const vt = (velB2.x - velA2.x) * tx + (velB2.y - velA2.y) * ty;
  const rtA = cross2(rxA, ryA, tx, ty);
  const rtB = cross2(rxB, ryB, tx, ty);
  const kt = a.invMass + b.invMass + a.invInertia * rtA * rtA + b.invInertia * rtB * rtB;
  if (kt === 0) return;
  const mu = Math.sqrt(a.friction * b.friction);
  let jt = -vt / kt;
  const oldJt = contact.jt ?? 0;
  const maxJt = mu * newJn;
  const newJt = Math.max(-maxJt, Math.min(maxJt, oldJt + jt));
  jt = newJt - oldJt;
  contact.jt = newJt;
  applyImpulse(a, -jt * tx, -jt * ty, rxA, ryA);
  applyImpulse(b, jt * tx, jt * ty, rxB, ryB);
}

function solveJoint(joint, dt) {
  const { a, b } = joint;
  if (a.invMass === 0 && b.invMass === 0) return;
  const ra = rotate(joint.ax, joint.ay, a.angle);
  const rb = rotate(joint.bx, joint.by, b.angle);
  const pax = a.x + ra.x;
  const pay = a.y + ra.y;
  const pbx = b.x + rb.x;
  const pby = b.y + rb.y;
  let dx = pbx - pax;
  let dy = pby - pay;
  const dist = Math.hypot(dx, dy);
  if (dist === 0) return;
  dx /= dist;
  dy /= dist;
  const velA = pointVelocity(a, ra.x, ra.y);
  const velB = pointVelocity(b, rb.x, rb.y);
  const vn = (velB.x - velA.x) * dx + (velB.y - velA.y) * dy;
  const rnA = cross2(ra.x, ra.y, dx, dy);
  const rnB = cross2(rb.x, rb.y, dx, dy);
  const k = a.invMass + b.invMass + a.invInertia * rnA * rnA + b.invInertia * rnB * rnB;
  if (k === 0) return;
  const bias = (0.2 / dt) * (dist - joint.rest);
  const lambda = (-vn - bias) / k;
  joint.maxImpulse = Math.max(joint.maxImpulse, Math.abs(lambda));
  applyImpulse(a, -lambda * dx, -lambda * dy, ra.x, ra.y);
  applyImpulse(b, lambda * dx, lambda * dy, rb.x, rb.y);
}

/** Advance every body one fixed step: forces, integration, contacts, joints. */
export function stepPhysics(bodies, joints, dt, gravity, wind) {
  for (const body of bodies) {
    if (body.fixed || body.broken) continue;
    body.vy += gravity * dt;
    body.vx += wind * dt;
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    body.angle += body.angVel * dt;
    body.vx *= 0.999;
    body.vy *= 0.999;
    body.angVel *= 0.995;
  }
  const contacts = [];
  for (let i = 0; i < bodies.length; i += 1) {
    for (let j = i + 1; j < bodies.length; j += 1) {
      const a = bodies[i];
      const b = bodies[j];
      if (a.broken || b.broken) continue;
      if (a.invMass === 0 && b.invMass === 0) continue;
      // Cheap broadphase: bounding circles, with the contact skin added.
      const ra = a.kind === 'ball' ? a.r : Math.hypot(a.w, a.h) / 2;
      const rb = b.kind === 'ball' ? b.r : Math.hypot(b.w, b.h) / 2;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const reach = ra + rb + SKIN;
      if (dx * dx + dy * dy > reach * reach) continue;
      const found = collide(a, b);
      for (const contact of found) {
        contact.a = a;
        contact.b = b;
        contact.jn = 0;
        contact.jt = 0;
        contacts.push(contact);
      }
    }
  }
  for (let iter = 0; iter < PHYSICS.contactIterations; iter += 1) {
    for (const contact of contacts) solveContact(contact, contact.a, contact.b, dt);
  }
  for (const joint of joints) joint.maxImpulse = 0;
  for (let iter = 0; iter < PHYSICS.jointIterations; iter += 1) {
    for (const joint of joints) {
      if (!joint.broken) solveJoint(joint, dt);
    }
  }
  for (const joint of joints) {
    if (!joint.broken && joint.maxImpulse > joint.breakForce) joint.broken = true;
  }
  // Wheel drive, applied after the solve so contact friction cannot cancel
  // the motor: the wheel spins at its target and the friction then rolls the
  // vehicle forward at that speed.
  for (const body of bodies) {
    if (body.drive !== 0 && body.kind === 'ball' && !body.fixed && !body.broken) {
      const target = body.drive * 9;
      body.angVel += (target - body.angVel) * 0.4;
    }
  }
}

/** Radial blast: push bodies away, spin them, snap nearby joints. Returns bodies hit. */
export function explode(bodies, joints, x, y, radius, power) {
  const hit = [];
  for (const body of bodies) {
    if (body.fixed || body.broken) continue;
    const dx = body.x - x;
    const dy = body.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist > radius) continue;
    const falloff = 1 - dist / radius;
    const nx = dist > 1 ? dx / dist : 0;
    const ny = dist > 1 ? dy / dist : -1;
    const impulse = power * falloff;
    body.vx += nx * impulse * body.invMass * body.mass * 0.12;
    body.vy += ny * impulse * body.invMass * body.mass * 0.12 - impulse * 0.25;
    body.angVel += (Math.random() - 0.5) * 14 * falloff;
    hit.push(body);
  }
  for (const joint of joints) {
    if (joint.broken) continue;
    const mx = (joint.a.x + joint.b.x) / 2;
    const my = (joint.a.y + joint.b.y) / 2;
    if (Math.hypot(mx - x, my - y) < radius * 0.9) joint.broken = true;
  }
  return hit;
}
