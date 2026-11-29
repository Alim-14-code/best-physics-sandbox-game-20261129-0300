// RUNTUH renderer — drawing only: the world state in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred. Materials get texture and
// weight (grain, rivets, spokes, soft ground shadows), particles and explosion
// flashes show force, and the title / result panels are drawn on the canvas.
import { MATERIALS, WORLD } from './config.js';
import { boxVertices } from './physics.js';
import { mulberry32 } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_RESULT = 'result';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const clouds = [];
  const hills = [];
  const rng = mulberry32(20261129);
  for (let i = 0; i < 7; i += 1) {
    clouds.push({ x: rng() * WORLD.width, y: 40 + rng() * 130, s: 0.7 + rng() * 0.9, v: 6 + rng() * 10 });
  }
  for (let i = 0; i <= 24; i += 1) {
    hills.push(560 + Math.sin(i * 0.55) * 46 + Math.sin(i * 0.21) * 30);
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / WORLD.width, height / WORLD.height);
    view.x = (width - WORLD.width * view.scale) / 2;
    view.y = (height - WORLD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight = '600') {
    const key = `${weight}:${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawSky(time) {
    const gradient = context.createLinearGradient(0, 0, 0, WORLD.groundY);
    gradient.addColorStop(0, '#6db9e8');
    gradient.addColorStop(0.6, '#a8d8f0');
    gradient.addColorStop(1, '#e8f4da');
    context.fillStyle = gradient;
    context.fillRect(0, 0, WORLD.width, WORLD.groundY);
    // Sun.
    context.fillStyle = '#ffd94d';
    context.beginPath();
    context.arc(1120, 92, 44, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(255, 217, 77, 0.25)';
    context.beginPath();
    context.arc(1120, 92, 62, 0, Math.PI * 2);
    context.fill();
    // Drifting clouds.
    context.fillStyle = 'rgba(255, 255, 255, 0.85)';
    for (const cloud of clouds) {
      const cx = ((cloud.x + time * cloud.v) % (WORLD.width + 260)) - 130;
      context.beginPath();
      context.ellipse(cx, cloud.y, 52 * cloud.s, 20 * cloud.s, 0, 0, Math.PI * 2);
      context.ellipse(cx + 34 * cloud.s, cloud.y + 6, 36 * cloud.s, 15 * cloud.s, 0, 0, Math.PI * 2);
      context.ellipse(cx - 36 * cloud.s, cloud.y + 7, 32 * cloud.s, 13 * cloud.s, 0, 0, Math.PI * 2);
      context.fill();
    }
    // Distant hills.
    context.fillStyle = '#8fbf7f';
    context.beginPath();
    context.moveTo(0, WORLD.groundY);
    for (let i = 0; i <= 24; i += 1) {
      context.lineTo((i / 24) * WORLD.width, hills[i]);
    }
    context.lineTo(WORLD.width, WORLD.groundY);
    context.closePath();
    context.fill();
    // Ground: dirt with a grass strip.
    context.fillStyle = '#7a5230';
    context.fillRect(0, WORLD.groundY, WORLD.width, WORLD.height - WORLD.groundY);
    context.fillStyle = '#5d9b4a';
    context.fillRect(0, WORLD.groundY, WORLD.width, 14);
    context.fillStyle = '#4a7d3a';
    for (let x = 8; x < WORLD.width; x += 26) {
      context.fillRect(x, WORLD.groundY - 4, 3, 8);
    }
  }

  function drawShadow(body) {
    if (body.fixed) return;
    const heightAbove = Math.max(0, WORLD.groundY - body.y);
    const alpha = Math.max(0.05, 0.28 - heightAbove / 1400);
    const size = body.kind === 'ball' ? body.r : Math.max(body.w, body.h) / 2;
    context.fillStyle = `rgba(20, 30, 20, ${alpha.toFixed(3)})`;
    context.beginPath();
    context.ellipse(body.x, WORLD.groundY + 8, size * 0.95, 7, 0, 0, Math.PI * 2);
    context.fill();
  }

  function drawBox(body) {
    const material = MATERIALS[body.material] ?? MATERIALS.wood;
    const verts = boxVertices(body);
    context.beginPath();
    context.moveTo(verts[0].x, verts[0].y);
    for (let i = 1; i < 4; i += 1) context.lineTo(verts[i].x, verts[i].y);
    context.closePath();
    context.fillStyle = material.fill;
    context.fill();
    context.lineWidth = 3;
    context.strokeStyle = material.edge;
    context.stroke();
    // Texture: wood grain, stone speckle, metal rivets.
    context.save();
    context.clip();
    context.strokeStyle = material.grain;
    context.lineWidth = 2;
    // Grain/rivets in the body's own rotated frame.
    const c = Math.cos(body.angle);
    const s = Math.sin(body.angle);
    const local = (lx, ly) => ({ x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c });
    if (body.material === 'wood') {
      context.beginPath();
      for (const ly of [-body.h / 4, body.h / 4]) {
        const p1 = local(-body.w / 2 + 8, ly);
        const p2 = local(body.w / 2 - 8, ly);
        context.moveTo(p1.x, p1.y);
        context.lineTo(p2.x, p2.y);
      }
      context.stroke();
    } else if (body.material === 'stone') {
      context.fillStyle = material.grain;
      for (const [ox, oy] of [[-0.25, -0.2], [0.2, 0.15], [0.05, -0.3], [-0.05, 0.28]]) {
        const p = local(ox * body.w, oy * body.h);
        context.fillRect(p.x - 3, p.y - 3, 6, 6);
      }
    } else if (body.material === 'metal' || body.material === 'glass') {
      context.fillStyle = material.grain;
      for (const [ox, oy] of [[-0.38, -0.3], [0.38, -0.3], [-0.38, 0.3], [0.38, 0.3]]) {
        const p = local(ox * body.w, oy * body.h);
        context.beginPath();
        context.arc(p.x, p.y, 3, 0, Math.PI * 2);
        context.fill();
      }
    }
    context.restore();
  }

  function drawBall(body) {
    const material = MATERIALS[body.material] ?? MATERIALS.ball;
    context.beginPath();
    context.arc(body.x, body.y, body.r, 0, Math.PI * 2);
    context.fillStyle = body.color ?? material.fill;
    context.fill();
    context.lineWidth = 3;
    context.strokeStyle = material.edge;
    context.stroke();
    if (body.material === 'rubber') {
      // Wheel: hub + spokes, so spin is visible.
      context.fillStyle = '#c8ccd4';
      context.beginPath();
      context.arc(body.x, body.y, 8, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#8f959e';
      context.lineWidth = 3;
      for (let i = 0; i < 5; i += 1) {
        const a = body.angle + (i / 5) * Math.PI * 2;
        context.beginPath();
        context.moveTo(body.x, body.y);
        context.lineTo(body.x + Math.cos(a) * (body.r - 3), body.y + Math.sin(a) * (body.r - 3));
        context.stroke();
      }
    } else if (body.material === 'metal') {
      // Rope link.
      context.fillStyle = '#d7dee8';
      context.beginPath();
      context.arc(body.x, body.y, 2.5, 0, Math.PI * 2);
      context.fill();
    } else {
      // Gloss highlight.
      context.fillStyle = 'rgba(255, 255, 255, 0.35)';
      context.beginPath();
      context.arc(body.x - body.r * 0.3, body.y - body.r * 0.35, body.r * 0.32, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawJoints(state) {
    context.lineWidth = 3;
    for (const joint of state.joints) {
      if (joint.broken) continue;
      const isRope = joint.a.kind === 'ball' && joint.a.r <= 6;
      context.strokeStyle = isRope ? '#3a2e22' : '#4a4a4a';
      context.beginPath();
      context.moveTo(joint.a.x, joint.a.y);
      context.lineTo(joint.b.x, joint.b.y);
      context.stroke();
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.fillStyle = p.color;
      context.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    context.globalAlpha = 1;
    for (const f of state.flashes) {
      const t = f.life / f.maxLife;
      const gradient = context.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius);
      gradient.addColorStop(0, `rgba(255, 220, 120, ${0.85 * t})`);
      gradient.addColorStop(0.5, `rgba(242, 120, 40, ${0.45 * t})`);
      gradient.addColorStop(1, 'rgba(242, 120, 40, 0)');
      context.fillStyle = gradient;
      context.beginPath();
      context.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawPanel(title, lines, prompt, topY = null) {
    const width = 800;
    const height = 150 + lines.length * 36;
    const x = (WORLD.width - width) / 2;
    const y = topY ?? (WORLD.height - height) / 2;
    context.fillStyle = 'rgba(20, 28, 36, 0.92)';
    context.beginPath();
    context.roundRect(x, y, width, height, 16);
    context.fill();
    context.lineWidth = 3;
    context.strokeStyle = '#f2a541';
    context.stroke();
    text(title, WORLD.width / 2, y + 66, 46, '#ffffff', 'center', '800');
    lines.forEach((line, i) => {
      text(line, WORLD.width / 2, y + 118 + i * 36, 21, '#d7dee8', 'center', '500');
    });
    if (prompt) text(prompt, WORLD.width / 2, y + height - 28, 20, '#f2a541', 'center', '600');
  }

  function drawGhost(state, ghost) {
    if (!ghost || !ghost.visible) return;
    context.save();
    context.globalAlpha = 0.55;
    context.translate(ghost.x, ghost.y);
    context.rotate(ghost.angle ?? 0);
    if (ghost.kind === 'ball') {
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.arc(0, 0, ghost.r, 0, Math.PI * 2);
      context.fill();
    } else {
      context.fillStyle = '#ffffff';
      context.fillRect(-ghost.w / 2, -ghost.h / 2, ghost.w, ghost.h);
    }
    context.restore();
  }

  function drawRopePreview(ropePreview) {
    if (!ropePreview) return;
    context.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    context.lineWidth = 3;
    context.setLineDash([8, 6]);
    context.beginPath();
    context.moveTo(ropePreview.x1, ropePreview.y1);
    context.lineTo(ropePreview.x2, ropePreview.y2);
    context.stroke();
    context.setLineDash([]);
  }

  /** Paint one frame. screen: 'title' | 'play' | 'result'. ghost: placement preview. */
  function draw(state, screen, ghost, ropePreview) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#1b2a3a';
    context.fillRect(0, 0, canvas.width, canvas.height);
    const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);
    drawSky(state.time);
    for (const body of state.bodies) {
      if (!body.fixed) drawShadow(body);
    }
    drawJoints(state);
    for (const body of state.bodies) {
      if (body.fixed || body.broken) continue;
      if (body.kind === 'ball') drawBall(body);
      else drawBox(body);
    }
    drawParticles(state);
    drawGhost(state, ghost);
    drawRopePreview(ropePreview);
    if (screen === SCREEN_TITLE) {
      drawPanel('RUNTUH', [
        'Sandbox fisika: bangun menara, jembatan, dan kendaraan —',
        'lalu uji sampai runtuh. Tarik & letakkan bagian,',
        'atur gravitasi dan angin, lalu tekan UJI RUNTUH.',
      ], 'Pilih preset atau mulai membangun');
    } else if (screen === SCREEN_RESULT && state.result) {
      const r = state.result;
      drawPanel(r.verdict, [
        `Tinggi bertahan: ${r.heightM.toFixed(1)} m   •   Bagian berdiri: ${r.standing}/${r.parts}`,
        `Keruntuhan: ${r.collapse}%   •   Rekor tinggi: ${r.bestHeight.toFixed(1)} m`,
      ], 'Tekan T untuk uji lagi, atau bangun ulang', 72);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
