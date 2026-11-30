import { GROUND_LAYER, WAVE_TYPES, BASE_DAMAGE, HEIGHT_OFFSET, PUSH_POWER, PUSH_HEIGHT } from "../config.js";
import { isPos, direction, inWave, distance2 } from "../core/wave.js";

const FIGURES = [
  [],
  [
    ["LegLeftMesh", "Grass Slab", 0.92, [-0.125, 1.3, 0], 0],
    ["TorsoNode", "Dirt", 0.85, [0, 1, 0], 0],
  ],
  [["TorsoNode", "Jack o'Lantern", 0.85, [0, 1, 0], Math.PI]],
];
const STALLED_TICKS = 600;

// Pas de balayage global des mobs, ni de génération au tick. Les handles de
// chaque acteur vivent aussi dans le TTimers public, comme dans les blocs d'origine.
export function mapActors(api, guard, clock, players, protectedByGear, random) {
  const owned = new Map(),
    presses = new Map(),
    pairForTarget = new Map();
  function forget(id) {
    const actor = owned.get(id);
    if (!actor) return;
    owned.delete(id);
    clock.cancel(actor.dress);
    clock.cancel(actor.check);
  }
  function remove(id) {
    if (!owned.has(id)) return;
    forget(id); // despawnMob peut rappeler onMobDespawned immédiatement
    guard.safe("retrait du mob", () => api.despawnMob(id));
  }
  function whileValid(id, fn) {
    try {
      if (!api.checkValid(id)) forget(id);
      else fn();
    } catch (err) {
      guard.report("entretien du mob", err);
      remove(id); // pas de hitbox orpheline si le mesh échoue
    }
  }
  function dress(id, parts) {
    for (const [node, blockName, size, offset, yaw] of parts)
      api.updateEntityNodeMeshAttachment(
        id,
        node,
        "BloxdBlock",
        { blockName, size, meshOffset: [0, 0, 0] },
        [...offset],
        [0, yaw, 0],
      );
  }
  function sampleWave(id, actor) {
    const pos = api.getPosition(id);
    if (!isPos(pos)) {
      remove(id);
      return;
    }
    if (distance2(pos, actor.last) >= 0.01) {
      actor.last = [...pos];
      actor.movedAt = clock.now;
    } else if (clock.now - actor.movedAt >= STALLED_TICKS) {
      remove(id);
      return;
    }
    for (const [p, ppos] of players()) {
      if (!inWave(ppos, pos, actor.dir, actor.wave) || protectedByGear(p, actor.front, clock.now)) continue;
      guard.safe("impulsion", () => api.applyImpulse(p, ...actor.impulse));
      guard.safe("dégâts", () => {
        if (api.getHealth(p) !== null) api.applyHealthChange(p, -actor.damage);
      });
    }
    // Un dernier sondage à l'arrivée, en XYZ (un porteur peut encore monter).
    if (distance2(pos, actor.target) <= actor.radius2) remove(id);
  }
  function spawn(pos, actor) {
    const opts = { playSoundOnSpawn: false, physicsOpts: { width: 1, height: 1, collidesEntities: false } };
    if (!actor.wave) opts.variation = "default";
    const id = guard.safe("création du mob", () => api.attemptSpawnMob("NPC", ...pos, opts), null);
    if (id == null) {
      guard.report("création du mob", "apparition refusée par le moteur");
      return "Mob didn't spawn";
    }
    owned.set(id, actor);
    try {
      if (actor.wave) {
        api.setMobAiState(id, "walkingToPosition", { pos: [...actor.target] }, { hold: true });
        const r = guard.safe("rayon d’arrivée du mob", () => api.getMobSetting(id, "stoppingRadius", true));
        actor.radius2 = (Number.isFinite(r) && r >= 0 ? r : 0.5) ** 2;
      } else {
        api.setMobAiState(id, "disabled", null, { hold: true });
        if (actor.action)
          guard.safe("PNJ interactif", () =>
            api.setTargetedPlayerSettingForEveryone(id, "interactable", true, true),
          );
      }
      if (!owned.has(id)) return "Mob didn't spawn";
      actor.dress = clock.after(() => whileValid(id, () => dress(id, actor.parts)), 2);
      actor.check = clock.every(
        () =>
          whileValid(id, () => {
            if (actor.wave) sampleWave(id, actor);
            else api.setPosition(id, ...actor.pos);
          }),
        actor.wave ? 4 : 15,
      );
    } catch (err) {
      guard.report("activation du mob", err);
      remove(id);
      return "Mob didn't spawn";
    }
    // Succès : undefined comme dans les Code Blocks d'origine.
  }
  function spawnMob(playerId = api.getPlayerIds()[0], x, y, z, targetPos, waveTypeIndex) {
    if (!Number.isFinite(x) || !Number.isFinite(z) || !isPos(targetPos)) return "Position invalide";
    if (!Number.isInteger(waveTypeIndex) || !WAVE_TYPES[waveTypeIndex]) return "Type de vague invalide";
    const dir = direction(x, z, targetPos);
    if (!dir) return "Direction nulle"; // avant de réserver un slot NPC
    const wave = WAVE_TYPES[waveTypeIndex],
      pos = [x, GROUND_LAYER, z];
    return spawn(pos, {
      wave,
      front: pairForTarget.get(targetPos) ?? {},
      dir,
      target: [...targetPos],
      last: pos,
      movedAt: clock.now,
      damage: Math.round(BASE_DAMAGE * wave.damageCoef),
      impulse: [dir[0] * PUSH_POWER, PUSH_HEIGHT, dir[1] * PUSH_POWER],
      parts: [["HeadMesh", "Light Blue Wave", wave.size, [0, HEIGHT_OFFSET + wave.meshOffsetY, 0], Math.PI]],
    });
  }
  function generateWave(playerId, x, y, z, targetPos, emit = spawnMob) {
    if (!isPos(targetPos) || !Number.isFinite(x) || !Number.isFinite(z)) return "Position invalide";
    const index = Math.floor(random() * WAVE_TYPES.length),
      front = {};
    const [tx, ty, tz] = targetPos;
    // La liaison des moitiés (bouée facultative) reste privée : les blocs qui
    // enveloppent spawnMob reçoivent exactement les six arguments historiques.
    const left = [tx, ty, tz],
      right = [tx + 20, ty, tz];
    pairForTarget.set(left, front);
    pairForTarget.set(right, front);
    try {
      emit(playerId, x, y, z, left, index);
      emit(playerId, x + 20, y, z, right, index); // translation WORLD X, même en diagonale
    } finally {
      pairForTarget.delete(left);
      pairForTarget.delete(right);
    }
  }
  function spawnNPC(playerId = api.getPlayerIds()[0], pos, type, onInteract) {
    if (!isPos(pos)) return "Position invalide";
    return spawn(pos, {
      pos: [...pos],
      action: typeof onInteract === "function" ? onInteract : null,
      parts: type === 1 || type === 2 ? FIGURES[type] : [],
    });
  }
  function interact(playerId, targetId) {
    const actor = owned.get(targetId);
    if (!actor?.action || !api.checkValid(targetId)) return;
    const pos = api.getPosition(playerId),
      npc = api.getPosition(targetId);
    if (!isPos(pos) || !isPos(npc) || distance2(pos, npc) > 5 ** 2) return;
    const prior = presses.get(playerId);
    presses.set(playerId, { id: targetId, at: clock.now });
    // Bloxd répète l'alt-action tant que la touche est tenue. Attendre un silence
    // de cinq ticks, même si la pression dure longtemps, avant un second achat/dialogue.
    if (prior?.id === targetId && clock.now - prior.at < 5) return;
    actor.action(playerId, targetId);
  }
  function clear(wavesOnly = false) {
    if (!wavesOnly) presses.clear();
    let count = 0;
    for (const [id, actor] of owned)
      if (!wavesOnly || actor.wave) {
        remove(id);
        count++;
      }
    return count;
  }
  function status() {
    let waves = 0;
    for (const actor of owned.values()) if (actor.wave) waves++;
    return { waveCarriers: waves, npcs: owned.size - waves, timers: Object.keys(clock.timers).length };
  }
  return {
    spawnMob,
    generateWave,
    spawnNPC,
    interact,
    leave: (id) => presses.delete(id),
    forget,
    clear,
    status,
  };
}
