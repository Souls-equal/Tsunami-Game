/* ABI F8 : noms globaux (non minifiés) partagés avec les Code Blocks existants.
 * Aucune map de démo, inscription, téléportation ou génération au chargement. */
import * as config from "./config.js";
import { mapWorld } from "./game/map-world.js";
const world = mapWorld(api);
const hook =
  (label, fn) =>
  (...args) =>
    world.guard.safe(label, () => fn(...args));

GROUND_LAYER = config.GROUND_LAYER;
WAVE_WIDTH = config.WAVE_WIDTH;
WAVE_TYPES = config.WAVE_TYPES;
PUSH_POWER = config.PUSH_POWER;
PUSH_HEIGHT = config.PUSH_HEIGHT;
BASE_DAMAGE = config.BASE_DAMAGE;
HEIGHT_OFFSET = config.HEIGHT_OFFSET;
arrows = config.arrows;
userTags = config.userTags;
TTimers = world.clock.timers;
setTickTimeout = world.clock.after;
setTickInterval = world.clock.every;
clearTickTimeout = clearTickInterval = world.clock.cancel;
spawnMob = world.actors.spawnMob;
generateWave = (playerId, x, y, z, targetPos) =>
  world.actors.generateWave(playerId, x, y, z, targetPos, spawnMob);
spawnNPC = world.actors.spawnNPC;
showPoint = world.showPoint;
Tsunami = {
  ...world.gear.blocks,
  keepArea: world.chunks.keepArea,
  chunkStatus: world.chunks.status,
  status: world.actors.status,
  clearWaves: () => world.actors.clear(true),
};

tick = hook("tick", world.tick);
onPlayerChat = hook("chat", world.chat);
onWorldAttemptDespawnMob = hook("despawn naturel", world.actors.protect);
onMobDespawned = hook("disparition du mob", world.actors.forget);
onEntityDeleted = hook("disparition de l’entité", world.deleted);
onPlayerLeave = hook("départ", world.leave);
onPlayerAltAction = hook("interaction", (id, x, y, z, block, targetId) => {
  if (targetId == null) world.gear.anchor(id);
  else world.actors.interact(id, targetId);
});
onRespawnRequest = hook("fin équipement", (id) => {
  world.gear.blocks.end(id);
}); // aucun override de spawn
playerCommand = hook("commande équipement", world.gear.command);
onPlayerBoughtShopItem = hook("achat", world.gear.bought);
onPlayerToggledShopMenu = hook("étal personnel", world.gear.toggleShop);
doPeriodicSave = hook("sauvegarde", world.gear.save);
onClose = hook("fermeture", world.close);
