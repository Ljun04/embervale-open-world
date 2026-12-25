// main.js — Embervale: Lanterns of the Nine Roads.
// A complete open-world adventure in one vale: six biomes, five settlements,
// a six-quest story, horse and boat travel, day/night, weather, combat and a
// lantern to relight. WASD + mouse; E talks and gathers, F mounts, M maps.
// Touch: left virtual stick moves, right buttons attack / talk / ride / map.
// The view adapts to any screen in either orientation: landscape keeps a
// logical height of 800, portrait narrows the logical width and grows the
// height instead, so phones play upright with no rotate prompt.

import { WORLD_W, WORLD_H, PLACES, BRIDGES, biomeAt, waterAt, onBridge, scatterProps, buildHouses, mulberry32 } from './world.js';
import { paintTerrain, drawBridgeRails, drawProp, drawHouse, drawLandmark, drawPerson, drawHorse, drawBoat, drawEnemy } from './render.js';

const canvas = document.getElementById('game');
const g = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot'); // deterministic staging for screenshots: cover|map|night|desert

// ------------------------------------------------------------ responsive view
// Landscape/desktop: logical height 800, width follows the screen aspect.
// Portrait: logical width 700, height follows the aspect (taller view, HUD
// reflows in drawHUD). Either way the canvas backing store matches CSS size
// x devicePixelRatio and the scale is uniform, so the picture is sharp and
// never stretched on phone, tablet or desktop, in any orientation.
let VW = 1280, VH = 800, cssW = 1280, cssH = 800, viewScale = 1, viewOffX = 0, viewOffY = 0;
const isTouchDevice = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window
  || params.get('touch') === '1'; // ?touch=1 forces the touch UI (testing / hybrid laptops)
let touchUI = isTouchDevice && !SHOT;
const stick = { x: 0, y: 0, active: false, id: null }; // virtual joystick vector, -1..1
let attackHeld = false;
const isPortrait = () => cssH > cssW;

function resize() {
  cssW = innerWidth; cssH = innerHeight;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  if (isPortrait()) {
    VW = 700;
    VH = Math.max(980, Math.min(1760, Math.round(VW * cssH / cssW)));
  } else {
    VH = 800;
    VW = Math.max(1000, Math.min(1760, Math.round(VH * cssW / cssH)));
  }
  viewScale = Math.min(cssW / VW, cssH / VH); // CSS px per logical unit, uniform = no distortion
  viewOffX = (cssW - VW * viewScale) / 2;
  viewOffY = (cssH - VH * viewScale) / 2;
  document.body.classList.toggle('touch', touchUI);
  document.body.classList.toggle('portrait', isPortrait());
}
addEventListener('resize', resize);
addEventListener('orientationchange', () => setTimeout(resize, 60));
resize();

// Small screens get a closer camera so the hero stays readable; desktop and
// the 1280x800 screenshot staging keep the original framing. Portrait zooms
// in a little more: the logical view is narrower, so this keeps the hero and
// the ground around them big on an upright phone.
function effZoom() {
  if (isPortrait()) return zoom * Math.max(1.15, Math.min(1.45, 520 / cssW));
  return zoom * Math.max(1, Math.min(1.5, 580 / cssH));
}

// ---------------------------------------------------------------- state
const terrain = paintTerrain();
const props = scatterProps();
const houses = buildHouses();
const place = (id) => PLACES.find(p => p.id === id);

const QUESTS = [
  { title: 'The Elder\'s Worry', text: 'Speak with Elder Maren in Emberwick', target: () => npc('maren'), reward: 20 },
  { title: 'A Parcel for Pinewatch', text: 'Deliver the parcel to Bram in Pinewatch', target: () => npc('bram'), reward: 60 },
  { title: 'Moonherbs for the Sick', text: 'Gather moonherbs in the western forest', target: () => nearestProp('moonherb'), count: 5, reward: 80 },
  { title: 'The Sunken Shard', text: 'Sail from Lakehaven to the Sunken Temple', target: () => place('temple'), reward: 120 },
  { title: 'Wolves on the Road', text: 'Drive off the wolves near Grainwind Mill', target: () => nearestEnemy('wolf'), count: 3, reward: 100 },
  { title: 'Relight the Beacon', text: 'Carry the shard to Sunspire and light the beacon', target: () => place('sunspire'), reward: 200 },
];

const NPC_DEFS = [
  { id: 'maren', name: 'Elder Maren', x: 2450, y: 1980, cloak: '#7a4a8e', line: 'The beacon went dark, child. Take my parcel north — and keep your lantern lit.' },
  { id: 'bram', name: 'Bram the Miller', x: 1050, y: 1190, cloak: '#5b7a4a', line: 'Maren\'s parcel! Then the sick need moonherbs from the deep forest, west of here.' },
  { id: 'sella', name: 'Sella the Fisher', x: 2050, y: 2790, cloak: '#3a6ea5', line: 'Take my boat, love. The temple shard sleeps in the lake — mind the deep water.' },
  { id: 'orin', name: 'Orin of Sunspire', x: 4550, y: 1690, cloak: '#d9a441', line: 'You carry the shard? Then climb, light the beacon, and wake the Nine Roads!' },
  { id: 'pip', name: 'Pip', x: 2560, y: 2140, cloak: '#c94f42', line: 'I saw a wolf by the windmill! Three of them! With teeth!' },
  { id: 'wren', name: 'Wren', x: 3300, y: 420, cloak: '#7fa8c9', line: 'Frostmere snow never melts. The crystals here sing when the wind turns.' },
];
const npcs = NPC_DEFS.map(d => ({ ...d, step: 0, dir: 1, wander: Math.random() * 9 }));

const player = {
  x: 2380, y: 2130, vx: 0, vy: 0, dir: 1, step: 0, hp: 10, maxHp: 10,
  coins: 35, level: 1, xp: 0, mount: null, attackCd: 0, hurtCd: 0, stamina: 100,
};
const horse = { x: 2620, y: 2180, dir: -1, step: 0 };
const boat = { x: 1960, y: 2920, dir: 1 };

let questIndex = 0, questCount = 0, beaconLit = false, started = !!SHOT, won = false, dead = false;
let dayTime = 0.36; // 0..1, 0.36 ≈ golden morning
let weather = 'clear', weatherTimer = 40;
let camX = player.x, camY = player.y, zoom = 1;
let mapOpen = false, dialog = null, toast = null, toastTimer = 0;
let time = 0, lastTs = 0;
const particles = [], floaters = [], enemies = [], keys = {};
const mouse = { x: 640, y: 400, down: false };

function npc(id) { return npcs.find(n => n.id === id); }
function nearestProp(type) {
  let best = null, bd = 1e9;
  for (const p of props) if (p.type === type && !p.taken) {
    const d = Math.hypot(p.x - player.x, p.y - player.y);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}
function nearestEnemy(kind) {
  let best = null, bd = 1e9;
  for (const e of enemies) if (e.kind === kind && e.hp > 0) {
    const d = Math.hypot(e.x - player.x, e.y - player.y);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

function spawnEnemies() {
  const rnd = mulberry32(99);
  const dens = [[3050, 2500, 'wolf', 4], [1500, 1700, 'wolf', 3], [4100, 2300, 'wolf', 3],
                [2800, 1400, 'slime', 4], [900, 2300, 'slime', 3], [3800, 3200, 'slime', 3], [3400, 800, 'wolf', 2]];
  for (const [x, y, kind, n] of dens)
    for (let i = 0; i < n; i++)
      enemies.push({ kind, x: x + (rnd() - 0.5) * 420, y: y + (rnd() - 0.5) * 420,
                     hp: kind === 'wolf' ? 6 : 4, maxHp: kind === 'wolf' ? 6 : 4, dir: 1, seed: rnd() * 9, atkCd: 0 });
}
spawnEnemies();

// ---------------------------------------------------------------- helpers
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function nightAmount() {
  const sun = Math.sin((dayTime - 0.25) * Math.PI * 2); // peaks at midday
  return clamp(0.55 - sun * 0.85, 0, 0.82);
}
function showToast(text) { toast = text; toastTimer = 4.2; }
function burst(x, y, color, n = 16, speed = 130) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random());
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50, life: 0.7 + Math.random() * 0.6, color, r: 2.5 + Math.random() * 3.5 });
  }
}
function floater(x, y, text, color = '#ffe9a8') { floaters.push({ x, y, text, color, life: 1.6 }); }

function advanceQuest() {
  const q = QUESTS[questIndex];
  player.coins += q.reward;
  player.xp += 40;
  if (player.xp >= player.level * 100) { player.level++; player.maxHp += 2; player.hp = player.maxHp; showToast(`Level ${player.level}! Max hearts up.`); }
  floater(player.x, player.y - 90, `Quest complete  +${q.reward} coins`);
  burst(player.x, player.y - 40, '#ffd166', 30, 190);
  questIndex++; questCount = 0;
  if (questIndex >= QUESTS.length) { beaconLit = true; won = true; }
  else showToast(`New quest: ${QUESTS[questIndex].title}`);
  save();
}

function save() {
  try { localStorage.setItem('embervale-save', JSON.stringify({ questIndex, coins: player.coins, level: player.level, x: player.x, y: player.y })); } catch (e) { /* offline file may deny storage */ }
}

// ---------------------------------------------------------------- input
addEventListener('keydown', (e) => {
  keys[e.key.toLowerCase()] = true;
  if (e.key === 'Enter' && !started) started = true;
  if (e.key.toLowerCase() === 'm') mapOpen = !mapOpen;
  if (e.key.toLowerCase() === 'e') interact();
  if (e.key.toLowerCase() === 'f') toggleMount();
  if (e.key.toLowerCase() === 'r' && (won || dead)) location.reload();
  if (['ArrowUp', 'ArrowDown', ' '].includes(e.key)) e.preventDefault();
});
addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
function toLogical(e) {
  mouse.x = (e.clientX - viewOffX) / viewScale;
  mouse.y = (e.clientY - viewOffY) / viewScale;
}
canvas.addEventListener('mousemove', toLogical);
canvas.addEventListener('pointerdown', (e) => {
  toLogical(e);
  if (e.pointerType === 'touch' && !SHOT && !touchUI) { touchUI = true; resize(); }
  if (!started) { started = true; return; }
  if (won || dead) { location.reload(); return; }
  mouse.down = true;
  attack(); // desktop click, or a tap on the world, swings toward that point
});
addEventListener('pointerup', () => { mouse.down = false; });
addEventListener('touchmove', (e) => e.preventDefault(), { passive: false }); // no pull-to-refresh / scroll

// ------------------------------------------------------------ touch controls
// DOM stick + buttons (index.html); pointer capture per control gives true
// multi-touch: steer with the left thumb while tapping buttons with the right.
function setupTouchControls() {
  const stickEl = document.getElementById('stick');
  const knob = document.getElementById('knob');
  if (!stickEl || !knob) return;
  const MAX = 44; // knob travel in CSS px; full tilt also sprints
  const setKnob = (dx, dy) => { knob.style.transform = `translate(${dx}px, ${dy}px)`; };
  const updateStick = (e) => {
    const r = stickEl.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > MAX) { dx = dx / len * MAX; dy = dy / len * MAX; }
    setKnob(dx, dy);
    if (len < 9) { stick.x = 0; stick.y = 0; } // dead zone
    else { stick.x = dx / MAX; stick.y = dy / MAX; }
  };
  const endStick = (e) => {
    if (stick.id !== e.pointerId) return;
    stick.id = null; stick.active = false; stick.x = 0; stick.y = 0; setKnob(0, 0);
  };
  stickEl.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    stick.id = e.pointerId; stick.active = true;
    stickEl.setPointerCapture(e.pointerId);
    if (!started) { started = true; }
    updateStick(e);
  });
  stickEl.addEventListener('pointermove', (e) => { if (stick.id === e.pointerId) updateStick(e); });
  stickEl.addEventListener('pointerup', endStick);
  stickEl.addEventListener('pointercancel', endStick);

  const bindButton = (id, onDown, onUp) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      el.setPointerCapture(e.pointerId);
      el.classList.add('pressed');
      if (!started) { started = true; return; }
      if (won || dead) { location.reload(); return; }
      onDown();
    });
    const release = (e) => { el.classList.remove('pressed'); if (onUp) onUp(); };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
  };
  bindButton('btn-attack', () => { attackHeld = true; attackTouch(); }, () => { attackHeld = false; });
  bindButton('btn-interact', () => interact());
  bindButton('btn-mount', () => toggleMount());
  bindButton('btn-map', () => { mapOpen = !mapOpen; });
}
setupTouchControls();

// Touch attack aims at the nearest foe in reach, else swings the facing way.
function attackTouch() {
  let best = null, bd = 320;
  for (const e of enemies) if (e.hp > 0) { const d = dist(player, e); if (d < bd) { bd = d; best = e; } }
  if (best) attack(best.x, best.y);
  else attack(player.x + player.dir * 130, player.y - 30);
}

function toggleMount() {
  if (player.mount) { player.mount = null; showToast('Dismounted.'); return; }
  if (dist(player, horse) < 110) { player.mount = 'horse'; showToast('Riding Bramble the horse — F to dismount.'); }
  else if (dist(player, boat) < 150) { player.mount = 'boat'; showToast('Sailing Sella\'s boat — F to step ashore.'); }
}

function interact() {
  if (dialog) { dialog = null; return; }
  for (const n of npcs) {
    if (dist(player, n) < 95) {
      dialog = { name: n.name, line: n.line };
      if (questIndex === 0 && n.id === 'maren') advanceQuest();
      else if (questIndex === 1 && n.id === 'bram') advanceQuest();
      return;
    }
  }
  const herb = nearestProp('moonherb'), crystal = nearestProp('crystal');
  if (herb && dist(player, herb) < 80) {
    herb.taken = true; burst(herb.x, herb.y - 16, '#aef2ff', 18);
    if (questIndex === 2) {
      questCount++; floater(player.x, player.y - 84, `Moonherb ${questCount} / 5`, '#aef2ff');
      if (questCount >= 5) advanceQuest();
    } else { player.hp = Math.min(player.maxHp, player.hp + 1); floater(player.x, player.y - 84, '+1 heart', '#ff9db0'); }
    return;
  }
  if (crystal && dist(player, crystal) < 85) {
    crystal.taken = true; player.coins += 15;
    burst(crystal.x, crystal.y - 24, '#ffb060', 20);
    floater(player.x, player.y - 84, '+15 coins — ember crystal');
  }
}

function attack(wx, wy) {
  if (player.attackCd > 0 || mapOpen || !started) return;
  player.attackCd = 0.38;
  if (wx === undefined) { // mouse aim, converted from logical screen units
    wx = camX + (mouse.x - VW / 2) / effZoom();
    wy = camY + (mouse.y - VH / 2) / effZoom();
  }
  player.dir = wx >= player.x ? 1 : -1;
  burst(player.x + player.dir * 44, player.y - 34, '#ffffff', 7, 170);
  for (const e of enemies) {
    if (e.hp > 0 && Math.hypot(e.x - wx, e.y - wy) < 95 && dist(player, e) < 190) {
      e.hp -= 2; e.x += player.dir * 26;
      burst(e.x, e.y - 30, '#ff8a7a', 14);
      floater(e.x, e.y - 92, '-2', '#ffb0a0');
      if (e.hp <= 0) {
        player.coins += e.kind === 'wolf' ? 18 : 10;
        burst(e.x, e.y - 26, '#ffd166', 26, 200);
        floater(e.x, e.y - 110, e.kind === 'wolf' ? '+18 coins' : '+10 coins');
        if (questIndex === 4 && e.kind === 'wolf') {
          questCount++; if (questCount >= 3) advanceQuest();
        }
      }
    }
  }
}

// ---------------------------------------------------------------- update
function update(dt) {
  time += dt;
  if (!SHOT) dayTime = (dayTime + dt / 300) % 1; // a full day in five minutes
  weatherTimer -= dt;
  if (weatherTimer < 0) {
    weatherTimer = 45 + Math.random() * 50;
    weather = ['clear', 'clear', 'rain', 'clear', 'mist'][Math.floor(Math.random() * 5)];
  }
  if (toastTimer > 0) toastTimer -= dt;
  player.attackCd -= dt; player.hurtCd -= dt;

  // Movement: feet, hooves or sail, each with its own ground rules.
  let mx = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
  let my = (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0);
  const mag = Math.hypot(mx, my) || 1; mx /= mag; my /= mag;
  if (stick.active && (stick.x || stick.y)) { mx = stick.x; my = stick.y; } // analog: tilt = speed
  const tilt = Math.hypot(mx, my);
  const sprint = (((keys.shift || tilt > 0.93) && player.stamina > 2 && !player.mount)) ? 1.55 : 1;
  if (attackHeld) attackTouch(); // holding the attack button keeps swinging
  player.stamina = clamp(player.stamina + (sprint > 1 && (mx || my) ? -26 : 18) * dt, 0, 100);
  const baseSpeed = player.mount === 'horse' ? 430 : player.mount === 'boat' ? 360 : 252;
  const biome = biomeAt(player.x, player.y);
  const terrainFactor = biome === 'snow' ? 0.78 : biome === 'desert' ? 0.86 : biome === 'mountain' ? 0.7 : 1;
  const nx = clamp(player.x + mx * baseSpeed * sprint * terrainFactor * dt, 50, WORLD_W - 50);
  const ny = clamp(player.y + my * baseSpeed * sprint * terrainFactor * dt, 50, WORLD_H - 50);
  // Feet and hooves may cross water only on a bridge deck; boats sail open
  // water (and slip under no deck). Axis-separated fallback lets travellers
  // slide along a bank or rail instead of sticking fast.
  const passable = (x, y) => player.mount === 'boat'
    ? (!!waterAt(x, y) && !onBridge(x, y)) || dist({ x, y }, boat) < 4
    : !waterAt(x, y) || !!onBridge(x, y);
  if (passable(nx, ny)) {
    player.x = nx; player.y = ny;
  } else if (player.mount !== 'boat' && passable(nx, player.y)) player.x = nx;
  else if (player.mount !== 'boat' && passable(player.x, ny)) player.y = ny;
  if (mx || my) {
    player.step += dt * (player.mount ? 13 : 11) * sprint;
    if (mx) player.dir = mx > 0 ? 1 : -1;
    if (player.mount === 'horse') { horse.x = player.x; horse.y = player.y; horse.dir = player.dir; horse.step = player.step; }
    if (player.mount === 'boat') { boat.x = player.x; boat.y = player.y; boat.dir = player.dir; }
    if (Math.random() < dt * 7 && !player.mount) particles.push({ x: player.x, y: player.y - 2, vx: -mx * 30, vy: -18, life: 0.5, color: 'rgba(230,220,190,0.7)', r: 3 });
  }

  // Quest arrivals.
  if (questIndex === 3 && dist(player, place('temple')) < 230) advanceQuest();
  if (questIndex === 5 && dist(player, place('sunspire')) < 240) advanceQuest();

  // NPCs amble around their plaza.
  for (const n of npcs) {
    n.wander -= dt;
    if (n.wander < 0) { n.wander = 2 + Math.random() * 4; n.tx = n.x + (Math.random() - 0.5) * 150; n.ty = n.y + (Math.random() - 0.5) * 90; }
    if (n.tx !== undefined && Math.hypot(n.tx - n.x, n.ty - n.y) > 6) {
      n.dir = n.tx > n.x ? 1 : -1; n.step += dt * 8;
      n.x += Math.sign(n.tx - n.x) * 42 * dt; n.y += Math.sign(n.ty - n.y) * 42 * dt;
    }
  }

  // Enemies hunt when close; wolves bite, slimes bump.
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    e.atkCd -= dt;
    const d = dist(player, e);
    if (d < 430 && !won && !SHOT) {
      e.dir = player.x > e.x ? 1 : -1;
      const sp = e.kind === 'wolf' ? 168 : 92;
      if (d > 56) { e.x += (player.x - e.x) / d * sp * dt; e.y += (player.y - e.y) / d * sp * dt; }
      else if (e.atkCd <= 0 && player.hurtCd <= 0 && !SHOT) {
        e.atkCd = 1.1; player.hurtCd = 0.8; player.hp -= 1;
        burst(player.x, player.y - 40, '#ff6b5e', 16);
        floater(player.x, player.y - 96, '-1 heart', '#ff9d8a');
        if (player.hp <= 0) dead = true;
      }
    }
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 160 * dt;
    if (p.life <= 0) particles.splice(i, 1);
  }
  for (let i = floaters.length - 1; i >= 0; i--) {
    floaters[i].life -= dt; floaters[i].y -= 34 * dt;
    if (floaters[i].life <= 0) floaters.splice(i, 1);
  }
  // Chimney smoke and fireflies keep the vale alive.
  if (Math.random() < dt * 9) {
    const h = houses[Math.floor(Math.random() * houses.length)];
    particles.push({ x: h.x + h.w / 4 + 6, y: h.y - h.h / 2 - 34, vx: 12, vy: -34, life: 2.4, color: 'rgba(240,240,245,0.55)', r: 6 });
  }
  camX += (player.x - camX) * Math.min(1, dt * 5);
  camY += (player.y - camY) * Math.min(1, dt * 5);
}

/**
 * Quest route that respects the water: a tiny graph over the player, the
 * target and both ends of every bridge. Land edges are allowed only when the
 * straight line stays out of open water; bridge edges follow the deck. The
 * golden dotted line therefore leads over Pinewatch Bridge, Frostmere Bridge
 * or the Lighthouse Causeway instead of pointing across a river. Sailing
 * (and the temple quest) keeps the straight line over the lake.
 */
function routePoints(target) {
  const start = { x: player.x, y: player.y };
  const end = { x: target.x, y: target.y };
  if (player.mount === 'boat' || questIndex === 3) return [start, end];
  const landClear = (a, b) => {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(1, Math.ceil(len / 30));
    for (let i = 1; i < steps; i++) {
      const x = a.x + (b.x - a.x) * i / steps, y = a.y + (b.y - a.y) * i / steps;
      if (waterAt(x, y) && !onBridge(x, y)) return false;
    }
    return true;
  };
  const nodes = [start, end];
  for (const bridge of BRIDGES) {
    nodes.push({ x: bridge.points[0][0], y: bridge.points[0][1], bridge, endIndex: 0 });
    const last = bridge.points[bridge.points.length - 1];
    nodes.push({ x: last[0], y: last[1], bridge, endIndex: bridge.points.length - 1 });
  }
  const bridgeLen = (bridge) => bridge.points.reduce((sum, p, i, arr) =>
    i ? sum + Math.hypot(p[0] - arr[i - 1][0], p[1] - arr[i - 1][1]) : sum, 0);
  const distTo = new Array(nodes.length).fill(Infinity);
  const prev = new Array(nodes.length).fill(-1);
  const done = new Array(nodes.length).fill(false);
  distTo[0] = 0;
  for (let iter = 0; iter < nodes.length; iter++) {
    let u = -1, best = Infinity;
    for (let i = 0; i < nodes.length; i++) if (!done[i] && distTo[i] < best) { best = distTo[i]; u = i; }
    if (u < 0) break;
    done[u] = true;
    if (u === 1) break;
    for (let v = 0; v < nodes.length; v++) {
      if (v === u || done[v]) continue;
      const a = nodes[u], b = nodes[v];
      const sameBridge = a.bridge && a.bridge === b.bridge;
      let w = null;
      if (sameBridge) w = bridgeLen(a.bridge);
      else if (landClear(a, b)) w = Math.hypot(b.x - a.x, b.y - a.y);
      if (w !== null && distTo[u] + w < distTo[v]) { distTo[v] = distTo[u] + w; prev[v] = u; }
    }
  }
  if (!isFinite(distTo[1])) return [start, end]; // no land route (shouldn't happen)
  const chain = [];
  for (let cur = 1; cur !== -1; cur = prev[cur]) chain.unshift(cur);
  const points = [];
  for (let i = 0; i < chain.length; i++) {
    const node = nodes[chain[i]];
    const next = i + 1 < chain.length ? nodes[chain[i + 1]] : null;
    if (next && node.bridge && node.bridge === next.bridge) {
      const pts = node.endIndex === 0 ? node.bridge.points : [...node.bridge.points].reverse();
      for (const [x, y] of pts) points.push({ x, y });
      i++; // far bank already added as the deck's last point
    } else points.push({ x: node.x, y: node.y });
  }
  points[0] = start;
  return points;
}

// ---------------------------------------------------------------- drawing
function roundRect(x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function panel(x, y, w, h) {
  g.fillStyle = 'rgba(16,22,38,0.78)'; roundRect(x, y, w, h, 14); g.fill();
  g.strokeStyle = 'rgba(255,209,102,0.55)'; g.lineWidth = 2; g.stroke();
}
function text(str, x, y, size = 17, color = '#fff7e6', align = 'left', bold = false) {
  g.font = `${bold ? '700 ' : ''}${size}px Georgia, serif`;
  g.textAlign = align; g.fillStyle = 'rgba(0,0,0,0.45)';
  g.fillText(str, x + 1.5, y + 1.5);
  g.fillStyle = color; g.fillText(str, x, y);
}

// Word-wrapped text for narrow (portrait) panels; returns the next free y.
function wrappedText(str, x, y, size, color, align, maxWidth, lineHeight, bold = false) {
  g.font = `${bold ? '700 ' : ''}${size}px Georgia, serif`;
  const words = String(str).split(' ');
  let line = '';
  for (const w of words) {
    const trial = line ? `${line} ${w}` : w;
    if (g.measureText(trial).width > maxWidth && line) { text(line, x, y, size, color, align, bold); y += lineHeight; line = w; }
    else line = trial;
  }
  if (line) { text(line, x, y, size, color, align, bold); y += lineHeight; }
  return y;
}

function drawWorld() {
  const W = VW, H = VH;
  const ez = effZoom();
  const viewW = W / ez, viewH = H / ez;
  const left = camX - viewW / 2, top = camY - viewH / 2;
  g.save();
  g.translate(W / 2, H / 2); g.scale(ez, ez); g.translate(-camX, -camY);
  g.drawImage(terrain, left / 2, top / 2, viewW / 2, viewH / 2, left, top, viewW, viewH);

  // Animated water sparkle.
  g.fillStyle = 'rgba(255,255,255,0.35)';
  const rnd = mulberry32(31);
  for (let i = 0; i < 260; i++) {
    const x = rnd() * WORLD_W, y = rnd() * WORLD_H;
    if (x < left || x > left + viewW || y < top || y > top + viewH || !waterAt(x, y)) continue;
    const tw = Math.sin(time * 2.4 + i * 1.7) * 0.5 + 0.5;
    g.globalAlpha = tw * 0.7;
    g.fillRect(x, y, 16 + tw * 14, 3);
  }
  g.globalAlpha = 1;

  // Quest route: a golden dotted road from your boots to the objective.
  const target = questIndex < QUESTS.length ? QUESTS[questIndex].target() : null;
  if (target) {
    g.strokeStyle = 'rgba(255,209,102,0.95)'; g.lineWidth = 5; g.lineCap = 'round';
    g.setLineDash([2, 17]); g.lineDashOffset = -time * 46;
    const route = routePoints(target);
    g.beginPath();
    route.forEach((p, i) => i ? g.lineTo(p.x, p.y - 8) : g.moveTo(p.x, p.y - 8));
    g.stroke(); g.setLineDash([]);
    const bobY = Math.sin(time * 3.2) * 9;
    g.fillStyle = '#ffd166';
    g.beginPath(); g.moveTo(target.x, target.y - 118 + bobY); g.lineTo(target.x - 17, target.y - 152 + bobY); g.lineTo(target.x + 17, target.y - 152 + bobY); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(120,80,10,0.8)'; g.lineWidth = 2.5; g.stroke();
    g.fillStyle = '#7a5210'; g.font = '700 24px Georgia, serif'; g.textAlign = 'center';
    g.fillText('!', target.x, target.y - 126 + bobY);
  }

  // Bridge rail posts and lanterns stand on the decks painted in the terrain.
  const night = nightAmount();
  drawBridgeRails(g, left, top, viewW, viewH, time, night);
  for (const bridge of BRIDGES) {
    const mid = bridge.points[Math.floor(bridge.points.length / 2)];
    if (mid[0] < left - 220 || mid[0] > left + viewW + 220 || mid[1] < top - 220 || mid[1] > top + viewH + 220) continue;
    g.font = '700 19px Georgia, serif';
    const w = g.measureText(bridge.name).width + 28;
    g.fillStyle = 'rgba(16,22,38,0.62)'; roundRect(mid[0] - w / 2, mid[1] - 128, w, 34, 17); g.fill();
    g.strokeStyle = 'rgba(255,209,102,0.6)'; g.lineWidth = 1.6; g.stroke();
    text(bridge.name, mid[0], mid[1] - 104, 19, '#ffe9a8', 'center', true);
  }

  // Everything standing on the ground, painted back to front.
  const drawables = [];
  for (const p of props) if (p.x > left - 90 && p.x < left + viewW + 90 && p.y > top - 160 && p.y < top + viewH + 90)
    drawables.push({ y: p.y, fn: () => drawProp(g, p, time) });
  for (const h of houses) if (h.x > left - 160 && h.x < left + viewW + 160 && h.y > top - 220 && h.y < top + viewH + 160)
    drawables.push({ y: h.y + h.h / 2, fn: () => drawHouse(g, h, night) });
  for (const p of PLACES) if (p.houses === 0 || p.kind === 'windmill')
    drawables.push({ y: p.y + 30, fn: () => drawLandmark(g, p, time, night, beaconLit) });
  for (const n of npcs) drawables.push({ y: n.y, fn: () => {
    drawPerson(g, n.x, n.y, { cloak: n.cloak, step: n.step, dir: n.dir, lantern: night > 0.3 });
    text(n.name, n.x, n.y - 86, 16, '#fff7e6', 'center', true);
    if ((questIndex === 0 && n.id === 'maren') || (questIndex === 1 && n.id === 'bram')) {
      g.fillStyle = '#ffd166'; g.font = '700 30px Georgia, serif'; g.textAlign = 'center';
      g.fillText('!', n.x, n.y - 104 + Math.sin(time * 3.4) * 5);
    }
  }});
  for (const e of enemies) if (e.hp > 0) drawables.push({ y: e.y, fn: () => drawEnemy(g, e, time) });
  if (player.mount !== 'horse') drawables.push({ y: horse.y, fn: () => drawHorse(g, horse.x, horse.y, horse.dir, 0, false) });
  if (player.mount !== 'boat') drawables.push({ y: boat.y, fn: () => drawBoat(g, boat.x, boat.y, boat.dir, time, false) });
  drawables.push({ y: player.y + 4, fn: () => {
    if (player.hurtCd > 0.45) g.globalAlpha = 0.55;
    if (player.mount === 'horse') drawHorse(g, player.x, player.y, player.dir, player.step, true);
    else if (player.mount === 'boat') drawBoat(g, player.x, player.y, player.dir, time, true);
    else drawPerson(g, player.x, player.y, { cloak: '#2e6f8e', step: player.step, dir: player.dir, lantern: true, scale: 1.08 });
    g.globalAlpha = 1;
    // Sword swing arc.
    if (player.attackCd > 0.2) {
      g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 6; g.lineCap = 'round';
      g.beginPath(); g.arc(player.x, player.y - 36, 62, player.dir > 0 ? -1.1 : Math.PI - 0.6, player.dir > 0 ? 0.6 : Math.PI + 1.1, player.dir < 0); g.stroke();
    }
  }});
  drawables.sort((a, b) => a.y - b.y).forEach(d => d.fn());

  // Place nameplates.
  for (const p of PLACES) {
    if (p.x < left - 200 || p.x > left + viewW + 200 || p.y < top - 200 || p.y > top + viewH + 200) continue;
    const labelY = p.kind === 'lighthouse' ? p.y - 292 : p.kind === 'spire' ? p.y - 330 : p.y - 168;
    g.font = '700 21px Georgia, serif';
    const w = g.measureText(p.name).width + 30;
    g.fillStyle = 'rgba(16,22,38,0.62)'; roundRect(p.x - w / 2, labelY - 26, w, 36, 18); g.fill();
    g.strokeStyle = 'rgba(255,209,102,0.6)'; g.lineWidth = 1.6; g.stroke();
    text(p.name, p.x, labelY, 21, '#ffe9a8', 'center', true);
  }

  for (const p of particles) {
    g.globalAlpha = clamp(p.life, 0, 1);
    g.fillStyle = p.color;
    g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  for (const f of floaters) text(f.text, f.x, f.y, 21, f.color, 'center', true);
  g.restore();

  // Day/night wash, golden-hour warmth, weather.
  // (night was measured above, before the drawables pass)
  if (night > 0.02) { g.fillStyle = `rgba(14,20,52,${night * 0.44})`; g.fillRect(0, 0, W, H); }
  const dusk = clamp(1 - Math.abs(dayTime - 0.72) * 9, 0, 1) + clamp(1 - Math.abs(dayTime - 0.28) * 9, 0, 1);
  if (dusk > 0.03) { g.fillStyle = `rgba(255,150,70,${dusk * 0.13})`; g.fillRect(0, 0, W, H); }
  if (weather === 'rain' && biomeAt(player.x, player.y) !== 'desert') {
    g.strokeStyle = 'rgba(180,215,255,0.55)'; g.lineWidth = 2; g.lineCap = 'round';
    g.beginPath();
    for (let i = 0; i < 130; i++) {
      const x = (i * 173 + time * 620) % W, y = (i * 291 + time * 980) % H;
      g.moveTo(x, y); g.lineTo(x - 7, y + 24);
    }
    g.stroke();
  }
  if (biomeAt(player.x, player.y) === 'snow') {
    g.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 110; i++) {
      const x = (i * 197 + Math.sin(time + i) * 26 + time * 40) % W, y = (i * 149 + time * 120) % H;
      g.beginPath(); g.arc(x, y, 2.6, 0, Math.PI * 2); g.fill();
    }
  }
  if (weather === 'mist') { g.fillStyle = 'rgba(230,238,245,0.20)'; g.fillRect(0, 0, W, H); }
  // Vignette.
  const vg = g.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(8,10,24,0.38)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
}

function drawMinimap(x, y, size) {
  panel(x - 8, y - 8, size + 16, size * WORLD_H / WORLD_W + 16);
  g.save();
  roundRect(x, y, size, size * WORLD_H / WORLD_W, 10); g.clip();
  g.drawImage(terrain, x, y, size, size * WORLD_H / WORLD_W);
  const sx = size / WORLD_W, sy = size * WORLD_H / WORLD_W / WORLD_H;
  for (const p of PLACES) {
    g.fillStyle = '#ffd166'; g.strokeStyle = 'rgba(90,60,10,0.9)'; g.lineWidth = 1.4;
    g.beginPath(); g.arc(x + p.x * sx, y + p.y * sy, 4.4, 0, Math.PI * 2); g.fill(); g.stroke();
  }
  const target = questIndex < QUESTS.length ? QUESTS[questIndex].target() : null;
  if (target) {
    g.strokeStyle = '#ffd166'; g.lineWidth = 2.4; g.setLineDash([4, 5]);
    g.beginPath();
    routePoints(target).forEach((p, i) => i ? g.lineTo(x + p.x * sx, y + p.y * sy) : g.moveTo(x + p.x * sx, y + p.y * sy));
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = '#ffdf6b'; g.beginPath(); g.arc(x + target.x * sx, y + target.y * sy, 6 + Math.sin(time * 4) * 1.6, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = '#ffffff'; g.strokeStyle = '#2e6f8e'; g.lineWidth = 2.6;
  g.beginPath(); g.arc(x + player.x * sx, y + player.y * sy, 6, 0, Math.PI * 2); g.fill(); g.stroke();
  g.restore();
  text('EMBERVALE', x + size / 2, y - 16, 15, '#ffe9a8', 'center', true);
}

function drawHUD() {
  const W = VW;
  const portrait = isPortrait();
  // Title + vitals, top-left (portrait: same panel, minimap shrinks beside it).
  panel(18, 18, 330, 118);
  text('EMBERVALE', 38, 52, 27, '#ffd166', 'left', true);
  text('Lanterns of the Nine Roads', 38, 76, 15, '#cfe3f5');
  for (let i = 0; i < player.maxHp; i++) {
    g.fillStyle = i < player.hp ? '#ff6b7a' : 'rgba(255,255,255,0.22)';
    const hx = 44 + i * 19, hy = 102;
    g.beginPath();
    g.moveTo(hx, hy + 7);
    g.bezierCurveTo(hx - 11, hy - 4, hx - 5, hy - 13, hx, hy - 6);
    g.bezierCurveTo(hx + 5, hy - 13, hx + 11, hy - 4, hx, hy + 7);
    g.fill();
  }
  g.fillStyle = 'rgba(255,255,255,0.18)'; roundRect(38, 116, 170, 9, 5); g.fill();
  g.fillStyle = '#8fe388'; roundRect(38, 116, 170 * player.stamina / 100, 9, 5); g.fill();
  text(`Lv ${player.level}`, 242, 110, 17, '#fff7e6', 'left', true);
  g.fillStyle = '#ffd166'; g.beginPath(); g.arc(298, 103, 9, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#a8741a'; g.font = '700 13px Georgia, serif'; g.textAlign = 'center'; g.fillText('c', 298, 108);
  text(`${player.coins}`, 312, 110, 18, '#ffe9a8', 'left', true);

  if (portrait) drawMinimap(W - 218, 34, 184);
  else drawMinimap(W - 252, 34, 218);

  // Compass + clock. Landscape: top-centre. Portrait: under the vitals panel,
  // so it never collides with the vitals or the minimap.
  const compX = portrait ? 18 : W / 2 - 150;
  const compY = portrait ? 150 : 18;
  panel(compX, compY, 300, 46);
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  dirs.forEach((d, i) => text(d, compX + 32 + i * 34, compY + 31, 16, d === 'N' ? '#ffd166' : '#cfe3f5', 'center', d === 'N'));
  const hour = Math.floor(dayTime * 24), min = Math.floor((dayTime * 24 - hour) * 60);
  const clock = `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  const skyIcon = nightAmount() > 0.45 ? '☾' : '☀';
  text(`${skyIcon} ${clock}  ${weather === 'rain' ? '☂ rain' : weather}`, compX + 150, compY + 70, 16, '#ffe9a8', 'center', true);

  // Quest tracker, right side.
  if (questIndex < QUESTS.length) {
    const q = QUESTS[questIndex];
    const target = q.target();
    const metres = target ? Math.round(dist(player, target) / 10) : 0;
    // Portrait: quest card sits under the compass, full width, bigger type.
    const qx = portrait ? 18 : W - 368, qy = portrait ? 248 : 232;
    const qw = portrait ? W - 36 : 350;
    panel(qx, qy, qw, portrait ? 118 : 104);
    text('◆ MAIN QUEST', qx + 24, qy + 32, portrait ? 16 : 14, '#ffd166', 'left', true);
    text(q.title, qx + 24, qy + (portrait ? 66 : 58), portrait ? 25 : 21, '#fff7e6', 'left', true);
    const progress = q.count ? `  (${questCount}/${q.count})` : '';
    text(q.text + progress, qx + 24, qy + (portrait ? 98 : 82), portrait ? 18 : 15.5, '#cfe3f5');
    text(`➤ ${metres} m`, qx + qw - 24, qy + (portrait ? 66 : 58), portrait ? 20 : 17, '#ffd166', 'right', true);
  }

  // Controls + context prompt, bottom (touch players have stick + buttons).
  if (!touchUI) {
    panel(18, VH - 58, 648, 42);
    text('WASD move · Mouse aim · Click attack · E talk/gather · F horse/boat · M map · Shift sprint', 36, VH - 31, 15, '#e8f2fb');
  }
  let prompt = null;
  for (const n of npcs) if (dist(player, n) < 95) prompt = `E — Talk to ${n.name}`;
  if (!prompt && nearestProp('moonherb') && dist(player, nearestProp('moonherb')) < 80) prompt = 'E — Gather moonherb';
  if (!prompt && dist(player, horse) < 110 && !player.mount) prompt = 'F — Ride Bramble the horse';
  if (!prompt && dist(player, boat) < 150 && !player.mount) prompt = 'F — Sail Sella\'s boat';
  if (prompt) {
    // Portrait: float above the stick/buttons so thumbs never cover it.
    const py = portrait ? VH - 300 : touchUI ? VH - 196 : VH - 118;
    const pw = Math.min(420, VW - 36);
    panel(VW / 2 - pw / 2, py, pw, 48);
    text(prompt, VW / 2, py + 32, portrait ? 20 : 18, '#ffe9a8', 'center', true);
  }
  if (toast && toastTimer > 0) {
    g.globalAlpha = clamp(toastTimer, 0, 1);
    const tw = Math.min(560, VW - 36);
    const ty = portrait ? 392 : 108; // below the portrait quest card
    panel(VW / 2 - tw / 2, ty, tw, 50);
    wrappedText(toast, VW / 2, ty + 33, 19, '#ffe9a8', 'center', tw - 36, 24, true);
    g.globalAlpha = 1;
  }
  if (dialog) {
    const dx = portrait ? 18 : 190;
    const dw = portrait ? VW - 36 : VW - 380;
    const dh = portrait ? 150 : 112;
    const dy = portrait ? VH - 470 : touchUI ? VH - 330 : VH - 196;
    panel(dx, dy, dw, dh);
    text(dialog.name, dx + 36, dy + 42, 21, '#ffd166', 'left', true);
    wrappedText(dialog.line, dx + 36, dy + 78, 18, '#fff7e6', 'left', dw - 72, 25);
    text(touchUI ? 'E — close' : 'E — close', dx + dw - 36, dy + dh - 16, 14, '#cfe3f5', 'right');
  }
}

function drawBigMap() {
  const W = VW, H = VH;
  g.fillStyle = 'rgba(10,14,28,0.82)'; g.fillRect(0, 0, W, H);
  let mw = Math.min(980, W - (isPortrait() ? 56 : 90)), mh = mw * WORLD_H / WORLD_W;
  if (mh > H - 200) { mh = H - 200; mw = mh * WORLD_W / WORLD_H; }
  const mx = (W - mw) / 2, my = (H - mh) / 2 + 16;
  panel(mx - 22, my - 66, mw + 44, mh + 96);
  if (isPortrait()) {
    text('THE VALE OF EMBERS', W / 2, my - 36, 26, '#ffd166', 'center', true);
    text('Nine Roads, five settlements, one dark beacon', W / 2, my - 10, 17, '#ffe9a8', 'center');
  } else {
    text('THE VALE OF EMBERS — Nine Roads, five settlements, one dark beacon', W / 2, my - 30, 23, '#ffd166', 'center', true);
  }
  g.save(); roundRect(mx, my, mw, mh, 12); g.clip();
  g.drawImage(terrain, mx, my, mw, mh);
  const sx = mw / WORLD_W, sy = mh / WORLD_H;
  const target = questIndex < QUESTS.length ? QUESTS[questIndex].target() : null;
  if (target) {
    g.strokeStyle = '#ffd166'; g.lineWidth = 4; g.setLineDash([3, 12]); g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath();
    routePoints(target).forEach((p, i) => i ? g.lineTo(mx + p.x * sx, my + p.y * sy) : g.moveTo(mx + p.x * sx, my + p.y * sy));
    g.stroke(); g.setLineDash([]);
  }
  g.restore();
  for (const p of PLACES) {
    const px = mx + p.x * sx, py = my + p.y * sy;
    g.fillStyle = '#ffd166'; g.strokeStyle = 'rgba(90,60,10,0.95)'; g.lineWidth = 2;
    g.beginPath(); g.arc(px, py, 7, 0, Math.PI * 2); g.fill(); g.stroke();
    text(p.name, px, py - 14, isPortrait() ? 15 : 17, '#ffffff', 'center', true);
  }
  g.fillStyle = '#ffffff'; g.strokeStyle = '#2e6f8e'; g.lineWidth = 3.4;
  g.beginPath(); g.arc(mx + player.x * sx, my + player.y * sy, 9, 0, Math.PI * 2); g.fill(); g.stroke();
  text('You', mx + player.x * sx, my + player.y * sy - 18, 16, '#aef2ff', 'center', true);
  if (questIndex < QUESTS.length)
    wrappedText(`◆ ${QUESTS[questIndex].title} — ${QUESTS[questIndex].text}`, W / 2, my + mh + 40, 18, '#ffe9a8', 'center', Math.min(920, W - 70), 24, true);
  text(touchUI ? '🗺 — close map' : 'M — close map', W / 2, my + mh + 68, 15, '#cfe3f5', 'center');
}

function drawTitle() {
  const W = VW, H = VH;
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(12,18,40,0.25)'); grad.addColorStop(1, 'rgba(12,18,40,0.78)');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  const portrait = isPortrait();
  const titleY = portrait ? H * 0.16 : 218;
  text('EMBERVALE', W / 2, titleY, portrait ? 76 : 92, '#ffd166', 'center', true);
  text('— Lanterns of the Nine Roads —', W / 2, titleY + 52, portrait ? 27 : 30, '#fff7e6', 'center');
  wrappedText('Cross snow, forest, lake and desert. Ride, sail, gather, fight — and relight the beacon of Sunspire.',
    W / 2, titleY + 108, 20, '#e8f2fb', 'center', Math.min(880, W - 64), 27);
  const panelW = Math.min(500, W - 48);
  const panelY = portrait ? H * 0.42 : 372;
  panel(W / 2 - panelW / 2, panelY, panelW, 168);
  const lines = touchUI
    ? ['Left stick — move (push far to sprint)',
       '⚔ attack    E talk & gather    🐴 ride / sail',
       '🗺 world map        Tap the world to swing there']
    : ['WASD / Arrows — move        Mouse — aim, Click — attack',
       'E — talk & gather            F — ride horse / sail boat',
       'M — world map                Shift — sprint'];
  lines.forEach((l, i) => text(l, W / 2, panelY + 52 + i * 40, portrait ? 18 : 19, '#fff7e6', 'center'));
  const pulse = 0.75 + Math.sin(time * 3.4) * 0.25;
  g.globalAlpha = pulse;
  text(touchUI ? '▶  Tap to begin' : '▶  Click or press Enter to begin', W / 2, portrait ? panelY + 250 : 622, 28, '#ffd166', 'center', true);
  g.globalAlpha = 1;
}

function drawEnd() {
  const W = VW, H = VH;
  g.fillStyle = won ? 'rgba(40,26,6,0.55)' : 'rgba(30,8,10,0.68)';
  g.fillRect(0, 0, W, H);
  const portrait = isPortrait();
  const ey = portrait ? H * 0.30 : 300;
  const wrapW = Math.min(900, W - 64);
  if (won) {
    wrappedText('☀ THE BEACON BURNS AGAIN ☀', W / 2, ey, portrait ? 44 : 54, '#ffd166', 'center', wrapW, 54, true);
    wrappedText('Light runs down the Nine Roads. Emberwick, Pinewatch, Lakehaven, Frostmere and Sunspire answer, lantern by lantern. The vale is yours to wander.',
      W / 2, ey + (portrait ? 120 : 62), 22, '#fff7e6', 'center', wrapW, 30);
    text(`Level ${player.level} · ${player.coins} coins · all six quests complete`, W / 2, ey + (portrait ? 250 : 152), 20, '#ffe9a8', 'center', true);
  } else {
    wrappedText('THE LANTERN GOES OUT', W / 2, ey + 20, portrait ? 44 : 54, '#ff9d8a', 'center', wrapW, 54, true);
    wrappedText('The vale keeps your story. Someone will light the road again.', W / 2, ey + (portrait ? 140 : 82), 22, '#fff7e6', 'center', wrapW, 30);
  }
  wrappedText(touchUI ? 'Tap to play again' : 'Press R to play again — or keep wandering, the world stays open',
    W / 2, portrait ? ey + 360 : 520, 20, '#cfe3f5', 'center', wrapW, 27);
}

// ---------------------------------------------------------------- staging for screenshots
function stageShot(name) {
  started = true;
  if (name === 'cover') {
    // Golden morning outside Emberwick: village, horse, elder, route north-west.
    player.x = 2290; player.y = 2290; player.dir = 1; questIndex = 1;
    horse.x = 2420; horse.y = 2340; horse.dir = -1;
    dayTime = 0.36; weather = 'clear'; zoom = 0.86;
    camX = 2400; camY = 2130;
    showToast('New quest: A Parcel for Pinewatch');
  } else if (name === 'map') {
    player.x = 2380; player.y = 2160; questIndex = 1; dayTime = 0.42; mapOpen = true;
    camX = player.x; camY = player.y;
  } else if (name === 'night') {
    // Sailing the lake at night toward the glowing Sunken Temple.
    player.x = 1580; player.y = 2900; player.dir = -1; player.mount = 'boat';
    boat.x = player.x; boat.y = player.y; boat.dir = -1;
    questIndex = 3; dayTime = 0.94; weather = 'clear'; zoom = 0.95;
    camX = 1420; camY = 2880;
    showToast('The Sunken Temple glows beneath the lake');
  } else if (name === 'bridge') {
    // Riding the wide Pinewatch Bridge over the river, parcel quest active.
    player.x = 1418; player.y = 1455; player.dir = -1; player.mount = 'horse';
    horse.x = player.x; horse.y = player.y; horse.dir = -1; horse.step = 2;
    questIndex = 1; dayTime = 0.36; weather = 'clear'; zoom = 1.05;
    camX = 1379; camY = 1430;
    showToast('Pinewatch Bridge — wide enough for horse and rider');
  } else if (name === 'desert') {
    // Riding into Sunspire at dusk, beacon quest active, wolves behind.
    player.x = 4180; player.y = 1980; player.dir = 1; player.mount = 'horse';
    horse.x = player.x; horse.y = player.y; horse.dir = 1;
    questIndex = 5; dayTime = 0.70; weather = 'clear'; zoom = 0.92;
    camX = 4340; camY = 1880;
    showToast('Sunspire — relight the beacon');
  }
  time = 6.4; // fixed phase so lanterns, blades and markers pose well
}
if (SHOT) stageShot(SHOT);

// ---------------------------------------------------------------- loop
function frame(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
  lastTs = ts;
  if (started && !mapOpen) update(dt);
  else time += dt;
  // Paint in logical units, scaled uniformly to the real screen (letterboxed
  // only when the aspect clamp bites), at full devicePixelRatio sharpness.
  const dprScale = canvas.width / cssW;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#0b1020'; g.fillRect(0, 0, canvas.width, canvas.height);
  g.setTransform(viewScale * dprScale, 0, 0, viewScale * dprScale, viewOffX * dprScale, viewOffY * dprScale);
  drawWorld();
  if (started) drawHUD();
  if (mapOpen) drawBigMap();
  if (!started) drawTitle();
  if (won || dead) drawEnd();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
