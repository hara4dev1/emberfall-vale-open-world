// quests.js — the six festival errands that pull you across the whole vale.
import { place } from "./world.js";

export const QUESTS = [
  { title: "Festival errand 1 of 6", text: "Speak with Elder Maren in Bramblewick",
    hint: "Follow the golden route markers into the village", target: () => place("village"),
    radius: 95, reward: 5, done: "Elder Maren presses a parcel and a purse into your hands." },
  { title: "Festival errand 2 of 6", text: "Gather 5 sunpetals for the festival garlands",
    hint: "Sunpetals glow beside the roads and in Sunpetal Grove", target: () => place("grove"),
    radius: 1e9, needsPetals: 5, reward: 8, done: "Five sunpetals, bright as bottled morning." },
  { title: "Festival errand 3 of 6", text: "Deliver the parcel to Gullspire Light",
    hint: "Take the coast road west — or cut through the pines", target: () => place("lighthouse"),
    radius: 110, reward: 12, done: "The keeper trades your parcel for lamp oil and thanks." },
  { title: "Festival errand 4 of 6", text: "Ride the wind-cart to Ternwind Mill",
    hint: "Press E beside the cart; roads are fastest, fields are rough", target: () => place("windmill"),
    radius: 120, mustRide: true, reward: 12, done: "The miller fills your satchel with festival flour." },
  { title: "Festival errand 5 of 6", text: "Fetch an ember shard from Emberkeep Ruin",
    hint: "East past the Nine Sisters — mind the ember-thorns", target: () => place("castle"),
    radius: 140, reward: 16, done: "The shard hums warmly in your palm." },
  { title: "Festival errand 6 of 6", text: "Bring the shard home and light the beacon",
    hint: "Return to Bramblewick before full dark", target: () => place("village"),
    radius: 100, reward: 20, done: "The beacon catches — Emberfall Vale glows!" },
];

export function questComplete(quest, state) {
  const t = quest.target();
  if (quest.needsPetals) return state.petals >= quest.needsPetals;
  if (Math.hypot(state.player.x - t.x, state.player.y - t.y) > quest.radius) return false;
  if (quest.mustRide && !state.riding) return false;
  return true;
}
