// main.js — Emberfall Vale: game state, input, movement and the frame loop.
import { WORLD, SPAWN, CART_HOME, PETALS, COINS, THORNS, HOUSES, TREES, place, terrainAt, isWater, roadDistance } from "./world.js";
import { drawScene } from "./render.js";
import { QUESTS, questComplete } from "./quests.js";
import { updateHud, drawMap, toast } from "./hud.js";
import { wakeAudio, chime, coinSound, questSound, thud } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const minimap = document.getElementById("minimap");
const bigmap = document.getElementById("bigmap");
const $ = (id) => document.getElementById(id);

const state = {
  mode: "title", time: 0, elapsed: 0, camYaw: SPAWN.yaw, camYawGoal: SPAWN.yaw,
  player: { x: SPAWN.x, y: SPAWN.y, vx: 0, vy: 0, speed: 0, phase: 0, moving: false,
            health: 100, stamina: 100, jumpZ: 0, jumpV: 0, heading: SPAWN.yaw },
  cart: { x: CART_HOME.x, y: CART_HOME.y, yaw: -0.5, speed: 0 },
  riding: false, coins: 0, petals: 0, questIndex: 0, beaconLit: false,
  distanceWalked: 0, particles: [], birds: [], npcs: [],
};
const NPC_DEFS = [
  ["Maren", "#7a4a8e", 1300, 1935], ["Tobin", "#3f6d8e", 1240, 2020], ["Wren", "#57a773", 1370, 2010],
  ["Old Fen", "#8a6b45", 1500, 2200], ["Pell", "#c96f4a", 1120, 700],
];
state.npcs = NPC_DEFS.map(([name, cloak, x, y], i) => ({
  name, cloak, x, y, homeX: x, homeY: y, phase: i * 2, moving: false, target: null, wait: i,
}));
for (let i = 0; i < 7; i++)
  state.birds.push({ x: 200 + i * 90, y: 500 + i * 260, seed: i * 1.7, vx: 14 + i * 2 });

const keys = new Set();
let dragging = false, lastPointerX = 0;
addEventListener("keydown", (e) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.code === "Enter" && state.mode === "title") startGame();
  if (e.code === "KeyE" && state.mode === "play") toggleCart();
  if (e.code === "KeyM") toggleMap();
  if (e.code === "KeyP" || e.code === "Escape") togglePause();
  if (e.code === "KeyR" && state.mode !== "title") resetGame();
});
addEventListener("keyup", (e) => keys.delete(e.code));
canvas.addEventListener("pointerdown", (e) => { dragging = true; lastPointerX = e.clientX; wakeAudio(); });
addEventListener("pointerup", () => { dragging = false; });
addEventListener("pointermove", (e) => {
  if (!dragging) return;
  state.camYawGoal -= (e.clientX - lastPointerX) * 0.005;
  lastPointerX = e.clientX;
});
$("startBtn").addEventListener("click", startGame);
$("againBtn").addEventListener("click", resetGame);
$("resumeBtn").addEventListener("click", togglePause);
$("mapScreen").addEventListener("click", toggleMap);

function show(id, on) { $(id).style.display = on ? "flex" : "none"; }
function startGame() {
  wakeAudio();
  state.mode = "play";
  state.camYaw = state.camYawGoal = SPAWN.yaw;
  show("titleScreen", false);
  toast("Errand 1: speak with Elder Maren in Bramblewick");
}
function toggleMap() {
  if (state.mode === "play") { state.mode = "map"; show("mapScreen", true); }
  else if (state.mode === "map") { state.mode = "play"; show("mapScreen", false); }
}
function togglePause() {
  if (state.mode === "play") { state.mode = "pause"; show("pauseScreen", true); }
  else if (state.mode === "pause") { state.mode = "play"; show("pauseScreen", false); }
}
function resetGame() {
  const p = state.player;
  Object.assign(p, { x: SPAWN.x, y: SPAWN.y, vx: 0, vy: 0, health: 100, stamina: 100, jumpZ: 0 });
  Object.assign(state.cart, { x: CART_HOME.x, y: CART_HOME.y, yaw: -0.5, speed: 0 });
  state.riding = false; state.coins = 0; state.petals = 0; state.questIndex = 0;
  state.beaconLit = false; state.elapsed = 0; state.distanceWalked = 0;
  state.camYaw = state.camYawGoal = SPAWN.yaw;
  for (const item of [...PETALS, ...COINS]) item.taken = false;
  show("endScreen", false); show("pauseScreen", false); show("mapScreen", false);
  state.mode = "play";
  toast("A fresh morning in Emberfall Vale");
}
function toggleCart() {
  const p = state.player;
  if (state.riding) {
    state.riding = false;
    p.x = state.cart.x + Math.cos(state.cart.yaw) * 55;
    p.y = state.cart.y + Math.sin(state.cart.yaw) * 55;
    toast("You hop off the wind-cart");
  } else if (Math.hypot(p.x - state.cart.x, p.y - state.cart.y) < 95) {
    state.riding = true; wakeAudio(); chime();
    toast("The sail fills — W to roll, A/D to steer");
  }
}
function burst(x, y, color, n = 14, h = 18) {
  for (let i = 0; i < n; i++)
    state.particles.push({ x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.5) * 30,
      h: h + Math.random() * 22, life: 0.9, size: 3.4, color });
}

function movePlayer(dt) {
  const p = state.player;
  const fwd = (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) - (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0);
  const strafe = (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) - (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0);
  const sprinting = (keys.has("ShiftLeft") || keys.has("ShiftRight")) && p.stamina > 1 && fwd > 0;
  const ground = terrainAt(p.x, p.y);
  let top = sprinting ? 265 : 158;
  if (ground === "road") top *= 1.18;               // roads reward route choice
  if (isWater(p.x, p.y)) top *= 0.42;               // wading is slow
  if (ground === "forest floor") top *= 0.82;
  const dirX = Math.sin(state.camYaw), dirY = -Math.cos(state.camYaw);
  const rightX = Math.cos(state.camYaw), rightY = Math.sin(state.camYaw);
  const wishX = dirX * fwd + rightX * strafe, wishY = dirY * fwd + rightY * strafe;
  const wishLen = Math.hypot(wishX, wishY) || 1;
  const accel = 5.2; // weighty starts and stops
  p.vx += ((wishX / wishLen) * top * Math.min(1, Math.hypot(wishX, wishY)) - p.vx) * Math.min(1, accel * dt);
  p.vy += ((wishY / wishLen) * top * Math.min(1, Math.hypot(wishX, wishY)) - p.vy) * Math.min(1, accel * dt);
  p.x += p.vx * dt; p.y += p.vy * dt;
  p.speed = Math.hypot(p.vx, p.vy);
  p.moving = p.speed > 14;
  if (p.moving) {
    p.phase += dt * p.speed * 0.055;
    p.heading = Math.atan2(p.vx, -p.vy);
    state.distanceWalked += p.speed * dt;
    if (!dragging && fwd > 0) { // camera settles behind you as you run
      let diff = p.heading - state.camYawGoal;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      state.camYawGoal += diff * Math.min(1, dt * 1.1);
    }
    if (Math.random() < dt * 7 && ground === "road") burst(p.x, p.y, "rgba(217,184,120,.8)", 1, 3);
  }
  p.stamina = Math.max(0, Math.min(100, p.stamina + (sprinting && p.moving ? -13 : 15) * dt));
  if (keys.has("Space") && p.jumpZ === 0) { p.jumpV = 235; wakeAudio(); }
  if (p.jumpV !== 0 || p.jumpZ > 0) {
    p.jumpZ += p.jumpV * dt; p.jumpV -= 640 * dt;
    if (p.jumpZ <= 0) { p.jumpZ = 0; p.jumpV = 0; burst(p.x, p.y, "rgba(255,248,231,.9)", 6, 4); }
  }
  collide(p, 20);
  // Ember-thorns sting; deep water chills. Health returns slowly on the road.
  for (const t of THORNS)
    if (Math.hypot(p.x - t.x, p.y - t.y) < t.r && p.jumpZ < 12) hurt(9 * dt, "Ember-thorns sting!");
  if (isWater(p.x, p.y) && p.jumpZ === 0) hurt(2.4 * dt, "The cold water saps you");
  if (ground === "road") p.health = Math.min(100, p.health + 1.6 * dt);
}
let hurtCooldown = 0;
function hurt(amount, why) {
  const p = state.player;
  p.health -= amount;
  if (hurtCooldown <= 0) { toast(why); thud(); hurtCooldown = 2.4; }
  if (p.health <= 0) {
    p.health = 65; p.x = SPAWN.x; p.y = SPAWN.y; p.vx = p.vy = 0;
    toast("You wake in Bramblewick, patched up by Elder Maren");
  }
}
function collide(body, radius) {
  body.x = Math.max(70, Math.min(WORLD.size - 70, body.x));
  body.y = Math.max(70, Math.min(WORLD.size - 70, body.y));
  for (const h of HOUSES) pushOut(body, h.x, h.y, 62 + radius);
  for (const t of TREES) if (Math.abs(t.x - body.x) < 60 && Math.abs(t.y - body.y) < 60) pushOut(body, t.x, t.y, 15 + radius);
  for (const l of [place("lighthouse"), place("windmill"), place("castle")]) pushOut(body, l.x, l.y, 58 + radius);
}
function pushOut(body, x, y, minDist) {
  const dx = body.x - x, dy = body.y - y, d = Math.hypot(dx, dy);
  if (d > 0.01 && d < minDist) { body.x = x + (dx / d) * minDist; body.y = y + (dy / d) * minDist; }
}

function moveCart(dt) {
  const cart = state.cart, p = state.player;
  const throttle = (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) - (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0);
  const steer = (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) - (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0);
  const ground = terrainAt(cart.x, cart.y);
  const top = ground === "road" ? 560 : isWater(cart.x, cart.y) ? 90 : 330;
  cart.speed += (throttle * top - cart.speed) * Math.min(1, dt * (throttle ? 0.75 : 1.5));
  if (Math.abs(cart.speed) > 4) cart.yaw += steer * dt * 1.25 * Math.sign(cart.speed) * Math.min(1, Math.abs(cart.speed) / 220);
  cart.x += Math.sin(cart.yaw) * cart.speed * dt;
  cart.y += -Math.cos(cart.yaw) * cart.speed * dt;
  collide(cart, 30);
  p.x = cart.x; p.y = cart.y; p.speed = Math.abs(cart.speed); p.moving = Math.abs(cart.speed) > 20;
  p.phase += dt * Math.abs(cart.speed) * 0.02;
  state.distanceWalked += Math.abs(cart.speed) * dt;
  if (!dragging && cart.speed > 30) {
    let diff = cart.yaw - state.camYawGoal;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    state.camYawGoal += diff * Math.min(1, dt * 1.6);
  }
  if (Math.abs(cart.speed) > 160 && Math.random() < dt * 16)
    burst(cart.x - Math.sin(cart.yaw) * 40, cart.y + Math.cos(cart.yaw) * 40, "rgba(232,213,170,.85)", 2, 5);
  p.stamina = Math.min(100, p.stamina + 10 * dt);
}

function updateWorld(dt) {
  for (const npc of state.npcs) {
    npc.wait -= dt;
    if (!npc.target && npc.wait <= 0)
      npc.target = { x: npc.homeX + (Math.random() - 0.5) * 260, y: npc.homeY + (Math.random() - 0.5) * 260 };
    if (npc.target) {
      const dx = npc.target.x - npc.x, dy = npc.target.y - npc.y, d = Math.hypot(dx, dy);
      npc.moving = d > 12;
      if (npc.moving) { npc.x += (dx / d) * 52 * dt; npc.y += (dy / d) * 52 * dt; npc.phase += dt * 5; }
      else { npc.target = null; npc.wait = 1 + Math.random() * 3; }
    }
  }
  for (const b of state.birds) {
    b.x += b.vx * dt; b.y += Math.sin(state.time * 0.4 + b.seed) * 9 * dt;
    if (b.x > WORLD.size) b.x = 60;
  }
  state.particles = state.particles.filter((pt) => (pt.life -= dt * 1.1) > 0);
  for (const pt of state.particles) pt.h += dt * 16;
  hurtCooldown = Math.max(0, hurtCooldown - dt);

  const p = state.player;
  if (state.staged) return;
  for (const petal of PETALS)
    if (!petal.taken && Math.hypot(p.x - petal.x, p.y - petal.y) < 46) {
      petal.taken = true; state.petals++; chime(); burst(petal.x, petal.y, "#ffb84d");
      toast(`Sunpetal gathered (${state.petals} of 30)`);
    }
  for (const coin of COINS)
    if (!coin.taken && Math.hypot(p.x - coin.x, p.y - coin.y) < 46) {
      coin.taken = true; state.coins += 3; coinSound(); burst(coin.x, coin.y, "#f2c14e", 10);
    }
  const quest = QUESTS[state.questIndex];
  if (quest && questComplete(quest, state)) {
    state.coins += quest.reward; questSound();
    burst(p.x, p.y, "#ffd98c", 30, 34);
    toast(`${quest.done} (+${quest.reward} coins)`);
    state.questIndex++;
    if (state.questIndex >= QUESTS.length) {
      state.beaconLit = true; state.mode = "end";
      const mins = Math.floor(state.elapsed / 60), secs = Math.round(state.elapsed % 60);
      $("endStats").textContent =
        `Finished in ${mins}m ${secs}s · ${state.coins} coins · ${state.petals} of 30 sunpetals · ` +
        `${(state.distanceWalked / 1000).toFixed(1)} km travelled across Emberfall Vale`;
      show("endScreen", true);
    }
  }
}

// Screenshot staging: ?shot=cover|vehicle|map|end places the traveller in a real,
// reachable moment of the game so the maker can photograph it (see shots.json).
function stageShot(name) {
  const p = state.player;
  show("titleScreen", false); state.mode = "play";
  if (["cover", "vehicle", "map", "end"].includes(name)) state.staged = true; // hold the moment still
  if (name === "cover") { // on the coast road, village behind, landmarks ahead
    Object.assign(p, { x: 1085, y: 1635, health: 92, stamina: 78 });
    state.cart.x = 855; state.cart.y = 1530; state.cart.yaw = -0.7;
    state.coins = 18; state.petals = 7; state.questIndex = 2; state.elapsed = 240;
    state.camYaw = state.camYawGoal = -0.72;
  } else if (name === "vehicle") { // sailing the cart up the mill road, coast on the left
    Object.assign(p, { x: 825, y: 1065, health: 88, stamina: 96 });
    state.cart.x = 825; state.cart.y = 1065; state.cart.yaw = 0.52; state.cart.speed = 430;
    state.riding = true; state.coins = 31; state.petals = 11; state.questIndex = 3; state.elapsed = 420;
    state.camYaw = state.camYawGoal = 0.22;
  } else if (name === "map") {
    Object.assign(p, { x: 1450, y: 1450, health: 100, stamina: 84 });
    state.coins = 24; state.petals = 9; state.questIndex = 4; state.elapsed = 510;
    state.camYaw = state.camYawGoal = 0.5;
    state.mode = "map"; show("mapScreen", true);
  } else if (name === "end") {
    Object.assign(p, { x: 1300, y: 2120, health: 96, stamina: 90 });
    state.cart.x = 1395; state.cart.y = 2065;
    state.coins = 86; state.petals = 19; state.questIndex = QUESTS.length;
    state.beaconLit = true; state.elapsed = 1500; state.distanceWalked = 9840;
    state.camYaw = state.camYawGoal = 0;
    $("endStats").textContent =
      "Finished in 12m 34s · 86 coins · 19 of 30 sunpetals · 9.8 km travelled across Emberfall Vale";
    state.mode = "end"; show("endScreen", true);
  } else { state.mode = "title"; show("titleScreen", true); }
  // Villagers near the camera make every staged moment feel lived-in.
  state.npcs[0].x = p.x + 150; state.npcs[0].y = p.y - 230;
  state.npcs[1].x = p.x - 190; state.npcs[1].y = p.y - 110;
}

function resize() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
}
addEventListener("resize", resize);
resize();
stageShot(new URLSearchParams(location.search).get("shot") || "title");

let last = performance.now(), mapTick = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.time += dt;
  if (state.mode === "play" && !state.staged) {
    state.elapsed += dt;
    if (state.riding) moveCart(dt); else movePlayer(dt);
    updateWorld(dt);
  } else if (state.staged) {
    updateWorld(dt * 0.25); // villagers and gulls still stir in a staged moment
  } else if (state.mode === "title") {
    state.camYawGoal += dt * 0.05; // a slow pan across the vale behind the title
    updateWorld(dt * 0.4);
  }
  let yawDiff = state.camYawGoal - state.camYaw;
  yawDiff = Math.atan2(Math.sin(yawDiff), Math.cos(yawDiff));
  state.camYaw += yawDiff * Math.min(1, dt * 7);

  const quest = QUESTS[state.questIndex];
  const objective = quest ? quest.target() : null;
  const dusk = state.beaconLit ? 0.85 : Math.min(0.55, state.elapsed / 1500);
  drawScene(ctx, canvas.width, canvas.height, { ...state, dusk, objective });
  const dist = objective ? Math.hypot(state.player.x - objective.x, state.player.y - objective.y) : 0;
  updateHud(state, quest, dist);
  if ((mapTick++ & 3) === 0) drawMap(minimap, state, objective, false);
  if (state.mode === "map") drawMap(bigmap, state, objective, true);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
