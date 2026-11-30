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
export function mapActors(api, guard, clock, players, protectedByGear, random, chunks) {
  const owned = new Map(),
    presses = new Map(),
    pairForTarget = new Map();
  let waveEpoch = 0,
    closed = false;
  function stopTimers(actor) {
    clock.cancel(actor.init);
    clock.cancel(actor.dress);
    clock.cancel(actor.check);
    clock.cancel(actor.cleanup);
  }
  function forget(id) {
    const actor = owned.get(id);
    if (!actor) return;
    owned.delete(id);
    stopTimers(actor);
  }
  function remove(id, actor = owned.get(id)) {
    if (!actor || owned.get(id) !== actor || actor.removingNow) return;
    actor.removingNow = true;
    actor.retiring = true;
    stopTimers(actor); // plus de choc, même si despawnMob lève
    try {
      api.despawnMob(id); // peut rappeler onMobDespawned/onEntityDeleted sur cette pile
    } catch (err) {
      actor.removingNow = false;
      guard.report("retrait du mob", err);
      if (!closed && owned.get(id) === actor && (actor.retries ?? 0) < 3) {
        actor.retries = (actor.retries ?? 0) + 1;
        actor.cleanup = clock.after(() => remove(id, actor), 4);
        return;
      }
    }
    if (owned.get(id) === actor) forget(id);
  }
  function whileValid(id, actor, fn) {
    if (owned.get(id) !== actor || actor.retiring) return;
    try {
      const valid = api.checkValid(id);
      if (owned.get(id) !== actor || actor.retiring) return;
      if (!valid) forget(id);
      else fn();
    } catch (err) {
      guard.report("entretien du mob", err);
      remove(id, actor);
    }
  }
  function dress(id, actor) {
    for (const [node, blockName, size, offset, yaw] of actor.parts) {
      if (owned.get(id) !== actor || actor.retiring) return;
      api.updateEntityNodeMeshAttachment(
        id,
        node,
        "BloxdBlock",
        { blockName, size, meshOffset: [0, 0, 0] },
        [...offset],
        [0, yaw, 0],
      );
    }
  }
  function sampleWave(id, actor) {
    const pos = guard.safe("position du porteur", () => api.getPosition(id));
    if (!isPos(pos)) {
      // Une lecture manquante pendant le streaming n'est ni une position sûre
      // pour frapper ni la preuve de la disparition d'une entité encore valide.
      if (++actor.misses >= 3) remove(id, actor);
      return;
    }
    actor.misses = 0;
    chunks.pin(pos); // inclut les détours réellement empruntés par l’IA
    if (distance2(pos, actor.last) >= 0.01) {
      actor.last = [...pos];
      actor.movedAt = clock.now;
    } else if (clock.now - actor.movedAt >= STALLED_TICKS) {
      remove(id, actor);
      return;
    }
    for (const [p, ppos] of players()) {
      if (owned.get(id) !== actor || actor.retiring) return; // un callback moteur peut avoir retiré ce porteur
      if (!inWave(ppos, pos, actor.dir, actor.wave) || protectedByGear(p, actor.front, clock.now)) continue;
      guard.safe("impulsion", () => api.applyImpulse(p, ...actor.impulse));
      if (owned.get(id) !== actor || actor.retiring) return;
      guard.safe("dégâts", () => {
        if (api.getHealth(p) !== null) api.applyHealthChange(p, -actor.damage);
      });
    }
    // Un dernier sondage à l'arrivée, en XYZ (un porteur peut encore monter).
    if (distance2(pos, actor.target) <= actor.radius2) remove(id, actor);
  }
  function spawn(pos, actor) {
    const epoch = waveEpoch;
    const opts = { playSoundOnSpawn: false, physicsOpts: { width: 1, height: 1, collidesEntities: false } };
    if (!actor.wave) opts.variation = "default";
    const id = guard.safe("création du mob", () => api.attemptSpawnMob("NPC", ...pos, opts), null);
    if (id == null) {
      guard.report("création du mob", "apparition refusée par le moteur");
      return "Mob didn't spawn";
    }
    // Événement de suppression manqué : un ID recyclé ne doit pas hériter des
    // timers (notamment d'un retry de despawn) de son ancien propriétaire.
    forget(id);
    owned.set(id, actor);
    // attemptSpawnMob déclenche des callbacks qui peuvent eux-mêmes fermer/réinitialiser le jeu.
    if (closed || (actor.wave && epoch !== waveEpoch)) {
      remove(id, actor);
      return "Mob didn't spawn";
    }
    const born = clock.now;
    function arm() {
      if (owned.get(id) !== actor || actor.retiring) return;
      try {
        // Un ID rendu n'est pas toujours manipulable le même tick. Réutiliser
        // CE mob, jamais créer une deuxième entité pour rejouer l'initialisation.
        if (!api.checkValid(id)) {
          if (clock.now - born < 20) actor.init = clock.after(arm, 1);
          else {
            guard.report("initialisation du mob", "ID non disponible");
            remove(id, actor);
          }
          return;
        }
        if (actor.wave) {
          actor.movedAt = clock.now;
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
        if (owned.get(id) !== actor || actor.retiring) return "Mob didn't spawn";
        actor.dress = clock.after(() => whileValid(id, actor, () => dress(id, actor)), 2);
        actor.check = clock.every(
          () =>
            whileValid(id, actor, () => {
              if (actor.wave) sampleWave(id, actor);
              else api.setPosition(id, ...actor.pos);
            }),
          actor.wave ? 4 : 15,
        );
      } catch (err) {
        guard.report("activation du mob", err);
        remove(id, actor);
        return "Mob didn't spawn";
      }
    }
    return arm();
  }
  function spawnMob(playerId = api.getPlayerIds()[0], x, y, z, targetPos, waveTypeIndex) {
    if (!Number.isFinite(x) || !Number.isFinite(z) || !isPos(targetPos)) return "Position invalide";
    if (!Number.isInteger(waveTypeIndex) || !WAVE_TYPES[waveTypeIndex]) return "Type de vague invalide";
    const dir = direction(x, z, targetPos);
    if (!dir) return "Direction nulle"; // avant de réserver un slot NPC
    const wave = WAVE_TYPES[waveTypeIndex],
      pos = [x, GROUND_LAYER, z];
    const actor = {
      wave,
      front: pairForTarget.get(targetPos) ?? {},
      dir,
      target: [...targetPos],
      last: pos,
      misses: 0,
      damage: Math.round(BASE_DAMAGE * wave.damageCoef),
      impulse: [dir[0] * PUSH_POWER, PUSH_HEIGHT, dir[1] * PUSH_POWER],
      parts: [["HeadMesh", "Light Blue Wave", wave.size, [0, HEIGHT_OFFSET + wave.meshOffsetY, 0], Math.PI]],
    };
    chunks.keepRoute(pos, actor.target);
    return chunks.withLoaded("wave", [pos, actor.target], () => spawn(pos, actor));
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
    if (!direction(x, z, left)) return;
    const origins = [
      [x, GROUND_LAYER, z],
      [x + 20, GROUND_LAYER, z],
    ];
    chunks.keepRoute(origins[0], left);
    chunks.keepRoute(origins[1], right);
    // Même si une seule voie est froide, émettre les deux moitiés au même tick.
    return chunks.withLoaded("wave", [origins[0], left, origins[1], right], () => {
      const epoch = waveEpoch;
      pairForTarget.set(left, front);
      pairForTarget.set(right, front);
      try {
        guard.safe("premier porteur", () => emit(playerId, x, y, z, left, index));
        if (epoch === waveEpoch && !closed)
          guard.safe("second porteur", () => emit(playerId, x + 20, y, z, right, index));
      } finally {
        pairForTarget.delete(left);
        pairForTarget.delete(right);
      }
    });
  }
  function spawnNPC(playerId = api.getPlayerIds()[0], pos, type, onInteract) {
    if (!isPos(pos)) return "Position invalide";
    const actor = {
      pos: [...pos],
      action: typeof onInteract === "function" ? onInteract : null,
      parts: type === 1 || type === 2 ? FIGURES[type] : [],
    };
    chunks.pin(actor.pos);
    return chunks.withLoaded("npc", [actor.pos], () => spawn(actor.pos, actor));
  }
  function interact(playerId, targetId) {
    const actor = owned.get(targetId);
    if (!actor?.action || actor.retiring || !api.checkValid(targetId)) return;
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
    waveEpoch++;
    chunks.cancel(wavesOnly);
    if (!wavesOnly) {
      closed = true;
      presses.clear();
    }
    let count = 0;
    // Un callback de disparition peut modifier le registre ou réutiliser un ID.
    for (const [id, actor] of [...owned])
      if (owned.get(id) === actor && (!wavesOnly || actor.wave)) {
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
    protect: (id) => {
      const actor = owned.get(id);
      if (actor && !actor.retiring) return "preventDespawn";
    },
    clear,
    status,
  };
}
