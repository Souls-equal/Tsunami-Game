import test from "node:test";
import assert from "node:assert/strict";
import { harbour } from "./harness.js";
import { forecast } from "../../preview/demo/core/tides.js";
import { COURSE } from "../../preview/demo/core/course.js";
import { RULES, PROFILE_KEY, WAVES } from "../../preview/demo/config.js";

const wall = (h) => {
  h.race.surf.pending = { ...forecast(3, 2, () => 0), launch: h.race.now + 2 };
};
test("mur à deux meshes : une seule impulsion/dégâts par marin, aucun au spectateur", () => {
  const h = harbour();
  h.start("a", "b");
  h.add("spectateur");
  wall(h);
  h.users.get("b").hp = null;
  h.ticks(90);
  assert.deepEqual(h.calls.damage, [["a", -20]]);
  assert.equal(h.calls.impulses.length, 2);
  assert.ok(
    h.calls.impulses.every(([id, x, y, z]) => id !== "spectateur" && x === 0 && y === 1.2 && z === -75),
  );
  assert.equal(h.calls.meshes.filter((args) => args[3].blockName === "Light Blue Wave").length, 2);
  assert.equal(h.mobs.size, 2);
  assert.deepEqual(h.calls.log, []);
});
test("ancre au bon moment et cooldown indépendant pour chaque joueur", () => {
  const h = harbour();
  h.db.set("a" + PROFILE_KEY, JSON.stringify({ v: 2, gear: ["ancre"] }));
  h.start("a", "b");
  wall(h);
  h.ticks(50);
  h.world.interact("a", null);
  const a = h.race.people.get("a"),
    t = a.run.anchorUntil;
  h.world.command("a", "ts ancre");
  assert.equal(a.run.anchorUntil, t);
  h.ticks(40);
  assert.deepEqual(h.calls.damage, [["b", -20]]);
  assert.equal(a.run.hits, 0);
  h.ticks(RULES.anchorCooldown);
  assert.ok(h.race.anchor(a));
});
test("un mur complet épargne les deux berges et le sommet du grand rocher", () => {
  const h = harbour();
  h.start("a", "b", "c");
  h.reach("a", COURSE.at(150, -23));
  h.reach("b", COURSE.at(150, 23));
  h.reach("c", COURSE.at(150, 0, 9));
  wall(h);
  h.ticks(92);
  assert.match(h.race.people.get("a").run.shelter, /Berge/);
  assert.match(h.race.people.get("c").run.shelter, /Rocher/);
  assert.deepEqual(h.calls.damage, []);
});
test("quota, mesh rejeté ou entité disparue : aucun mur invisible", () => {
  for (const failure of ["quota", "mesh", "gone", "move"]) {
    const h = harbour();
    h.start("a");
    wall(h);
    if (failure === "quota") h.api.attemptSpawnMob = () => null;
    if (failure === "mesh")
      h.api.updateEntityNodeMeshAttachment = () => {
        throw Error("mesh");
      };
    h.ticks(2);
    if (failure === "gone")
      for (const a of [...h.world.actors.all.values()]) if (a.kind === "wave") h.api.despawnMob(a.id);
    if (failure === "move") {
      const set = h.api.setPosition;
      h.api.setPosition = (id, pos) => {
        if (h.world.actors.all.get(id)?.kind === "wave") throw Error("chunk");
        set(id, pos);
      };
    }
    h.ticks(90);
    assert.equal(h.calls.damage.length, 0, failure);
    assert.equal(h.mobs.size, 0, failure);
  }
});
test("annulation entre spawn et habillage ; PNJ étrangers préservés", () => {
  const h = harbour();
  h.start("a");
  wall(h);
  h.ticks(2);
  const other = h.api.attemptSpawnMob("NPC", 0, 0, 0, {});
  h.remove("a");
  h.ticks(90);
  assert.deepEqual([...h.mobs.keys()], [other]);
  assert.ok(!h.calls.meshes.some((args) => args[3].blockName === "Light Blue Wave"));
});
test("une position illisible n'empêche pas le voisin d'arriver", () => {
  const h = harbour();
  h.start("a", "b");
  const get = h.api.getPosition;
  h.api.getPosition = (id) => {
    if (id === "a") throw Error("parti");
    return get(id);
  };
  h.finish("b");
  assert.equal(h.race.results[0].name, "b");
  assert.equal(h.calls.log.length, 1);
});

test("si une moitié est refusée, la consigne de passage suit le segment réellement créé", () => {
  const h = harbour();
  h.start("a");
  const spawn = h.api.attemptSpawnMob;
  h.api.attemptSpawnMob = (t, x, ...rest) => (x > 8 ? null : spawn(t, x, ...rest));
  wall(h);
  h.ticks(4);
  const f = h.race.surf.fronts[0];
  assert.deepEqual(f.plan.lanes, [-10]);
  assert.match(f.plan.cue, /tribord/);
});
test("un front avance puis expire même quand toute une série de mesures joueur est perdue", () => {
  const h = harbour();
  h.start("a");
  wall(h);
  h.ticks(6);
  h.api.getPosition = () => null;
  h.ticks(120);
  assert.equal(h.race.surf.fronts.length, 0);
  assert.equal(h.mobs.size, 0);
  assert.equal(h.calls.damage.length, 0);
});

test("les guides reçoivent Interagir, les fronts restent alignés, visibles et non ciblables", () => {
  const h = harbour();
  h.add("a");
  h.ticks(3);
  for (const guide of h.mobs.values()) {
    assert.equal(guide.interactable, true);
    assert.equal(guide.canAttack, false);
  }
  h.start("a");
  wall(h);
  h.ticks(6);
  for (const seg of h.race.surf.fronts[0].segments) {
    const m = h.mobs.get(seg.id);
    assert.equal(m.interactable, undefined);
    assert.equal(m.alwaysInInterest, true);
    assert.equal(m.lockHeadToBody, true);
    assert.deepEqual(m.rotation, [0, 0, 0]);
  }
});

test("à terre derrière un rocher, c'est la pierre en amont et la taille du tsunami qui décident", () => {
  const h = harbour();
  h.start("petit", "grand", "exposé");
  const [low, , high] = COURSE.rocks;
  h.reach("petit", COURSE.at(low.s - low.height - 2, low.u));
  h.reach("grand", COURSE.at(high.s - high.height - 2, high.u));
  h.reach("exposé", COURSE.at(high.s + high.height + 2, high.u));
  h.ticks(20);
  const impact = (id, type) => {
    const p = h.race.people.get(id);
    h.race.impact({ player: p, run: p.run }, { type }, p.run.pos);
  };
  impact("petit", WAVES[0]);
  impact("grand", WAVES[2]);
  assert.deepEqual(h.calls.damage, []);
  impact("petit", WAVES[1]);
  impact("exposé", WAVES[2]);
  assert.deepEqual(h.calls.damage, [
    ["petit", -15],
    ["exposé", -20],
  ]);
  h.api.getBlock = () => "Air";
  impact("grand", WAVES[0]);
  assert.equal(h.race.people.get("grand").run.hits, 1);
});
