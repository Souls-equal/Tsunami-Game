import test from "node:test";
import assert from "node:assert/strict";
import { harbour } from "./harness.js";
import { CATEGORY } from "../../preview/demo/bloxd/interface.js";
import { coursePlan } from "../../preview/demo/bloxd/course-kit.js";
import { COURSE } from "../../preview/demo/core/course.js";

test("tags natifs et commandes !ts ; Shop et guides sans double embarquement", () => {
  const h = harbour();
  const a = h.add("a", "K4miNoK4mi"),
    b = h.add("b");
  h.ticks(3);
  assert.match(h.world.chat("a", "salut")[0].str, /\[Owner\]\[Coder\]/);
  assert.match(h.world.chat("b", "salut")[0].str, /Player/);
  assert.equal(h.world.chat("b", "!autre"), undefined);
  assert.equal(h.world.chat("b", " !ts carnet"), false);
  h.world.shop("a", "autre", "jouer");
  h.world.shop("a", CATEGORY, "construire");
  assert.equal(a.queued, false);
  h.world.interact("a", h.world.actors.guides.get("pilote"));
  assert.equal(a.queued, true);
  h.world.shop("b", CATEGORY, "jouer");
  assert.equal(b.queued, true);
  assert.equal(h.calls.menu.length, 8);
  h.world.command("b", "ts quitter");
  assert.equal(b.queued, false);
  assert.equal(h.world.protectMob(0), "preventDamage");
  assert.equal(h.world.protectMob(999), undefined);
  assert.equal(h.world.protectBlock(200, 0, 0), undefined);
});
test("chantier borné, jamais implicite, nom et owner absent ne donnent aucun privilège", () => {
  const h = harbour();
  h.add("fake", "K4miNoK4mi");
  h.add("owner");
  h.ticks(3);
  assert.equal(h.calls.blocks.length, 0);
  h.world.command("fake", "ts construire confirmer");
  h.world.command("owner", "ts construire");
  assert.equal(h.world.kit.job, null);
  h.api.ownerDbId = null;
  h.world.command("owner", "ts construire confirmer");
  assert.equal(h.world.kit.job, null);
  h.api.ownerDbId = "db:owner";
  h.world.command("owner", "ts construire confirmer");
  assert.ok(h.world.kit.job);
  h.world.command("fake", "ts jouer");
  assert.equal(h.race.phase, "port");
  h.api.isNearInterrupt = () => true;
  h.ticks(10);
  assert.equal(h.calls.blocks.length, 0);
  h.api.isNearInterrupt = () => false;
  h.ticks(1);
  assert.equal(h.calls.blocks.length, 1);
  const ops = coursePlan();
  h.ticks(ops.length);
  assert.deepEqual(h.calls.blocks, ops);
  assert.equal(h.world.kit.job, null);
  for (const [a, b, block] of ops) {
    assert.notEqual(block, "Air");
    assert.ok(a.every(Number.isInteger));
    assert.ok((b[0] - a[0] + 1) * (b[1] - a[1] + 1) * (b[2] - a[2] + 1) <= 256);
  }
  assert.ok(ops.some(([a, , b]) => b === "Block of Gold" && a.every((v, i) => v === COURSE.pad[i])));
  h.start("owner");
  h.world.command("owner", "ts construire confirmer");
  assert.equal(h.world.kit.job, null);
});
test("arrêt ou départ du bâtisseur interrompt le chantier partiel", () => {
  const h = harbour();
  h.add("owner");
  h.world.command("owner", "ts construire confirmer");
  h.ticks(4);
  h.world.command("owner", "ts arreter");
  h.ticks(8);
  assert.equal(h.calls.blocks.length, 4);
  h.world.command("owner", "ts construire confirmer");
  h.remove("owner");
  h.ticks(8);
  assert.equal(h.calls.blocks.length, 4);
});

test("monde vide ou obstrué : ni téléportation forcée, ni départ, ni construction implicite", () => {
  for (const solid of [false, true]) {
    const h = harbour();
    h.api.getBlockSolidity = () => solid;
    h.users.set("a", { name: "a", pos: [1, 50, 12], hp: 100, arrows: new Map() });
    h.ticks(1);
    assert.deepEqual(h.api.getPosition("a"), [1, 50, 12]);
    assert.equal(h.world.respawn("a"), undefined);
    h.start("a");
    assert.equal(h.race.phase, "port");
    assert.equal(h.race.people.get("a").queued, false);
    assert.equal(h.mobs.size, 0);
    assert.equal(h.calls.blocks.length, 0);
  }
});
