import { arrows, userTags, KEEP_LOADED_AREAS } from "../config.js";
import { isPos } from "../core/wave.js";
import { tickClock } from "../core/tick-clock.js";
import { makeGuard } from "../bloxd/guard.js";
import { mapChunks } from "../bloxd/map-chunks.js";
import { mapActors } from "../bloxd/map-actors.js";
import { equipment } from "./equipment.js";

export function mapWorld(api, random = () => Math.random()) {
  const guard = makeGuard(api),
    clock = tickClock(guard.report),
    chunks = mapChunks(api, guard, clock),
    gear = equipment(api, guard, clock, chunks);
  for (const a of arrows) chunks.pin(a.pos);
  for (const area of KEEP_LOADED_AREAS) {
    if (!chunks.keepArea(area?.[0], area?.[1]))
      guard.report("zone de chunks", "zone de démarrage invalide ou trop grande");
  }
  let closed = false;
  // Tous les porteurs dus au même tick partagent les lectures moteur. Pas de lecture
  // des joueurs aux ticks d'habillage, d'ancrage ou sur une carte au repos.
  let snapshot;
  function players() {
    if (snapshot) return snapshot;
    snapshot = [];
    for (const id of guard.safe("liste des joueurs", () => api.getPlayerIds(), [])) {
      const pos = guard.safe("position du joueur", () => api.getPosition(id));
      if (isPos(pos)) snapshot.push([id, pos]);
    }
    return snapshot;
  }
  const actors = mapActors(api, guard, clock, players, gear.shield, random, chunks),
    marked = new Map();
  function showPoint(id) {
    for (const a of arrows)
      guard.safe("flèche", () => {
        api.setDirectionArrow(id, a.id, [...a.pos], a.label, true, { color: a.color });
        if (!marked.has(id)) marked.set(id, new Set());
        marked.get(id).add(a.id);
      });
  }
  function clearPoint(id) {
    for (const key of marked.get(id) || [])
      guard.safe("retrait de flèche", () => api.clearDirectionArrow(id, key));
    marked.delete(id);
  }
  // Chat public de la map. Aucun alias ne détourne ses commandes « ! ».
  function chat(id, msg) {
    if (msg.trim().startsWith("!")) return;
    const name = api.getEntityName(id);
    const badge = Object.prototype.hasOwnProperty.call(userTags, name)
      ? userTags[name]
      : { tag: "Player", color: "Blue" };
    api.broadcastMessage([
      { str: `[${badge.tag}] `, style: { color: badge.color } },
      { str: name, style: { color: "#dff8ff" } },
      { str: `: ${msg}`, style: { color: "#dff8ff" } },
    ]);
    return false;
  }
  function tick() {
    if (closed) return;
    snapshot = undefined;
    clock.step();
    chunks.step();
    gear.step(clock.now, players);
  }
  return {
    guard,
    clock,
    actors,
    chunks,
    gear,
    showPoint,
    chat,
    tick,
    leave(id) {
      clearPoint(id);
      actors.leave(id);
      gear.leave(id);
    },
    deleted(id) {
      actors.forget(id);
      gear.deleted(id);
    },
    close() {
      if (closed) return;
      closed = true;
      chunks.close();
      actors.clear();
      clock.clear();
      gear.close();
      for (const id of marked.keys()) clearPoint(id);
      snapshot = undefined;
    },
  };
}
