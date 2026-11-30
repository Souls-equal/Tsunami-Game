import test from "node:test";
import assert from "node:assert/strict";
import { lobby } from "./map-harness.js";

test("cible verticale seule : retour historique sans fuite ; arguments erronés n'occupent aucun slot", () => {
  const h = lobby(),
    { spawnMob, spawnNPC } = h.ctx;
  assert.equal(spawnMob("p", 9, 50, -3, [9, 99, -3], 1), "Direction nulle");
  assert.equal(spawnMob("p", 9, 50, -3, [-5, NaN, 3], 1), "Position invalide");
  assert.equal(spawnMob("p", 9, 50, -3, [4, -4, -3], 3), "Type de vague invalide");
  assert.equal(spawnNPC("p", [1, 2], 1), "Position invalide");
  assert.deepEqual(h.calls, []);
  h.methods.attemptSpawnMob = () => null;
  assert.equal(spawnMob("p", 9, 50, -3, [19, -4, 3], 1), "Mob didn't spawn");
  assert.equal(spawnNPC("p", [9, 50, -3], 1), "Mob didn't spawn");
  assert.equal(h.status().timers, 0);
  assert.deepEqual(h.args("setMobAiState"), []);
});
test("quota sur une moitié : l'autre peut naître avec l'id 0 et garde sa propre route", () => {
  const h = lobby({ firstId: 0 });
  const spawn = h.methods.attemptSpawnMob;
  let n = 0;
  h.methods.attemptSpawnMob = (...args) => (n++ ? spawn(...args) : null);
  h.ctx.generateWave("p", 9, 400, -3, [19, 77, 3]);
  h.ticks(4);
  assert.equal(h.status().waveCarriers, 1);
  assert.deepEqual(h.mobs.get(0).pos, [29, -4, -3]);
  assert.deepEqual(h.args("setMobAiState"), [[0, "walkingToPosition", { pos: [39, 77, 3] }, { hold: true }]]);
  assert.equal(h.args("updateEntityNodeMeshAttachment").length, 1);
});
test("disparitions avant habillage, pendant le réancrage, et rappel moteur manquant", () => {
  const h = lobby();
  h.ctx.generateWave("p", 0, 2, 0, [0, -4, 8]);
  h.ctx.spawnNPC("p", [1, 1, 1], 1);
  h.api.despawnMob(1); // rappelle les deux événements synchrones
  h.mobs.delete(2);
  h.ctx.onEntityDeleted(2);
  assert.equal(h.status().timers, 2);
  h.ticks(2);
  assert.deepEqual(
    h.args("updateEntityNodeMeshAttachment").map((a) => a[0]),
    [3, 3],
  );
  h.mobs.delete(3);
  h.ticks(13);
  assert.deepEqual(h.status(), { waveCarriers: 0, npcs: 0, timers: 0 });
  const calls = h.calls.length;
  h.ticks(300);
  assert.equal(h.calls.length, calls);
});
test("ne conserve pas une hitbox invisible si l'IA ou l'attache est refusée", () => {
  const h = lobby();
  h.methods.setMobAiState = () => {
    throw Error("IA refusée");
  };
  assert.equal(h.ctx.spawnNPC("p", [1, 2, 3], 2), "Mob didn't spawn");
  h.methods.setMobAiState = () => {};
  h.methods.updateEntityNodeMeshAttachment = () => {
    throw Error("pas de mesh");
  };
  h.ctx.spawnMob("p", 0, -4, 0, [0, 1, 200], 0);
  h.ticks(60);
  assert.deepEqual(h.args("despawnMob"), [[1], [2]]);
  assert.equal(h.mobs.size, 0);
  assert.equal(h.status().timers, 0);
  assert.deepEqual(h.args("applyImpulse"), []);
});
test("dernier impact puis retrait au stoppingRadius réel de la cible XYZ, pas avant sur sa projection XZ", () => {
  const h = lobby();
  h.methods.getMobSetting = () => 1.5;
  h.ctx.spawnMob("p", 0, -4, 0, [0, 12, 39], 1);
  h.mobs.get(1).pos = [0, -4, 39];
  h.ticks(4);
  assert.equal(h.mobs.size, 1);
  h.mobs.get(1).pos = [0, 12, 38];
  h.add("p", [0, 15, 38]);
  h.ticks(4);
  assert.deepEqual(h.args("applyHealthChange"), [["p", -15]]);
  assert.equal(h.status().timers, 0);
  assert.deepEqual(h.args("getMobSetting"), [[1, "stoppingRadius", true]]);
  assert.deepEqual(h.args("despawnMob"), [[1]]);
});
test("seul un porteur immobile expire ; ni limite de longueur, ni durée de course imposée", () => {
  const h = lobby();
  h.ctx.generateWave("p", 0, 0, 0, [0, -4, 5000]);
  for (let i = 1; i <= 151; i++) {
    h.mobs.get(2).pos[2] = i;
    h.ticks(4);
  }
  assert.equal(h.mobs.has(1), false);
  assert.equal(h.mobs.has(2), true);
  assert.equal(h.status().timers, 1);
});
test("reset des vagues / fermeture : jamais de PNJ étranger retiré, ni de minuterie de bloc annulée par clearWaves", () => {
  const h = lobby();
  h.mobs.set(200, { pos: [1, -4, 20] });
  h.add("p");
  h.ctx.showPoint("p");
  h.ctx.spawnNPC("p", [1, 6, 7], 2);
  h.ctx.generateWave("p", 1, 6, 7, [20, 6, 7]);
  h.block("n=0; setTickInterval(()=>n++,3)");
  assert.equal(h.ctx.Tsunami.clearWaves(), 2);
  h.ticks(15);
  assert.deepEqual([...h.mobs.keys()], [200, 1]);
  assert.equal(h.ctx.n, 5);
  assert.equal(h.status().timers, 2);
  h.ctx.onMobDespawned(999);
  h.ctx.onClose();
  h.ctx.onClose();
  h.ticks(30);
  assert.deepEqual(h.args("despawnMob"), [[2], [3], [1]]);
  assert.deepEqual(h.args("clearDirectionArrow"), [["p", "end"]]);
  assert.equal(h.ctx.n, 5);
  assert.deepEqual([...h.mobs.keys()], [200]);
  assert.equal(h.status().timers, 0);
});
test("PNJ interactif sur demande : ciblage réel, proximité, anti-maintien et nettoyage joueur", () => {
  const h = lobby();
  h.add("p", [10, 10, 10]);
  h.add("b", [50, 10, 10]);
  h.block(
    'visites=[];spawnNPC("p",[11,10,10],2,(joueur,pnj)=>visites.push([joueur,pnj]));spawnNPC("p",[11,10,10],2)',
  );
  const alt = (p, id) => h.ctx.onPlayerAltAction(p, 500, 0, 9, "Stone", id);
  alt("p", 2);
  alt("p", 43);
  alt("b", 1);
  assert.equal(h.ctx.visites.length, 0);
  alt("p", 1);
  for (let i = 0; i < 10; i++) {
    h.ticks(3);
    alt("p", 1);
  }
  assert.equal(h.ctx.visites.length, 1);
  h.ticks(5);
  alt("p", 1);
  assert.deepEqual(structuredClone(h.ctx.visites), [
    ["p", 1],
    ["p", 1],
  ]);
  h.ctx.onPlayerLeave("p");
  alt("p", 1);
  assert.equal(h.ctx.visites.length, 3);
  h.api.despawnMob(1);
  alt("p", 1);
  assert.equal(h.ctx.visites.length, 3);
  assert.deepEqual(h.args("setTargetedPlayerSettingForEveryone"), [[1, "interactable", true, true]]);
});
