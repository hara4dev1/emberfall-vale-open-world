// hud.js — the live DOM heads-up display and both maps (minimap + big map).
import { WORLD, LANDMARKS, ROADS, LAKE, terrainAt } from "./world.js";

const $ = (id) => document.getElementById(id);
const els = {};
for (const id of ["healthFill", "staminaFill", "healthNum", "staminaNum", "coins", "petals",
  "questTitle", "questText", "questHint", "compass", "speed", "coords", "clock", "prompt", "toast", "status"])
  els[id] = $(id);

const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
export function compassName(yaw) {
  const turns = ((yaw / (Math.PI * 2)) % 1 + 1) % 1;
  return COMPASS[Math.round(turns * 8) % 8];
}

let toastTimer = 0;
export function toast(text) {
  els.toast.textContent = text;
  els.toast.style.display = "block";
  els.status.textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { els.toast.style.display = "none"; }, 3400);
}

export function updateHud(state, quest, objectiveDist) {
  const p = state.player;
  els.healthFill.style.width = `${Math.max(0, p.health)}%`;
  els.staminaFill.style.width = `${Math.max(0, p.stamina)}%`;
  els.healthNum.textContent = Math.round(p.health);
  els.staminaNum.textContent = Math.round(p.stamina);
  els.coins.textContent = state.coins;
  els.petals.textContent = `${state.petals} / 30`;
  if (quest) {
    els.questTitle.textContent = quest.title;
    els.questText.textContent = quest.text;
    els.questHint.textContent = quest.needsPetals
      ? `${quest.hint} · ${Math.min(state.petals, quest.needsPetals)} of ${quest.needsPetals} gathered`
      : `${quest.hint} · ${Math.round(objectiveDist / 10)} m ${compassName(Math.atan2(
          quest.target().x - p.x, -(quest.target().y - p.y)))}`;
  } else {
    els.questTitle.textContent = "The festival";
    els.questText.textContent = "The beacon is lit — roam the vale freely";
    els.questHint.textContent = "Every road is yours until the stars come out";
  }
  els.compass.textContent = `Facing ${compassName(state.camYaw)}`;
  els.speed.textContent = state.riding
    ? `Wind-cart · ${Math.round(Math.abs(state.cart.speed) * 0.12)} km/h`
    : `On foot · ${Math.round(p.speed * 0.12)} km/h`;
  els.coords.textContent = `Vale ${Math.round(p.x)}, ${Math.round(p.y)}`;
  const mins = 9 * 60 + state.elapsed * 0.55;
  els.clock.textContent = `Day 1 · ${String(Math.floor(mins / 60) % 24).padStart(2, "0")}:${String(Math.floor(mins % 60)).padStart(2, "0")}`;
  const nearCart = Math.hypot(p.x - state.cart.x, p.y - state.cart.y) < 85;
  if (state.mode === "play" && (state.riding || nearCart)) {
    els.prompt.textContent = state.riding ? "E — hop off the wind-cart" : "E — ride the wind-cart";
    els.prompt.style.display = "block";
  } else els.prompt.style.display = "none";
}

// One map painter for both sizes, so the minimap always matches the big map and the world.
export function drawMap(canvas, state, objective, labelled) {
  const ctx = canvas.getContext("2d");
  const S = canvas.width, k = S / WORLD.size;
  ctx.fillStyle = "#79b45c"; ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = "#2e7fa8"; ctx.fillRect(0, 0, WORLD.shoreX * k, S); // the sea
  ctx.fillStyle = "#3d94b8";
  ctx.beginPath(); ctx.ellipse(LAKE.x * k, LAKE.y * k, LAKE.rx * k, LAKE.ry * k, 0, 0, 7); ctx.fill();
  // Forest and meadow washes sampled from the same terrain the ground uses.
  const step = labelled ? 46 : 90;
  for (let x = 0; x < WORLD.size; x += step) for (let y = 0; y < WORLD.size; y += step) {
    const t = terrainAt(x, y);
    if (t === "forest floor") { ctx.fillStyle = "rgba(46,102,52,.55)"; ctx.fillRect(x * k, y * k, step * k + 1, step * k + 1); }
    if (t === "meadow") { ctx.fillStyle = "rgba(240,200,90,.4)"; ctx.fillRect(x * k, y * k, step * k + 1, step * k + 1); }
    if (t === "highland") { ctx.fillStyle = "rgba(150,150,140,.5)"; ctx.fillRect(x * k, y * k, step * k + 1, step * k + 1); }
  }
  ctx.strokeStyle = "#e8cf96"; ctx.lineCap = "round";
  ctx.lineWidth = labelled ? 7 : 3.5;
  for (const road of ROADS) {
    ctx.beginPath();
    road.forEach(([x, y], i) => i ? ctx.lineTo(x * k, y * k) : ctx.moveTo(x * k, y * k));
    ctx.stroke();
  }
  if (objective) { // the golden route, dashed
    ctx.strokeStyle = "#ffbf2e"; ctx.lineWidth = labelled ? 4 : 2.5; ctx.setLineDash([8, 6]);
    ctx.beginPath(); ctx.moveTo(state.player.x * k, state.player.y * k);
    ctx.lineTo(objective.x * k, objective.y * k); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = "#ffbf2e"; ctx.strokeStyle = "#8a5a00"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(objective.x * k, objective.y * k, labelled ? 10 : 6, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#5e3d00"; ctx.font = `bold ${labelled ? 15 : 10}px Georgia`;
    ctx.textAlign = "center"; ctx.fillText("!", objective.x * k, objective.y * k + (labelled ? 5 : 3.5));
  }
  const icons = { village: "⌂", lighthouse: "✦", windmill: "✳", castle: "♜", stones: "♟", harbor: "⚓", peak: "▲", grove: "❀" };
  for (const l of LANDMARKS) {
    ctx.fillStyle = "#fff8e7"; ctx.strokeStyle = "#6b4a2b"; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(l.x * k, l.y * k, labelled ? 13 : 8, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#7a3b14"; ctx.font = `${labelled ? 16 : 11}px Georgia`; ctx.textAlign = "center";
    ctx.fillText(icons[l.kind] || "•", l.x * k, l.y * k + (labelled ? 6 : 4));
    if (labelled) {
      ctx.font = "bold 16px Georgia"; ctx.fillStyle = "#2e2413";
      ctx.strokeStyle = "rgba(255,248,231,.85)"; ctx.lineWidth = 3;
      ctx.strokeText(l.name, l.x * k, l.y * k - 20); ctx.fillText(l.name, l.x * k, l.y * k - 20);
    }
  }
  // The cart, then the player as a facing arrow.
  ctx.fillStyle = "#8a5a2b";
  ctx.fillRect(state.cart.x * k - 4, state.cart.y * k - 4, 8, 8);
  const px = state.player.x * k, py = state.player.y * k, a = state.camYaw;
  ctx.save(); ctx.translate(px, py); ctx.rotate(a);
  ctx.fillStyle = "#c8452c"; ctx.strokeStyle = "#fff8e7"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, labelled ? -15 : -10); ctx.lineTo(labelled ? 9 : 6, labelled ? 11 : 7);
  ctx.lineTo(0, labelled ? 5 : 3); ctx.lineTo(labelled ? -9 : -6, labelled ? 11 : 7);
  ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  ctx.fillStyle = "#2e2413"; ctx.font = `bold ${labelled ? 20 : 13}px Georgia`; ctx.textAlign = "right";
  ctx.fillText("N ↑", S - 8, labelled ? 26 : 17);
}
