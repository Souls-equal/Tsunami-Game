/* Point d’entrée Bloxd. Le moteur lit ces affectations globales dans F8.
 * Pas de promesses, de timers natifs ni de dépendance au navigateur. */
import { createWorld } from "./game/world.js";
const world = createWorld(api);
const hook =
  (label, fn) =>
  (...args) =>
    world.guard.safe(label, () => fn(...args));

tick = hook("tick", world.tick);
onPlayerJoin = hook("arrivée", (id) => {
  world.join(id);
});
onPlayerLeave = hook("départ", world.leave);
playerCommand = hook("commande", world.command);
onPlayerChat = hook("chat", world.chat);
onPlayerToggledShopMenu = hook("ouverture de l’échoppe", world.shopOpen);
onEntityDeleted = hook("disparition d’un mesh", world.deleted);
onPlayerBoughtShopItem = hook("capitainerie", world.shop);
onBlockStandStart = hook("plaque d’embarquement", world.stand);
onPlayerAltAction = hook("interaction", (id, x, y, z, block, target) => world.interact(id, target));
onAttemptKillPlayer = hook("naufrage", world.death);
onRespawnRequest = hook("réapparition", world.respawn);
onPlayerDamagingOtherPlayer = hook("PvP", world.pvp);
onPlayerDamagingMob = hook("protection du PNJ", (id, mob) => world.protectMob(mob));
onMobDespawned = hook("disparition du PNJ", (id) => world.actors.forget(id));
onPlayerAttemptChangeBlock = hook("protection du quai", (id, x, y, z) => world.protectBlock(x, y, z));
doPeriodicSave = hook("carnets", world.save);
onClose = hook("fermeture", world.close);
