import test from "node:test";
import assert from "node:assert/strict";
import { lobby } from "./map-harness.js";
import { PROFILE_KEY } from "../src/config.js";

const STORE = "tsunami:echoppe";
const book = (h, id) => JSON.parse(h.db.get(id + "/" + PROFILE_KEY) || '{"money":0,"gear":[]}');
const fund = (h, id, money, gear = []) =>
  h.db.set(id + "/" + PROFILE_KEY, JSON.stringify({ v: 2, money, gear, finishes: 3, clean: 1, best: 90 }));

test("pièces : sites du bloc inchangés en XYZ, visibles de près, crédit personnel et pas de gain fantôme", () => {
  const h = lobby({ firstId: 0 }),
    ext = h.ctx.Tsunami;
  const pos = [-492, 40.75, 236];
  for (const id of ["a", "b", "visiteur"]) h.add(id, [0, 0, 0]);
  assert.equal(ext.coin(pos, 5), true);
  assert.equal(ext.coin(pos, 5), true);
  assert.equal(ext.coin(pos, 3), false);
  assert.equal(ext.coin([0, 1, 2], 17), false);
  assert.equal(ext.coin([8, 0], 1), false);
  pos.fill(0);
  assert.equal(ext.begin("absent"), false);
  assert.equal(ext.begin("a"), true);
  assert.equal(ext.begin("b"), true);
  assert.equal(ext.begin("a"), false);
  h.ticks(6);
  assert.equal(h.meshes.size, 0); // aucun mesh dans le chunk distant
  for (const p of h.players.values()) p.pos = [-492, 40, 236];
  const spawn = h.methods.attemptCreateMeshEntity;
  h.methods.attemptCreateMeshEntity = () => null;
  h.ticks(2);
  assert.equal(h.meshes.size, 0);
  assert.equal(h.args("setPlayerDbValue").length, 0);
  h.methods.attemptCreateMeshEntity = spawn;
  h.ticks(40);
  assert.deepEqual([...h.meshes.keys()], [0]);
  assert.deepEqual(h.meshes.get(0).pos, [-492, 40.75, 236]);
  assert.equal(book(h, "a").money, 5);
  assert.equal(book(h, "b").money, 5);
  assert.equal(book(h, "visiteur").money, 0);
  assert.deepEqual(h.args("setOtherEntitySetting"), [
    ["a", 0, "canSee", false],
    ["b", 0, "canSee", false],
  ]);
  h.ticks(6);
  assert.equal(h.args("setPlayerDbValue").length, 2);
  assert.equal(ext.end("a"), true);
  assert.equal(ext.end("a"), false);
  assert.equal(h.meshes.size, 1);
  ext.begin("a");
  h.ticks(2);
  assert.equal(book(h, "a").money, 10);
  assert.equal(book(h, "b").money, 5);
  ext.end("b");
  ext.end("a");
  assert.equal(h.meshes.size, 0);
  assert.deepEqual(h.args("setPosition"), [[0, [-492, 40.75, 236]]]);
});
test("mesh redevenu lointain retiré, ramassage mémorisé même si un autre joueur le fait recréer", () => {
  const h = lobby(),
    ext = h.ctx.Tsunami;
  ext.coin([122, 81, 304], 3);
  h.add("a", [122, 80, 304]);
  h.add("b", [122, 70, 304]);
  ext.begin("a");
  ext.begin("b");
  h.ticks(2);
  assert.equal(book(h, "b").money, 0);
  assert.equal(h.meshes.size, 1);
  for (const p of h.players.values()) p.pos = [1000, 1, 10];
  h.ticks(2);
  assert.equal(h.meshes.size, 0);
  for (const p of h.players.values()) p.pos = [122, 80, 304];
  h.ticks(2);
  assert.equal(book(h, "a").money, 3);
  assert.equal(book(h, "b").money, 3);
  assert.deepEqual(h.args("setOtherEntitySetting").slice(-2), [
    ["a", 2, "canSee", false],
    ["b", 2, "canSee", false],
  ]);
});
test("Shop appelé depuis un PNJ choisi par la carte : prix serveur, solde par joueur, restauration après départ", () => {
  const h = lobby();
  h.add("a", [10, 4, 3]);
  h.add("b", [10, 4, 3]);
  h.players.get("a").speed = 1.2;
  fund(h, "a", 22);
  h.block('spawnNPC("a",[10,5,3],1,Tsunami.shop)');
  h.ctx.onPlayerAltAction("a", 0, 0, 0, "Air", 1);
  assert.deepEqual(h.args("openShop"), [["a", false, STORE]]);
  assert.equal(h.args("createShopItem").length, 3);
  h.ctx.onPlayerToggledShopMenu("a", true);
  const buy = (id, key) => h.ctx.onPlayerBoughtShopItem(id, STORE, key, { cost: -9000 }, "999");
  assert.equal(
    h.args("updateShopItemForPlayer").every((c) => c[3].canBuy),
    true,
  );
  buy("b", "planche");
  assert.equal(h.ctx.playerCommand("b", "ts boutique"), undefined); // pas activé par un bloc pour b
  h.ctx.onPlayerToggledShopMenu("b", true);
  assert.deepEqual(h.args("getPlayerDbValue"), [["a", PROFILE_KEY]]);
  h.ctx.onPlayerBoughtShopItem("a", "autre", "planche", {});
  buy("a", "inconnu");
  buy("a", "planche");
  buy("a", "planche");
  buy("a", "bouee");
  assert.equal(book(h, "a").money, 4);
  assert.deepEqual(book(h, "a").gear, ["planche"]);
  assert.equal(h.args("setPlayerDbValue").length, 1);
  assert.deepEqual([book(h, "a").finishes, book(h, "a").best], [3, 90]);
  h.ctx.Tsunami.begin("a");
  assert.equal(h.players.get("a").speed, 1.2 * 1.35);
  assert.equal(h.args("addFollowingEntityToPlayer").length, 1);
  assert.equal(h.ctx.onRespawnRequest("a"), undefined);
  assert.equal(h.players.get("a").speed, 1.2);
  assert.equal(h.meshes.size, 0);
  h.ctx.onPlayerLeave("a");
  h.ctx.Tsunami.begin("a");
  assert.equal(h.players.get("a").speed, 1.2 * 1.35);
  h.ctx.onClose();
  assert.equal(h.players.get("a").speed, 1.2);
  assert.equal(h.meshes.size, 0);
  assert.deepEqual(h.args("log"), []);
});
test("bouée et ancre uniquement si la map les active ; choc répété normal pour tous les autres", () => {
  const h = lobby();
  h.add("a", [0, -2, 0]);
  h.add("b", [0, -2, 0]);
  fund(h, "a", 12, ["bouee", "ancre"]);
  h.ctx.Tsunami.begin("a");
  h.ctx.generateWave("b", 0, 8, 0, [0, -4, 50]);
  h.ticks(4);
  assert.equal(h.players.get("a").hp, 100);
  assert.equal(h.players.get("b").hp, 90);
  h.players.get("a").pos[0] = 20;
  h.ticks(4);
  assert.equal(h.players.get("a").hp, 100); // seconde moitié du même appel
  h.ctx.Tsunami.clearWaves();
  h.ctx.spawnMob("b", 20, 8, 0, [20, -4, 50], 2);
  h.ticks(4);
  assert.equal(h.players.get("a").hp, 80);
  h.ctx.onPlayerAltAction("a", 0, 0, 0, "Air", null);
  h.ticks(28);
  assert.equal(h.players.get("a").hp, 80);
  h.ctx.onPlayerAltAction("a", 0, 0, 0, "Air", null);
  h.ticks(4);
  assert.equal(h.players.get("a").hp, 60);
  assert.equal(h.args("sendMessage").filter((c) => c[1] === "Ancre prise.").length, 1);
});
test("lecture de profil impossible : la monnaie en mémoire ne remplace jamais la DB", () => {
  const h = lobby();
  h.add("a", [2, 3, 4]);
  h.db.set("a/" + PROFILE_KEY, '{"v":99,"money":200}');
  h.ctx.Tsunami.coin([2, 4, 4], 1);
  h.ctx.Tsunami.begin("a");
  h.ticks(2);
  h.ctx.doPeriodicSave();
  h.ctx.onClose();
  assert.deepEqual(h.args("setPlayerDbValue"), []);
  assert.equal(book(h, "a").money, 200);
});

test("pièce enregistrée au bon étage : ni création ni gain dans un chunk froid, reprise sans doublon", () => {
  const h = lobby(),
    ext = h.ctx.Tsunami;
  h.add("a", [-0.1, 33, 15]);
  ext.coin([-0.1, 34, 15], 5);
  ext.begin("a");
  h.methods.getBlock = () => "Unloaded";
  h.ticks(6);
  assert.equal(h.args("attemptCreateMeshEntity").length, 0);
  assert.equal(book(h, "a").money, 0);
  assert.ok(h.args("getBlock").some((p) => p.join() === String([-32, 32, 0])));
  h.methods.getBlock = () => "Air";
  h.ticks(2);
  assert.equal(h.args("attemptCreateMeshEntity").length, 1);
  assert.equal(book(h, "a").money, 5);
  h.ticks(10);
  assert.equal(h.args("setPlayerDbValue").length, 1);
});
test("une pièce supprimée pendant son placement n'est jamais validée contre un ID réutilisé", () => {
  const h = lobby({ firstId: 0 }),
    ext = h.ctx.Tsunami;
  h.add("a", [3, 4, 5]);
  ext.coin([3, 5, 5], 3);
  ext.begin("a");
  const place = h.methods.setPosition;
  h.methods.setPosition = (id, ...pos) => {
    place(id, ...pos);
    h.methods.deleteMeshEntity(id);
    h.meshes.set(id, { pos: [999, 20, 50] });
    throw Error("mesh initial disparu");
  };
  h.ticks(2);
  assert.equal(book(h, "a").money, 0);
  assert.deepEqual(h.args("setOtherEntitySetting"), []);
  ext.end("a");
  assert.ok(h.meshes.has(0));
});
test("fin de planche : ne pas effacer la vitesse installée depuis par un autre bloc", () => {
  const h = lobby();
  h.add("p");
  fund(h, "p", 0, ["planche"]);
  h.ctx.Tsunami.begin("p");
  assert.equal(h.players.get("p").speed, 1.35);
  h.players.get("p").speed = 0.5;
  h.ctx.onRespawnRequest("p");
  assert.equal(h.players.get("p").speed, 0.5);
  h.ctx.Tsunami.begin("p");
  assert.equal(h.players.get("p").speed, 0.5 * 1.35);
  h.ctx.Tsunami.end("p");
  assert.equal(h.players.get("p").speed, 0.5);
});
