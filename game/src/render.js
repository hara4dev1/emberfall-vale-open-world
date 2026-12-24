// render.js — a third-person painter: perspective ground, billboarded landmarks,
// a horizon that always shows where you could go next.
import { WORLD, LANDMARKS, TREES, ROCKS, FLOWERS, HOUSES, THORNS, PETALS, COINS, terrainAt } from "./world.js";

const TERRAIN = {
  grass: "#6fae4e", meadow: "#8fbf57", "forest floor": "#4e7d3c", highland: "#8a9a5b",
  road: "#d9b878", sand: "#ecd9a0", sea: "#2e7fa8", lake: "#3d94b8",
};
function rgbOf(color) {
  if (color.startsWith("#")) {
    const n = parseInt(color.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  }
  return color.match(/\d+/g).slice(0, 3).map(Number);
}
function mix(color, target, t) {
  const a = rgbOf(color), b = rgbOf(target);
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(",")})`;
}

export function makeCamera(player, yaw) {
  return { x: player.x - Math.sin(yaw) * 152, y: player.y + Math.cos(yaw) * 152, yaw, eye: 58 };
}
function projector(cam, w, h) {
  const dir = { x: Math.sin(cam.yaw), y: -Math.cos(cam.yaw) };
  const right = { x: Math.cos(cam.yaw), y: Math.sin(cam.yaw) };
  const focal = h * 0.95, horizon = h * 0.40;
  return (x, y, height = 0) => {
    const dx = x - cam.x, dy = y - cam.y;
    const z = dx * dir.x + dy * dir.y;
    const side = dx * right.x + dy * right.y;
    if (z < 12) return null;
    return { sx: w / 2 + (side / z) * focal, sy: horizon + ((cam.eye - height) / z) * focal,
             scale: focal / z, z };
  };
}

function drawSky(ctx, w, h, cam, time, dusk) {
  const horizon = h * 0.40;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon * 1.15);
  sky.addColorStop(0, dusk > 0.5 ? "#3b4470" : "#5fa8d3");
  sky.addColorStop(0.7, dusk > 0.5 ? "#c96f4a" : "#a8d3e8");
  sky.addColorStop(1, dusk > 0.5 ? "#f2a65a" : "#dcefc9");
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, horizon + 2);
  // Sun low over the sea in the west; it sinks as the festival dusk comes on.
  const sunA = ((cam.yaw + Math.PI / 2) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  const sunX = w / 2 - Math.sin(sunA) * w * 0.75;
  const sunY = horizon - (0.42 - dusk * 0.3) * h;
  if (sunX > -80 && sunX < w + 80) {
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 130);
    glow.addColorStop(0, "rgba(255,236,170,.95)"); glow.addColorStop(1, "rgba(255,236,170,0)");
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sunX, sunY, 130, 0, 7); ctx.fill();
    ctx.fillStyle = "#fff3c4"; ctx.beginPath(); ctx.arc(sunX, sunY, 26, 0, 7); ctx.fill();
  }
  // Clouds drift and parallax against the camera yaw.
  ctx.fillStyle = "rgba(255,255,255,.85)";
  for (let i = 0; i < 9; i++) {
    const cx = ((i * 331 + time * 6 - cam.yaw * 260) % (w + 360) + w + 360) % (w + 360) - 180;
    const cy = 34 + (i % 4) * 34, s = 0.7 + (i % 3) * 0.35;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 62 * s, 17 * s, 0, 0, 7);
    ctx.ellipse(cx + 38 * s, cy + 5 * s, 44 * s, 13 * s, 0, 0, 7);
    ctx.fill();
  }
  // Far mountain silhouettes ring the vale, so every heading has a horizon.
  ctx.fillStyle = dusk > 0.5 ? "#4a4468" : "#7d9db8";
  ctx.beginPath(); ctx.moveTo(0, horizon);
  for (let x = 0; x <= w; x += 16) {
    const a = cam.yaw + (x / w - 0.5) * 1.7;
    const peak = Math.max(0, Math.sin(a * 3.1) * 0.6 + Math.sin(a * 7.3 + 2) * 0.4);
    ctx.lineTo(x, horizon - peak * h * 0.16 - 6);
  }
  ctx.lineTo(w, horizon); ctx.closePath(); ctx.fill();
}

function drawGround(ctx, w, h, cam, project, dusk) {
  const horizon = h * 0.40;
  ctx.fillStyle = mix("#6fae4e", "#3d4a63", dusk * 0.55);
  ctx.fillRect(0, horizon, w, h - horizon);
  const cell = 44, range = 1050, cells = [];
  const gx0 = Math.floor((cam.x - range) / cell), gx1 = Math.floor((cam.x + range) / cell);
  const gy0 = Math.floor((cam.y - range) / cell), gy1 = Math.floor((cam.y + range) / cell);
  for (let gx = gx0; gx <= gx1; gx++) for (let gy = gy0; gy <= gy1; gy++) {
    const x = gx * cell, y = gy * cell;
    const cxp = x + cell / 2, cyp = y + cell / 2;
    const d = Math.hypot(cxp - cam.x, cyp - cam.y);
    if (d > range) continue;
    const corners = [project(x, y), project(x + cell, y), project(x + cell, y + cell), project(x, y + cell)];
    if (corners.some((c) => !c)) continue;
    const hash = Math.abs(Math.sin(gx * 127.1 + gy * 311.7) * 43758.5) % 1;
    cells.push({ corners, d, kind: terrainAt(cxp, cyp), shade: hash });
  }
  cells.sort((a, b) => b.d - a.d);
  for (const c of cells) {
    let col = TERRAIN[c.kind];
    if (c.kind === "grass" || c.kind === "meadow" || c.kind === "forest floor")
      col = mix(col, c.shade > 0.5 ? "#ffffff" : "#1d4d1f", 0.028);
    col = mix(col, dusk > 0.5 ? "#e8955a" : "#cfe4d8", Math.min(0.72, c.d / 1350));
    if (dusk > 0.5) col = mix(col, "#2c3350", 0.3);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(c.corners[0].sx, c.corners[0].sy);
    for (let i = 1; i < 4; i++) ctx.lineTo(c.corners[i].sx, c.corners[i].sy);
    ctx.closePath(); ctx.fill();
  }
}

// ---- billboard painters: each takes a projected foot point and a world height ----
function tree(ctx, p, s, hue, dusk) {
  const H = 62 * s * p.scale, W = H * 0.62;
  ctx.fillStyle = "#6b4a2b"; ctx.fillRect(p.sx - W * 0.05, p.sy - H * 0.34, W * 0.1, H * 0.34);
  const greens = ["#2f6b33", "#3d8140", "#57914a"];
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = mix(greens[i], "#23304d", dusk * 0.45);
    ctx.beginPath();
    ctx.arc(p.sx + (i - 1) * W * 0.2, p.sy - H * (0.55 + i * 0.17), W * (0.42 - i * 0.07), 0, 7);
    ctx.fill();
  }
  if (hue > 0.8) { ctx.fillStyle = "#e8a13c"; ctx.beginPath(); ctx.arc(p.sx, p.sy - H * 0.8, W * 0.1, 0, 7); ctx.fill(); }
}
function house(ctx, p, s, hue, dusk) {
  const H = 74 * s * p.scale, W = H * 1.25;
  ctx.fillStyle = mix("#f3e3c2", "#5a5570", dusk * 0.5);
  ctx.fillRect(p.sx - W / 2, p.sy - H * 0.62, W, H * 0.62);
  ctx.fillStyle = mix(["#b5521f", "#8c4a6b", "#3f6d8e"][Math.floor(hue * 3) % 3], "#2c3350", dusk * 0.4);
  ctx.beginPath(); ctx.moveTo(p.sx - W * 0.58, p.sy - H * 0.62);
  ctx.lineTo(p.sx, p.sy - H); ctx.lineTo(p.sx + W * 0.58, p.sy - H * 0.62); ctx.closePath(); ctx.fill();
  ctx.fillStyle = dusk > 0.4 ? "#ffd98c" : "#5b4632";
  ctx.fillRect(p.sx - W * 0.32, p.sy - H * 0.48, W * 0.16, H * 0.18);
  ctx.fillRect(p.sx + W * 0.16, p.sy - H * 0.48, W * 0.16, H * 0.18);
  ctx.fillStyle = "#6b4a2b"; ctx.fillRect(p.sx - W * 0.07, p.sy - H * 0.4, W * 0.14, H * 0.4);
}
function landmark(ctx, p, kind, time, dusk) {
  const u = p.scale;
  if (kind === "lighthouse") {
    const H = 300 * u, W = 62 * u;
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? "#c8452c" : "#f7f0dd";
      const y0 = p.sy - (H * i) / 5, w0 = W * (1 - i * 0.09);
      ctx.fillRect(p.sx - w0 / 2, y0 - H / 5, w0, H / 5 + 1);
    }
    ctx.fillStyle = "#333"; ctx.fillRect(p.sx - W * 0.34, p.sy - H - 26 * u, W * 0.68, 26 * u);
    const beam = 0.35 + dusk * 0.6;
    ctx.fillStyle = `rgba(255,230,150,${beam})`;
    ctx.beginPath(); ctx.arc(p.sx, p.sy - H - 13 * u, 15 * u, 0, 7); ctx.fill();
    ctx.save(); ctx.translate(p.sx, p.sy - H - 13 * u); ctx.rotate(Math.sin(time * 0.5) * 0.5);
    ctx.fillStyle = `rgba(255,240,180,${beam * 0.35})`;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(420 * u, -46 * u); ctx.lineTo(420 * u, 46 * u); ctx.closePath(); ctx.fill();
    ctx.restore();
  } else if (kind === "windmill") {
    const H = 210 * u, W = 84 * u;
    ctx.fillStyle = "#e8dcc0";
    ctx.beginPath(); ctx.moveTo(p.sx - W / 2, p.sy); ctx.lineTo(p.sx - W * 0.3, p.sy - H);
    ctx.lineTo(p.sx + W * 0.3, p.sy - H); ctx.lineTo(p.sx + W / 2, p.sy); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#b5521f";
    ctx.beginPath(); ctx.moveTo(p.sx - W * 0.42, p.sy - H); ctx.lineTo(p.sx, p.sy - H - 52 * u);
    ctx.lineTo(p.sx + W * 0.42, p.sy - H); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.translate(p.sx, p.sy - H + 6 * u); ctx.rotate(time * 0.9);
    ctx.fillStyle = "#f7f0dd"; ctx.strokeStyle = "#8a6b45"; ctx.lineWidth = Math.max(1, 3 * u);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath(); ctx.rect(0, -11 * u, 128 * u, 22 * u); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  } else if (kind === "castle") {
    const H = 230 * u;
    ctx.fillStyle = mix("#9a93a8", "#3c3f58", dusk * 0.5);
    ctx.fillRect(p.sx - 110 * u, p.sy - H * 0.55, 220 * u, H * 0.55);
    ctx.fillRect(p.sx - 150 * u, p.sy - H, 64 * u, H);
    ctx.fillRect(p.sx + 86 * u, p.sy - H * 0.82, 58 * u, H * 0.82);
    for (let i = 0; i < 6; i++) ctx.fillRect(p.sx - 110 * u + i * 40 * u, p.sy - H * 0.62, 22 * u, H * 0.09);
    ctx.fillStyle = "#c8452c";
    ctx.beginPath(); ctx.moveTo(p.sx - 118 * u, p.sy - H);
    ctx.lineTo(p.sx - 118 * u + 56 * u * (1 + Math.sin(time * 3) * 0.12), p.sy - H + 14 * u);
    ctx.lineTo(p.sx - 118 * u, p.sy - H + 28 * u); ctx.closePath(); ctx.fill();
    ctx.fillStyle = dusk > 0.4 ? "#ffd98c" : "#2e2a3a";
    ctx.fillRect(p.sx - 128 * u, p.sy - H * 0.8, 16 * u, 30 * u);
    ctx.fillRect(p.sx - 14 * u, p.sy - H * 0.42, 28 * u, H * 0.42);
  } else if (kind === "stones") {
    ctx.fillStyle = mix("#8d8fa3", "#3c3f58", dusk * 0.5);
    for (let i = 0; i < 7; i++) {
      const off = (i - 3) * 44 * u, hh = (95 + Math.sin(i * 2.4) * 26) * u;
      ctx.save(); ctx.translate(p.sx + off, p.sy); ctx.rotate(Math.sin(i * 1.7) * 0.07);
      ctx.fillRect(-13 * u, -hh, 26 * u, hh); ctx.restore();
    }
  } else if (kind === "peak") {
    const H = 460 * u, W = 560 * u;
    ctx.fillStyle = mix("#7d8aa5", "#3c4460", dusk * 0.5);
    ctx.beginPath(); ctx.moveTo(p.sx - W / 2, p.sy); ctx.lineTo(p.sx, p.sy - H);
    ctx.lineTo(p.sx + W / 2, p.sy); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#f4f7fa";
    ctx.beginPath(); ctx.moveTo(p.sx - W * 0.14, p.sy - H * 0.72); ctx.lineTo(p.sx, p.sy - H);
    ctx.lineTo(p.sx + W * 0.14, p.sy - H * 0.72); ctx.lineTo(p.sx + W * 0.05, p.sy - H * 0.8);
    ctx.lineTo(p.sx - W * 0.04, p.sy - H * 0.78); ctx.closePath(); ctx.fill();
  } else if (kind === "harbor") {
    ctx.fillStyle = "#8a6b45"; ctx.fillRect(p.sx - 130 * u, p.sy - 10 * u, 260 * u, 12 * u);
    for (const off of [-80, 30]) {
      ctx.fillStyle = "#a83c2a";
      ctx.beginPath(); ctx.moveTo(p.sx + off * u, p.sy - 8 * u);
      ctx.lineTo(p.sx + (off + 90) * u, p.sy - 8 * u); ctx.lineTo(p.sx + (off + 70) * u, p.sy + 16 * u);
      ctx.lineTo(p.sx + (off + 18) * u, p.sy + 16 * u); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#5b4632"; ctx.lineWidth = Math.max(1, 4 * u);
      ctx.beginPath(); ctx.moveTo(p.sx + (off + 45) * u, p.sy - 8 * u);
      ctx.lineTo(p.sx + (off + 45) * u, p.sy - 105 * u); ctx.stroke();
      ctx.fillStyle = "#f7f0dd";
      ctx.beginPath(); ctx.moveTo(p.sx + (off + 48) * u, p.sy - 102 * u);
      ctx.lineTo(p.sx + (off + 48) * u, p.sy - 16 * u); ctx.lineTo(p.sx + (off + 86) * u, p.sy - 16 * u);
      ctx.closePath(); ctx.fill();
    }
  } else if (kind === "grove") {
    tree(ctx, { sx: p.sx - 60 * u, sy: p.sy, scale: u }, 2.1, 0.9, dusk);
    tree(ctx, { sx: p.sx + 55 * u, sy: p.sy, scale: u }, 1.8, 0.85, dusk);
  }
}

export function drawCharacter(ctx, p, opts) {
  const { walkPhase, moving, cloak = "#c8452c", skin = "#f0c297", jump = 0, seated = false } = opts;
  const H = 34 * p.scale, bob = moving ? Math.abs(Math.sin(walkPhase)) * H * 0.05 : 0;
  const base = p.sy - jump * p.scale - bob;
  ctx.fillStyle = "rgba(0,0,0,.28)";
  ctx.beginPath(); ctx.ellipse(p.sx, p.sy, H * 0.3, H * 0.09, 0, 0, 7); ctx.fill();
  const swing = moving ? Math.sin(walkPhase) * H * 0.22 : 0;
  ctx.strokeStyle = "#4a3626"; ctx.lineWidth = Math.max(2, H * 0.11); ctx.lineCap = "round";
  if (!seated) {
    ctx.beginPath(); ctx.moveTo(p.sx, base - H * 0.42); ctx.lineTo(p.sx + swing, base); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(p.sx, base - H * 0.42); ctx.lineTo(p.sx - swing, base); ctx.stroke();
  }
  // Cloak body, satchel, head and a festival scarf that streams as you run.
  ctx.fillStyle = cloak;
  ctx.beginPath(); ctx.moveTo(p.sx - H * 0.24, base - H * 0.36);
  ctx.quadraticCurveTo(p.sx - H * 0.3, base - H * 0.78, p.sx, base - H * 0.82);
  ctx.quadraticCurveTo(p.sx + H * 0.3, base - H * 0.78, p.sx + H * 0.24, base - H * 0.36);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = cloak; ctx.lineWidth = Math.max(2, H * 0.1);
  ctx.beginPath(); ctx.moveTo(p.sx - H * 0.18, base - H * 0.72);
  ctx.lineTo(p.sx - H * 0.3, base - H * 0.45 + swing * 0.5); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(p.sx + H * 0.18, base - H * 0.72);
  ctx.lineTo(p.sx + H * 0.3, base - H * 0.45 - swing * 0.5); ctx.stroke();
  ctx.fillStyle = "#8a6b45"; ctx.fillRect(p.sx + H * 0.1, base - H * 0.52, H * 0.2, H * 0.18);
  ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(p.sx, base - H * 0.93, H * 0.16, 0, 7); ctx.fill();
  ctx.fillStyle = "#5b3a24";
  ctx.beginPath(); ctx.arc(p.sx, base - H * 0.97, H * 0.165, Math.PI, 0); ctx.fill();
  ctx.strokeStyle = "#f2c14e"; ctx.lineWidth = Math.max(2, H * 0.08);
  ctx.beginPath(); ctx.moveTo(p.sx, base - H * 0.8);
  ctx.quadraticCurveTo(p.sx - H * 0.34, base - H * 0.72 + Math.sin(walkPhase * 0.7) * H * 0.05,
                       p.sx - H * 0.46, base - H * 0.6); ctx.stroke();
}

export function drawCart(ctx, p, yaw, camYaw, speed, time) {
  const u = p.scale, side = Math.sin(yaw - camYaw); // -1..1 how side-on the cart is
  const W = (46 + Math.abs(side) * 52) * u, H = 40 * u;
  ctx.fillStyle = "rgba(0,0,0,.3)";
  ctx.beginPath(); ctx.ellipse(p.sx, p.sy, W * 0.55, H * 0.14, 0, 0, 7); ctx.fill();
  for (const off of [-0.36, 0.36]) {
    ctx.fillStyle = "#5b4632"; ctx.beginPath();
    ctx.arc(p.sx + off * W, p.sy - H * 0.22, H * 0.24, 0, 7); ctx.fill();
    ctx.strokeStyle = "#d9b878"; ctx.lineWidth = Math.max(1, 2.5 * u);
    const a = time * speed * 0.06;
    ctx.beginPath();
    ctx.moveTo(p.sx + off * W + Math.cos(a) * H * 0.2, p.sy - H * 0.22 + Math.sin(a) * H * 0.2);
    ctx.lineTo(p.sx + off * W - Math.cos(a) * H * 0.2, p.sy - H * 0.22 - Math.sin(a) * H * 0.2);
    ctx.stroke();
  }
  ctx.fillStyle = "#a86a35"; ctx.fillRect(p.sx - W / 2, p.sy - H * 0.72, W, H * 0.42);
  ctx.fillStyle = "#c98a4b"; ctx.fillRect(p.sx - W / 2, p.sy - H * 0.72, W, H * 0.12);
  // The wind-sail that gives the cart its name, plus festival bunting.
  ctx.strokeStyle = "#5b4632"; ctx.lineWidth = Math.max(2, 3.5 * u);
  ctx.beginPath(); ctx.moveTo(p.sx, p.sy - H * 0.7); ctx.lineTo(p.sx, p.sy - H * 2.1); ctx.stroke();
  const billow = Math.sin(time * 2.2) * 8 * u;
  ctx.fillStyle = "#f7f0dd";
  ctx.beginPath(); ctx.moveTo(p.sx, p.sy - H * 2.1);
  ctx.quadraticCurveTo(p.sx + W * 0.55 + billow, p.sy - H * 1.55, p.sx + W * 0.42, p.sy - H * 0.85);
  ctx.lineTo(p.sx, p.sy - H * 0.85); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#c8452c";
  ctx.beginPath(); ctx.arc(p.sx + W * 0.2, p.sy - H * 1.45, H * 0.17, 0, 7); ctx.fill();
  const flags = ["#c8452c", "#f2c14e", "#3f6d8e", "#57a773"];
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = flags[i % 4];
    const fx = p.sx - W / 2 + (i / 6) * W;
    ctx.beginPath(); ctx.moveTo(fx, p.sy - H * 0.72); ctx.lineTo(fx + W / 6, p.sy - H * 0.72);
    ctx.lineTo(fx + W / 12, p.sy - H * 0.52); ctx.closePath(); ctx.fill();
  }
}

export function drawScene(ctx, w, h, state) {
  const { player, cart, npcs, time, dusk, objective, particles, birds } = state;
  const cam = makeCamera(player, state.camYaw);
  const project = projector(cam, w, h);
  drawSky(ctx, w, h, cam, time, dusk);
  drawGround(ctx, w, h, cam, project, dusk);

  // Golden route markers: a dotted trail from your feet toward the errand.
  if (objective) {
    const dx = objective.x - player.x, dy = objective.y - player.y;
    const dist = Math.hypot(dx, dy);
    for (let d = 70; d < Math.min(dist, 900); d += 64) {
      const p = project(player.x + (dx / dist) * d, player.y + (dy / dist) * d, 4 + Math.sin(time * 3 + d / 40) * 3);
      if (!p) continue;
      ctx.fillStyle = "rgba(255,205,80,.92)";
      ctx.beginPath(); ctx.arc(p.sx, p.sy, Math.min(8, Math.max(2, 5.5 * p.scale)), 0, 7); ctx.fill();
      ctx.strokeStyle = "rgba(146,90,10,.8)"; ctx.stroke();
    }
    const beacon = project(objective.x, objective.y);
    if (beacon && beacon.z < 2200) {
      const grad = ctx.createLinearGradient(0, beacon.sy - 340 * beacon.scale, 0, beacon.sy);
      grad.addColorStop(0, "rgba(255,215,110,0)"); grad.addColorStop(1, "rgba(255,215,110,.5)");
      ctx.fillStyle = grad;
      ctx.fillRect(beacon.sx - 13 * beacon.scale, beacon.sy - 340 * beacon.scale, 26 * beacon.scale, 340 * beacon.scale);
    }
  }

  const sprites = [];
  const add = (x, y, draw, range = 1500) => {
    const p = project(x, y);
    if (p && p.z < range && p.sx > -260 && p.sx < w + 260) sprites.push({ p, draw });
  };
  for (const t of TREES) add(t.x, t.y, (p) => tree(ctx, p, t.s, t.hue, dusk), 1250);
  for (const r of ROCKS) add(r.x, r.y, (p) => {
    ctx.fillStyle = mix("#8d8fa3", "#3c3f58", dusk * 0.4);
    ctx.beginPath(); ctx.ellipse(p.sx, p.sy - 8 * r.s * p.scale, 20 * r.s * p.scale, 13 * r.s * p.scale, 0, 0, 7); ctx.fill();
  }, 900);
  for (const f of FLOWERS) add(f.x, f.y, (p) => {
    ctx.fillStyle = ["#f2c14e", "#e87fa8", "#ffffff", "#b388e8"][Math.floor(f.hue * 4) % 4];
    ctx.beginPath(); ctx.arc(p.sx, p.sy - 5 * p.scale, Math.min(5, Math.max(1.2, 3.4 * p.scale)), 0, 7); ctx.fill();
  }, 520);
  for (const t of THORNS) add(t.x, t.y, (p) => {
    ctx.strokeStyle = "#5e2740"; ctx.lineWidth = Math.max(1, 3 * p.scale);
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(p.sx + i * 12 * p.scale, p.sy);
      ctx.quadraticCurveTo(p.sx + i * 16 * p.scale, p.sy - 26 * p.scale, p.sx + i * 8 * p.scale, p.sy - 38 * p.scale);
      ctx.stroke();
    }
    ctx.fillStyle = "#c8456b"; ctx.beginPath(); ctx.arc(p.sx, p.sy - 34 * p.scale, Math.max(1.5, 4 * p.scale), 0, 7); ctx.fill();
  }, 800);
  for (const houseDef of HOUSES) add(houseDef.x, houseDef.y, (p) => house(ctx, p, 1, houseDef.hue, dusk));
  for (const l of LANDMARKS) {
    if (l.kind === "village") continue;
    add(l.x, l.y, (p) => landmark(ctx, p, l.kind, time, dusk), 2400);
  }
  // Village market green: stalls, bunting poles and the festival beacon pyre.
  add(1300, 1980, (p) => {
    const u = p.scale;
    for (const off of [-95, 0, 95]) {
      ctx.fillStyle = "#a86a35"; ctx.fillRect(p.sx + (off - 34) * u, p.sy - 34 * u, 68 * u, 34 * u);
      ctx.fillStyle = off === 0 ? "#c8452c" : "#3f6d8e";
      ctx.beginPath(); ctx.moveTo(p.sx + (off - 42) * u, p.sy - 34 * u);
      ctx.lineTo(p.sx + off * u, p.sy - 66 * u); ctx.lineTo(p.sx + (off + 42) * u, p.sy - 34 * u);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = "#6b4a2b";
    ctx.beginPath(); ctx.moveTo(p.sx - 26 * u, p.sy + 44 * u); ctx.lineTo(p.sx, p.sy - 6 * u);
    ctx.lineTo(p.sx + 26 * u, p.sy + 44 * u); ctx.closePath(); ctx.fill();
    if (state.beaconLit) {
      const fl = 1 + Math.sin(time * 9) * 0.16;
      ctx.fillStyle = "#f28c28"; ctx.beginPath();
      ctx.ellipse(p.sx, p.sy - 26 * u, 17 * u, 34 * u * fl, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#ffd98c"; ctx.beginPath();
      ctx.ellipse(p.sx, p.sy - 18 * u, 9 * u, 20 * u * fl, 0, 0, 7); ctx.fill();
    }
  });
  for (const petal of PETALS) if (!petal.taken) add(petal.x, petal.y, (p) => {
    p = { ...p, scale: Math.min(p.scale, 1.6) };
    const bobY = Math.sin(time * 2.6 + petal.x) * 4 * p.scale;
    ctx.fillStyle = "#ffb84d";
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + time;
      ctx.beginPath(); ctx.ellipse(p.sx + Math.cos(a) * 6 * p.scale, p.sy - 14 * p.scale + bobY + Math.sin(a) * 6 * p.scale,
        5 * p.scale, 3 * p.scale, a, 0, 7); ctx.fill();
    }
    ctx.fillStyle = "#fff3c4"; ctx.beginPath(); ctx.arc(p.sx, p.sy - 14 * p.scale + bobY, 3.4 * p.scale, 0, 7); ctx.fill();
  }, 850);
  for (const coin of COINS) if (!coin.taken) add(coin.x, coin.y, (p) => {
    p = { ...p, scale: Math.min(p.scale, 1.6) };
    ctx.fillStyle = "#f2c14e"; ctx.strokeStyle = "#b8860b"; ctx.lineWidth = Math.max(1, 2 * p.scale);
    ctx.beginPath(); ctx.ellipse(p.sx, p.sy - 13 * p.scale + Math.sin(time * 3 + coin.x) * 3 * p.scale,
      Math.abs(Math.cos(time * 2.4 + coin.y)) * 8 * p.scale + 1.5, 9 * p.scale, 0, 0, 7);
    ctx.fill(); ctx.stroke();
  }, 850);
  for (const npc of npcs) add(npc.x, npc.y, (p) => drawCharacter(ctx, p,
    { walkPhase: npc.phase, moving: npc.moving, cloak: npc.cloak }), 900);
  add(cart.x, cart.y, (p) => drawCart(ctx, p, cart.yaw, state.camYaw, cart.speed, time), 1200);
  if (!state.riding) add(player.x, player.y, (p) => drawCharacter(ctx, p,
    { walkPhase: player.phase, moving: player.moving, jump: player.jumpZ }), 400);
  else add(player.x, player.y, (p) => drawCharacter(ctx, { ...p, sy: p.sy - 26 * p.scale },
    { walkPhase: 0, moving: false, seated: true }), 400);

  sprites.sort((a, b) => b.p.z - a.p.z);
  for (const s of sprites) s.draw(s.p);

  // Dust, sparkles and festival embers.
  for (const pt of particles) {
    const p = project(pt.x, pt.y, pt.h);
    if (!p) continue;
    ctx.globalAlpha = Math.max(0, pt.life);
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(p.sx, p.sy, Math.max(1, pt.size * p.scale), 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Gulls over the coast.
  ctx.strokeStyle = "rgba(40,50,70,.75)"; ctx.lineWidth = 2;
  for (const b of birds) {
    const p = project(b.x, b.y, 190 + Math.sin(time + b.seed) * 22);
    if (!p || p.z > 1600) continue;
    const flap = Math.sin(time * 7 + b.seed) * 7 * p.scale;
    ctx.beginPath();
    ctx.moveTo(p.sx - 15 * p.scale, p.sy - flap);
    ctx.quadraticCurveTo(p.sx, p.sy + 4 * p.scale, p.sx + 15 * p.scale, p.sy - flap);
    ctx.stroke();
  }
  if (dusk > 0.05) { ctx.fillStyle = `rgba(30,32,64,${dusk * 0.16})`; ctx.fillRect(0, 0, w, h); }
}
export { WORLD };
