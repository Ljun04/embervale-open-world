// render.js — painting Embervale: pre-rendered terrain, roads and bridges,
// then every prop, building and creature drawn with soft shadows and warm light.

import { WORLD_W, WORLD_H, BIOME_COLORS, PLACES, ROADS, BRIDGES, biomeAt, waterAt, mulberry32 } from './world.js';

const TILE = 25;

/** Paint the whole vale once onto an offscreen canvas; the frame loop just blits it. */
export function paintTerrain() {
  const c = document.createElement('canvas');
  c.width = WORLD_W / 2; c.height = WORLD_H / 2;
  const g = c.getContext('2d');
  const rnd = mulberry32(4242);
  for (let ty = 0; ty < WORLD_H / TILE; ty++) {
    for (let tx = 0; tx < WORLD_W / TILE; tx++) {
      const x = tx * TILE + TILE / 2, y = ty * TILE + TILE / 2;
      const colors = BIOME_COLORS[biomeAt(x, y)];
      g.fillStyle = colors[Math.floor(rnd() * colors.length)];
      g.fillRect(tx * TILE / 2, ty * TILE / 2, TILE / 2 + 1, TILE / 2 + 1);
    }
  }
  // Sandy shores where land meets water.
  g.fillStyle = 'rgba(238,214,150,0.85)';
  for (let ty = 0; ty < WORLD_H / TILE; ty++)
    for (let tx = 0; tx < WORLD_W / TILE; tx++) {
      const x = tx * TILE + 20, y = ty * TILE + 20;
      if (biomeAt(x, y) !== 'water' && (waterAt(x + TILE, y) || waterAt(x - TILE, y) || waterAt(x, y + TILE) || waterAt(x, y - TILE)))
        g.fillRect(tx * TILE / 2, ty * TILE / 2, TILE / 2 + 1, TILE / 2 + 1);
    }
  // The Nine Roads: pale dirt with a darker worn centre line.
  for (const [width, style] of [[26, '#d9bd8a'], [17, '#e8d2a2'], [3, 'rgba(150,118,74,0.55)']]) {
    g.strokeStyle = style; g.lineWidth = width / 2; g.lineCap = 'round'; g.lineJoin = 'round';
    for (const road of ROADS) {
      g.beginPath();
      road.forEach(([x, y], i) => i ? g.lineTo(x / 2, y / 2) : g.moveTo(x / 2, y / 2));
      g.stroke();
    }
  }
  // Bridges: wide timber decks on stone piers where roads cross water.
  // Painted at terrain half-scale, so every width/offset below is halved.
  const strokeBridge = (bridge, width, style, offset = 0, dy = 0) => {
    g.strokeStyle = style; g.lineWidth = width / 2; g.lineCap = 'round'; g.lineJoin = 'round';
    for (let i = 0; i < bridge.points.length - 1; i++) {
      const [ax, ay] = bridge.points[i], [bx, by] = bridge.points[i + 1];
      const len = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / len, ny = (bx - ax) / len;
      g.beginPath();
      g.moveTo((ax + nx * offset) / 2, (ay + ny * offset + dy) / 2);
      g.lineTo((bx + nx * offset) / 2, (by + ny * offset + dy) / 2);
      g.stroke();
    }
  };
  for (const bridge of BRIDGES) {
    // Flat dirt aprons where the deck meets each bank.
    for (const [ex, ey] of [bridge.points[0], bridge.points[bridge.points.length - 1]]) {
      const grad = g.createRadialGradient(ex / 2, ey / 2, 8, ex / 2, ey / 2, 105);
      grad.addColorStop(0, 'rgba(232,210,162,0.95)');
      grad.addColorStop(1, 'rgba(232,210,162,0)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(ex / 2, ey / 2, 105, 0, Math.PI * 2); g.fill();
    }
    strokeBridge(bridge, bridge.width + 26, 'rgba(18,44,66,0.45)', 0, 22); // shadow on the water
    strokeBridge(bridge, bridge.width + 10, '#7d7468');                    // stone rim / piers
    strokeBridge(bridge, bridge.width - 8, '#9a6a3d');                     // timber deck edge
    strokeBridge(bridge, bridge.width - 26, '#bd8a52');                    // plank field
    strokeBridge(bridge, 74, 'rgba(238,214,168,0.55)');                    // worn riding lane
    // Plank seams across the deck.
    g.strokeStyle = 'rgba(107,74,47,0.65)'; g.lineWidth = 2; g.lineCap = 'round';
    for (let i = 0; i < bridge.points.length - 1; i++) {
      const [ax, ay] = bridge.points[i], [bx, by] = bridge.points[i + 1];
      const len = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / len, ny = (bx - ax) / len;
      for (let d = 24; d < len; d += 44) {
        const cx = ax + (bx - ax) * d / len, cy = ay + (by - ay) * d / len;
        const half = bridge.width / 2 - 16;
        g.beginPath();
        g.moveTo((cx - nx * half) / 2, (cy - ny * half) / 2);
        g.lineTo((cx + nx * half) / 2, (cy + ny * half) / 2);
        g.stroke();
      }
    }
    // Rail beams along both edges (posts and lanterns are drawn per-frame).
    strokeBridge(bridge, 11, '#6b4a2f', bridge.width / 2 - 7);
    strokeBridge(bridge, 11, '#6b4a2f', -(bridge.width / 2 - 7));
    strokeBridge(bridge, 5, '#8a6238', bridge.width / 2 - 7);
    strokeBridge(bridge, 5, '#8a6238', -(bridge.width / 2 - 7));
  }
  // Village plazas.
  for (const p of PLACES) {
    if (!p.houses) continue;
    const grad = g.createRadialGradient(p.x / 2, p.y / 2, 10, p.x / 2, p.y / 2, 150);
    grad.addColorStop(0, 'rgba(232,210,162,0.95)');
    grad.addColorStop(1, 'rgba(232,210,162,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(p.x / 2, p.y / 2, 150, 0, Math.PI * 2); g.fill();
  }
  return c;
}

/**
 * Per-frame bridge dressing: rail posts and lanterns along both edges of
 * every deck, so the crossing reads clearly day and night. Only posts inside
 * the camera view are drawn.
 */
export function drawBridgeRails(g, left, top, viewW, viewH, time, night) {
  for (const bridge of BRIDGES) {
    for (let i = 0; i < bridge.points.length - 1; i++) {
      const [ax, ay] = bridge.points[i], [bx, by] = bridge.points[i + 1];
      const len = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / len, ny = (bx - ax) / len;
      let n = 0;
      for (let d = 0; d <= len; d += 108, n++) {
        const cx = ax + (bx - ax) * d / len, cy = ay + (by - ay) * d / len;
        for (const side of [-1, 1]) {
          const px = cx + nx * side * (bridge.width / 2 - 7);
          const py = cy + ny * side * (bridge.width / 2 - 7);
          if (px < left - 70 || px > left + viewW + 70 || py < top - 90 || py > top + viewH + 70) continue;
          shadow(g, px, py, 13, 5);
          g.fillStyle = '#6b4a2f'; g.fillRect(px - 6, py - 40, 12, 42);
          g.fillStyle = '#8a6238'; g.fillRect(px - 9, py - 47, 18, 9);
          if (n % 2 === 0) { // lantern on every other post
            const ly = py - 58;
            if (night > 0.15) {
              const grad = g.createRadialGradient(px, ly, 3, px, ly, 74);
              grad.addColorStop(0, `rgba(255,205,90,${0.55 * night})`);
              grad.addColorStop(1, 'rgba(255,205,90,0)');
              g.fillStyle = grad; g.beginPath(); g.arc(px, ly, 74, 0, Math.PI * 2); g.fill();
            }
            g.strokeStyle = '#4a3b2c'; g.lineWidth = 3.5; g.lineCap = 'round';
            g.beginPath(); g.moveTo(px, py - 44); g.lineTo(px, ly + 8); g.stroke();
            g.fillStyle = '#8a6a35'; g.fillRect(px - 8, ly - 10, 16, 20);
            const flicker = 0.85 + Math.sin(time * 7 + px * 0.05 + py * 0.03) * 0.15;
            g.fillStyle = `rgba(255,233,168,${flicker})`; g.fillRect(px - 5, ly - 6, 10, 12);
          }
        }
      }
    }
  }
}

function shadow(g, x, y, rx, ry) {
  g.fillStyle = 'rgba(20,30,20,0.25)';
  g.beginPath(); g.ellipse(x + rx * 0.35, y + ry * 0.4, rx, ry, 0, 0, Math.PI * 2); g.fill();
}

/** One prop: pines, oaks, cacti, crystals, moonherbs and friends. */
export function drawProp(g, p, time) {
  const { x, y, s } = p;
  switch (p.type) {
    case 'pine': case 'snowpine': {
      shadow(g, x, y, 26 * s, 9 * s);
      g.fillStyle = '#6b4a2f'; g.fillRect(x - 4 * s, y - 16 * s, 8 * s, 18 * s);
      const greens = p.type === 'snowpine' ? ['#3d6b57', '#4a7d66', '#5c8f76'] : ['#2e6b34', '#38803f', '#43934c'];
      greens.forEach((col, i) => {
        g.fillStyle = col;
        const w = (44 - i * 11) * s, top = y - (34 + i * 26) * s;
        g.beginPath(); g.moveTo(x - w / 2, top + 30 * s); g.lineTo(x, top); g.lineTo(x + w / 2, top + 30 * s); g.closePath(); g.fill();
      });
      if (p.type === 'snowpine') { g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(x, y - 88 * s, 7 * s, 0, Math.PI * 2); g.fill(); }
      break;
    }
    case 'oak': case 'acacia': {
      shadow(g, x, y, 34 * s, 11 * s);
      g.strokeStyle = '#6b4a2f'; g.lineWidth = 9 * s; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 3 * s, y - 30 * s); g.stroke();
      const cols = p.type === 'acacia' ? ['#7a9a3e', '#8cab4a', '#688a34'] : ['#4c9440', '#5cab4c', '#3f8438', '#6cbb58'];
      cols.forEach((col, i) => {
        g.fillStyle = col;
        const ang = i * 1.7 + p.v * 3, r = (i ? 20 : 30) * s;
        g.beginPath(); g.arc(x + Math.cos(ang) * 16 * s, y - 48 * s + Math.sin(ang) * 9 * s, r, 0, Math.PI * 2); g.fill();
      });
      break;
    }
    case 'cactus': {
      shadow(g, x, y, 16 * s, 6 * s);
      g.fillStyle = '#4a8f5d';
      g.beginPath(); g.roundRect(x - 8 * s, y - 52 * s, 16 * s, 54 * s, 8 * s); g.fill();
      g.beginPath(); g.roundRect(x - 22 * s, y - 38 * s, 10 * s, 22 * s, 5 * s); g.fill();
      g.beginPath(); g.roundRect(x + 12 * s, y - 46 * s, 10 * s, 26 * s, 5 * s); g.fill();
      g.fillStyle = '#e86a92'; g.beginPath(); g.arc(x, y - 54 * s, 5 * s, 0, Math.PI * 2); g.fill();
      break;
    }
    case 'rock': {
      shadow(g, x, y, 24 * s, 8 * s);
      g.fillStyle = '#8b95a1';
      g.beginPath(); g.moveTo(x - 24 * s, y); g.lineTo(x - 12 * s, y - 26 * s); g.lineTo(x + 8 * s, y - 34 * s); g.lineTo(x + 24 * s, y - 8 * s); g.lineTo(x + 18 * s, y); g.closePath(); g.fill();
      g.fillStyle = '#a7b0ba';
      g.beginPath(); g.moveTo(x - 12 * s, y - 26 * s); g.lineTo(x + 8 * s, y - 34 * s); g.lineTo(x + 6 * s, y - 12 * s); g.lineTo(x - 8 * s, y - 10 * s); g.closePath(); g.fill();
      break;
    }
    case 'dune': {
      g.strokeStyle = 'rgba(196,152,84,0.7)'; g.lineWidth = 4 * s; g.lineCap = 'round';
      g.beginPath(); g.arc(x, y + 18 * s, 42 * s, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
      break;
    }
    case 'flowers': {
      const cols = ['#ff8fab', '#ffd166', '#ffffff', '#c39bd3'];
      for (let i = 0; i < 7; i++) {
        const fx = x + Math.sin(i * 2.4 + p.v * 9) * 20 * s, fy = y + Math.cos(i * 1.9) * 10 * s;
        g.fillStyle = cols[i % 4];
        g.beginPath(); g.arc(fx, fy, 3.4 * s, 0, Math.PI * 2); g.fill();
      }
      break;
    }
    case 'moonherb': {
      if (p.taken) break;
      const pulse = 0.65 + Math.sin(time * 3 + p.v * 9) * 0.35;
      const grad = g.createRadialGradient(x, y - 8, 2, x, y - 8, 30);
      grad.addColorStop(0, `rgba(170,240,255,${0.75 * pulse})`); grad.addColorStop(1, 'rgba(170,240,255,0)');
      g.fillStyle = grad; g.beginPath(); g.arc(x, y - 8, 30, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#7fd4c1'; g.lineWidth = 3; g.lineCap = 'round';
      for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + i * 8, y - 12, x + i * 13, y - 20); g.stroke(); }
      g.fillStyle = '#dff9ff'; g.beginPath(); g.arc(x, y - 22, 5, 0, Math.PI * 2); g.fill();
      break;
    }
    case 'crystal': {
      if (p.taken) break;
      shadow(g, x, y, 18 * s, 6 * s);
      const pulse = 0.7 + Math.sin(time * 2.4 + p.v * 7) * 0.3;
      g.fillStyle = `rgba(255,150,70,${0.95 * pulse})`;
      g.beginPath(); g.moveTo(x - 10 * s, y); g.lineTo(x, y - 42 * s); g.lineTo(x + 12 * s, y); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,214,150,0.95)';
      g.beginPath(); g.moveTo(x, y - 42 * s); g.lineTo(x + 12 * s, y); g.lineTo(x + 2 * s, y); g.closePath(); g.fill();
      break;
    }
  }
}

/** A cottage: cream walls, tinted roof, glowing windows, chimney smoke handled by particles. */
export function drawHouse(g, h, night) {
  const { x, y, w, hh } = { x: h.x, y: h.y, w: h.w, hh: h.h };
  shadow(g, x, y + hh / 2, w * 0.62, 13);
  g.fillStyle = '#f3e6cf';
  g.fillRect(x - w / 2, y - hh / 2, w, hh);
  g.fillStyle = 'rgba(120,90,60,0.35)';
  g.fillRect(x - w / 2, y + hh / 2 - 8, w, 8);
  // Roof: two slabs meeting at a ridge.
  g.fillStyle = h.hue;
  g.beginPath();
  g.moveTo(x - w / 2 - 10, y - hh / 2); g.lineTo(x, y - hh / 2 - 34); g.lineTo(x + w / 2 + 10, y - hh / 2);
  g.lineTo(x + w / 2, y - hh / 2 + 12); g.lineTo(x - w / 2, y - hh / 2 + 12); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.20)';
  g.beginPath(); g.moveTo(x - w / 2 - 10, y - hh / 2); g.lineTo(x, y - hh / 2 - 34); g.lineTo(x, y - hh / 2 + 12); g.lineTo(x - w / 2, y - hh / 2 + 12); g.closePath(); g.fill();
  // Door and windows (lit after dark).
  g.fillStyle = '#7a5230'; g.fillRect(x - 9, y + hh / 2 - 30, 18, 30);
  g.fillStyle = night > 0.35 ? '#ffd97a' : '#a8c8dc';
  g.fillRect(x - w / 2 + 10, y - 8, 15, 15);
  g.fillRect(x + w / 2 - 25, y - 8, 15, 15);
  g.strokeStyle = 'rgba(90,65,40,0.8)'; g.lineWidth = 2;
  g.strokeRect(x - w / 2 + 10, y - 8, 15, 15); g.strokeRect(x + w / 2 - 25, y - 8, 15, 15);
  // Chimney.
  g.fillStyle = '#9a8a7a'; g.fillRect(x + w / 4, y - hh / 2 - 30, 13, 22);
}

/** The five landmarks, each unmistakable from across the vale. */
export function drawLandmark(g, p, time, night, beaconLit) {
  const { x, y } = p;
  if (p.kind === 'lighthouse') {
    shadow(g, x, y, 40, 13);
    for (let i = 0; i < 5; i++) {
      g.fillStyle = i % 2 ? '#c94f42' : '#f2ede2';
      const wTop = 34 - i * 3, wBot = 37 - i * 3, yy = y - i * 42;
      g.beginPath(); g.moveTo(x - wBot, yy); g.lineTo(x - wTop, yy - 42); g.lineTo(x + wTop, yy - 42); g.lineTo(x + wBot, yy); g.closePath(); g.fill();
    }
    g.fillStyle = '#3c4654'; g.fillRect(x - 22, y - 238, 44, 30);
    g.fillStyle = '#ffd97a'; g.beginPath(); g.arc(x, y - 223, 13, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#3c4654';
    g.beginPath(); g.moveTo(x - 28, y - 238); g.lineTo(x, y - 268); g.lineTo(x + 28, y - 238); g.closePath(); g.fill();
    if (night > 0.25) {
      const ang = time * 0.55;
      const grad = g.createRadialGradient(x, y - 223, 10, x, y - 223, 520);
      grad.addColorStop(0, 'rgba(255,224,140,0.40)'); grad.addColorStop(1, 'rgba(255,224,140,0)');
      g.fillStyle = grad;
      g.beginPath(); g.moveTo(x, y - 223);
      g.lineTo(x + Math.cos(ang - 0.16) * 520, y - 223 + Math.sin(ang - 0.16) * 520);
      g.lineTo(x + Math.cos(ang + 0.16) * 520, y - 223 + Math.sin(ang + 0.16) * 520);
      g.closePath(); g.fill();
    }
  } else if (p.kind === 'spire') {
    shadow(g, x, y, 60, 16);
    const shards = [[0, 300, 46], [-58, 190, 30], [56, 215, 34], [-30, 130, 22], [34, 110, 20]];
    for (const [dx, hgt, w] of shards) {
      g.fillStyle = 'rgba(140,205,235,0.92)';
      g.beginPath(); g.moveTo(x + dx - w, y); g.lineTo(x + dx, y - hgt); g.lineTo(x + dx + w, y); g.closePath(); g.fill();
      g.fillStyle = 'rgba(225,248,255,0.9)';
      g.beginPath(); g.moveTo(x + dx, y - hgt); g.lineTo(x + dx + w, y); g.lineTo(x + dx + 4, y); g.closePath(); g.fill();
    }
  } else if (p.kind === 'temple') {
    // Half-sunk golden temple in the lake; only roof and columns break the surface.
    g.fillStyle = 'rgba(20,60,90,0.35)';
    g.beginPath(); g.ellipse(x, y + 26, 150, 42, 0, 0, Math.PI * 2); g.fill();
    for (let i = -2; i <= 2; i++) {
      g.fillStyle = '#e8dcc0'; g.fillRect(x + i * 52 - 11, y - 96, 22, 112);
      g.fillStyle = '#c9b458'; g.fillRect(x + i * 52 - 15, y - 108, 30, 14);
    }
    g.fillStyle = '#d9a441';
    g.beginPath(); g.moveTo(x - 165, y - 108); g.lineTo(x, y - 190); g.lineTo(x + 165, y - 108); g.closePath(); g.fill();
    g.fillStyle = '#f0c35c';
    g.beginPath(); g.moveTo(x - 165, y - 108); g.lineTo(x, y - 190); g.lineTo(x, y - 108); g.closePath(); g.fill();
    const pulse = 0.6 + Math.sin(time * 2.6) * 0.4;
    g.fillStyle = `rgba(255,190,80,${pulse})`;
    g.beginPath(); g.arc(x, y - 196, 12, 0, Math.PI * 2); g.fill();
  } else if (p.kind === 'windmill') {
    shadow(g, x, y, 42, 13);
    g.fillStyle = '#efe3cc';
    g.beginPath(); g.moveTo(x - 38, y); g.lineTo(x - 24, y - 150); g.lineTo(x + 24, y - 150); g.lineTo(x + 38, y); g.closePath(); g.fill();
    g.fillStyle = '#a5663a';
    g.beginPath(); g.moveTo(x - 34, y - 148); g.lineTo(x, y - 196); g.lineTo(x + 34, y - 148); g.closePath(); g.fill();
    g.save(); g.translate(x, y - 158); g.rotate(time * 0.7);
    for (let i = 0; i < 4; i++) {
      g.rotate(Math.PI / 2);
      g.fillStyle = '#f7efdc'; g.fillRect(6, -11, 86, 22);
      g.strokeStyle = '#a5663a'; g.lineWidth = 3; g.strokeRect(6, -11, 86, 22);
    }
    g.restore();
    g.fillStyle = '#7a5230'; g.beginPath(); g.arc(x, y - 158, 10, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#7a5230'; g.fillRect(x - 11, y - 36, 22, 36);
  } else if (p.kind === 'bones') {
    shadow(g, x, y, 150, 24);
    g.strokeStyle = '#e6ddc8'; g.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      g.lineWidth = 13 - i;
      g.beginPath();
      g.arc(x - 110 + i * 44, y + 6, 86 - i * 5, Math.PI * 1.08, Math.PI * 1.92);
      g.stroke();
    }
    g.lineWidth = 16;
    g.beginPath(); g.moveTo(x - 190, y + 4); g.quadraticCurveTo(x, y - 26, x + 175, y - 2); g.stroke();
    // Skull with horns.
    g.fillStyle = '#efe6d2';
    g.beginPath(); g.ellipse(x + 205, y - 26, 52, 34, 0.2, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#d8cbb0'; g.lineWidth = 9;
    g.beginPath(); g.moveTo(x + 185, y - 54); g.quadraticCurveTo(x + 160, y - 105, x + 118, y - 112); g.stroke();
    g.fillStyle = '#4a4034'; g.beginPath(); g.arc(x + 222, y - 34, 10, 0, Math.PI * 2); g.fill();
  }
  if (p.id === 'sunspire' && beaconLit) {
    const grad = g.createRadialGradient(x, y - 120, 8, x, y - 120, 340);
    grad.addColorStop(0, 'rgba(255,205,90,0.75)'); grad.addColorStop(1, 'rgba(255,205,90,0)');
    g.fillStyle = grad; g.beginPath(); g.arc(x, y - 120, 340, 0, Math.PI * 2); g.fill();
  }
}

/** A little traveller with a lantern, cloak colour per role; walk cycle from `step`. */
export function drawPerson(g, x, y, opts) {
  const { cloak = '#c65b3a', skin = '#f2c79b', hair = '#5a3d24', step = 0, dir = 1, lantern = false, scale = 1 } = opts;
  shadow(g, x, y, 17 * scale, 6 * scale);
  const bob = Math.abs(Math.sin(step)) * 3 * scale;
  const legSwing = Math.sin(step) * 9 * scale;
  g.strokeStyle = '#4a3b2c'; g.lineWidth = 6 * scale; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x, y - 16 * scale); g.lineTo(x + legSwing * dir, y); g.stroke();
  g.beginPath(); g.moveTo(x, y - 16 * scale); g.lineTo(x - legSwing * dir, y); g.stroke();
  // Cloak body.
  g.fillStyle = cloak;
  g.beginPath();
  g.moveTo(x - 14 * scale, y - 12 * scale - bob);
  g.quadraticCurveTo(x - 16 * scale, y - 42 * scale - bob, x, y - 46 * scale - bob);
  g.quadraticCurveTo(x + 16 * scale, y - 42 * scale - bob, x + 14 * scale, y - 12 * scale - bob);
  g.quadraticCurveTo(x, y - 5 * scale - bob, x - 14 * scale, y - 12 * scale - bob);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.22)';
  g.fillRect(x - 3 * scale, y - 44 * scale - bob, 6 * scale, 32 * scale);
  // Head, hair, scarf.
  g.fillStyle = skin; g.beginPath(); g.arc(x, y - 56 * scale - bob, 12 * scale, 0, Math.PI * 2); g.fill();
  g.fillStyle = hair;
  g.beginPath(); g.arc(x, y - 60 * scale - bob, 12.5 * scale, Math.PI * 0.95, Math.PI * 2.05); g.fill();
  g.fillRect(x - 12 * scale, y - 62 * scale - bob, 5 * scale, 16 * scale);
  g.fillStyle = '#ffd166'; g.fillRect(x - 10 * scale, y - 47 * scale - bob, 20 * scale, 6 * scale);
  if (lantern) {
    const lx = x + 24 * scale * dir, ly = y - 30 * scale - bob;
    g.strokeStyle = '#4a3b2c'; g.lineWidth = 4 * scale;
    g.beginPath(); g.moveTo(x + 10 * scale * dir, y - 38 * scale - bob); g.lineTo(lx, ly - 8 * scale); g.stroke();
    const grad = g.createRadialGradient(lx, ly, 2, lx, ly, 46 * scale);
    grad.addColorStop(0, 'rgba(255,205,90,0.65)'); grad.addColorStop(1, 'rgba(255,205,90,0)');
    g.fillStyle = grad; g.beginPath(); g.arc(lx, ly, 46 * scale, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#8a6a35'; g.fillRect(lx - 6 * scale, ly - 9 * scale, 12 * scale, 16 * scale);
    g.fillStyle = '#ffe9a8'; g.fillRect(lx - 4 * scale, ly - 6 * scale, 8 * scale, 10 * scale);
  }
}

/** Horse and boat — the two ways to cross the vale faster than feet. */
export function drawHorse(g, x, y, dir, step, rider) {
  shadow(g, x, y, 44, 12);
  const bob = Math.abs(Math.sin(step)) * 4;
  g.strokeStyle = '#7a5230'; g.lineWidth = 8; g.lineCap = 'round';
  for (const [ox, ph] of [[-28, 0], [-18, Math.PI], [24, Math.PI], [34, 0]]) {
    g.beginPath(); g.moveTo(x + ox * dir, y - 34 - bob);
    g.lineTo(x + (ox + Math.sin(step + ph) * 16) * dir, y); g.stroke();
  }
  g.fillStyle = '#9a6a42';
  g.beginPath(); g.ellipse(x, y - 48 - bob, 46, 24, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(x + 52 * dir, y - 72 - bob, 24, 13, -0.5 * dir, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#5a3d24';
  g.beginPath(); g.ellipse(x + 38 * dir, y - 82 - bob, 20, 8, -0.7 * dir, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(x - 44 * dir, y - 58 - bob); g.quadraticCurveTo(x - 66 * dir, y - 30, x - 58 * dir, y - 4); g.lineTo(x - 46 * dir, y - 30 - bob); g.closePath(); g.fill();
  g.fillStyle = '#c94f42'; g.fillRect(x - 16, y - 74 - bob, 34, 16);
  g.fillStyle = '#2c2c34'; g.beginPath(); g.arc(x + 66 * dir, y - 76 - bob, 3.4, 0, Math.PI * 2); g.fill();
  if (rider) drawPerson(g, x, y - 62 - bob, { cloak: '#2e6f8e', step: 0, dir, lantern: true, scale: 0.95 });
}

export function drawBoat(g, x, y, dir, time, rider) {
  const bob = Math.sin(time * 2.2) * 3;
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.beginPath(); g.ellipse(x, y + 16 + bob, 58, 13, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#8a5a35';
  g.beginPath();
  g.moveTo(x - 56 * dir, y - 8 + bob); g.lineTo(x + 62 * dir, y - 14 + bob);
  g.lineTo(x + 40 * dir, y + 16 + bob); g.lineTo(x - 36 * dir, y + 16 + bob); g.closePath(); g.fill();
  g.fillStyle = '#a87448'; g.fillRect(x - 50, y - 16 + bob, 104, 8);
  g.strokeStyle = '#6b4a2f'; g.lineWidth = 6; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x - 4, y - 12 + bob); g.lineTo(x - 4, y - 104 + bob); g.stroke();
  g.fillStyle = '#f7efdc';
  g.beginPath(); g.moveTo(x - 2, y - 102 + bob); g.quadraticCurveTo(x + 44 * dir, y - 70 + bob, x - 2, y - 34 + bob); g.closePath(); g.fill();
  g.fillStyle = '#c94f42';
  g.beginPath(); g.moveTo(x - 4, y - 104 + bob); g.lineTo(x + 30 * dir, y - 96 + bob); g.lineTo(x - 4, y - 86 + bob); g.closePath(); g.fill();
  if (rider) drawPerson(g, x - 22 * dir, y - 8 + bob, { cloak: '#2e6f8e', step: 0, dir, lantern: true, scale: 0.95 });
}

/** Wolves and slimes that haunt the roads after dark (and some by day). */
export function drawEnemy(g, e, time) {
  const { x, y } = e;
  if (e.kind === 'wolf') {
    shadow(g, x, y, 32, 10);
    const run = Math.sin(time * 14 + e.seed) * 8;
    g.strokeStyle = '#5a6068'; g.lineWidth = 6; g.lineCap = 'round';
    for (const [ox, ph] of [[-18, 0], [-10, Math.PI], [16, Math.PI], [24, 0]]) {
      g.beginPath(); g.moveTo(x + ox * e.dir, y - 24); g.lineTo(x + (ox + Math.sin(time * 14 + ph) * 10) * e.dir, y); g.stroke();
    }
    g.fillStyle = '#767e89';
    g.beginPath(); g.ellipse(x, y - 34, 34, 17, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(x + 40 * e.dir, y - 44, 17, 11, -0.3 * e.dir, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#5a6068';
    g.beginPath(); g.moveTo(x + 30 * e.dir, y - 54); g.lineTo(x + 36 * e.dir, y - 70); g.lineTo(x + 42 * e.dir, y - 54); g.closePath(); g.fill();
    g.strokeStyle = '#5a6068'; g.lineWidth = 7;
    g.beginPath(); g.moveTo(x - 32 * e.dir, y - 40); g.quadraticCurveTo(x - 52 * e.dir, y - 30 + run * 0.3, x - 56 * e.dir, y - 14); g.stroke();
    g.fillStyle = '#ffcf4d'; g.beginPath(); g.arc(x + 48 * e.dir, y - 47, 3, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.moveTo(x + 54 * e.dir, y - 38); g.lineTo(x + 50 * e.dir, y - 30); g.lineTo(x + 46 * e.dir, y - 38); g.closePath(); g.fill();
  } else {
    const squash = 1 + Math.sin(time * 6 + e.seed) * 0.14;
    shadow(g, x, y, 26, 8);
    g.fillStyle = 'rgba(110,220,140,0.88)';
    g.beginPath(); g.ellipse(x, y - 20 * squash, 28, 24 * squash, 0, Math.PI, Math.PI * 2); g.fill();
    g.fillRect(x - 28, y - 20 * squash, 56, 20 * squash);
    g.fillStyle = 'rgba(255,255,255,0.5)';
    g.beginPath(); g.ellipse(x - 10, y - 34 * squash, 9, 6, -0.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1e4630';
    g.beginPath(); g.arc(x - 9, y - 22 * squash, 3.6, 0, Math.PI * 2); g.arc(x + 9, y - 22 * squash, 3.6, 0, Math.PI * 2); g.fill();
  }
  if (e.hp < e.maxHp) {
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x - 26, y - 84, 52, 7);
    g.fillStyle = '#ff6b5e'; g.fillRect(x - 25, y - 83, 50 * Math.max(0, e.hp / e.maxHp), 5);
  }
}
