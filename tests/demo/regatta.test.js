import test from "node:test";
import assert from "node:assert/strict";
import { harbour } from "./harness.js";
import { COURSE } from "../../preview/demo/core/course.js";
import { MAP, PROFILE_KEY, RULES } from "../../preview/demo/config.js";

test("file idempotente, compte à rebours annulable, départ solo ou groupé", () => {
  const h = harbour(),
    a = h.add("a"),
    b = h.add("b");
  h.world.stand("a", 8, 0, -3);
  assert.equal(h.race.phase, "port");
  h.world.stand("a", ...COURSE.pad);
  h.world.command("a", "ts jouer");
  h.ticks(12);
  assert.equal(h.race.until, RULES.countdown);
  h.world.command("a", "ts quitter");
  assert.equal(h.race.phase, "port");
  h.start("a", "b");
  assert.ok(a.run && b.run && !a.queued);
  assert.deepEqual(h.api.getPosition("b"), MAP.start);
  assert.equal(h.world.pvp("a", "b"), "preventDamage");
  assert.equal(h.calls.blocks.length, 0);
  assert.deepEqual(h.calls.log, []);
});
test("aucune balise requise, zone d’arrivée, deux arrivées et prochaine promotion", () => {
  const h = harbour();
  h.start("a", "b");
  const a = h.race.people.get("a"),
    c = h.add("c");
  h.world.command("c", "ts jouer");
  assert.ok(c.queued && !c.run);
  h.reach("a", COURSE.at(COURSE.length - 1, 23));
  assert.ok(a.run);
  assert.equal(h.calls.writes.length, 0);
  h.reach("a", COURSE.at(COURSE.length + 1, 23));
  assert.equal(a.run, null);
  assert.equal(h.race.phase, "course");
  assert.equal(h.calls.writes.length, 1);
  assert.equal(h.users.get("a").arrows.has("end"), false);
  h.reach("a", MAP.finish);
  assert.equal(h.calls.writes.length, 1);
  h.finish("b");
  assert.equal(h.race.phase, "podium");
  assert.deepEqual(
    h.race.results.map((r) => r.name),
    ["a", "b"],
  );
  h.ticks(RULES.podium + RULES.countdown);
  assert.ok(c.run && !a.run);
  assert.equal(h.race.results.length, 0);
  h.remove("a");
  assert.equal(h.add("a").book.data.finishes, 1);
  assert.deepEqual(h.calls.log, []);
});
test("vide, KO et budget de sauvetages : dernière berge, immunité, abandon, pas de médaille", () => {
  const h = harbour();
  h.start("a");
  const p = h.race.people.get("a");
  const refuge = COURSE.at(70, -23);
  h.reach("a", refuge);
  h.reach("a", [0, -50, 0]);
  assert.equal(p.run.rescues, 1);
  assert.deepEqual(h.api.getPosition("a"), refuge);
  assert.equal(h.world.death("a"), "preventDeath");
  assert.equal(p.run.rescues, 1);
  h.ticks(RULES.rescueShield);
  h.world.death("a");
  assert.equal(p.run.rescues, 0);
  h.reach("a", COURSE.at(75, -60));
  assert.equal(p.run, null);
  assert.equal(h.race.phase, "podium");
  assert.equal(h.race.results[0].cause, "sauvetages épuisés");
  assert.equal(h.calls.writes.length, 0);
  assert.equal(h.world.death("a"), undefined);
  assert.equal(h.world.pvp("a", "b"), undefined);
});
test("hors délai et déconnexion : plus aucun segment ni timer orphelin", () => {
  const h = harbour();
  h.start("a", "b");
  h.ticks(75);
  assert.ok(h.race.surf.fronts.length);
  h.remove("a");
  assert.ok(h.race.people.get("b").run);
  h.ticks(RULES.raceLimit);
  assert.ok(!h.race.hasRunners());
  assert.equal(h.race.surf.fronts.length, 0);
  assert.equal(h.mobs.size, 2);
  h.remove("b");
  h.ticks(200);
  assert.equal(h.mobs.size, 0);
  assert.equal(h.race.phase, "port");
  assert.equal(h.race.surf.pending, null);
  assert.deepEqual(h.calls.log, []);
});
test("lecture DB en panne ou version future : jouable sans écraser le carnet", () => {
  const h = harbour();
  h.db.set("a" + PROFILE_KEY, '{"v":7}');
  h.start("a");
  h.finish("a");
  assert.equal(h.race.people.get("a").book.data.finishes, 1);
  h.world.save();
  h.world.close();
  assert.equal(h.calls.writes.length, 0);
  assert.equal(h.db.get("a" + PROFILE_KEY), '{"v":7}');
});
test("écriture DB transitoire : retry de la même valeur, jamais deux victoires", () => {
  const h = harbour();
  const write = h.api.setPlayerDbValue;
  h.api.setPlayerDbValue = () => {
    throw Error("offline");
  };
  h.start("a");
  h.finish("a");
  assert.ok(h.race.people.get("a").book.dirty);
  h.api.setPlayerDbValue = write;
  h.world.save();
  h.world.save();
  h.remove("a");
  assert.equal(h.calls.writes.length, 1);
  assert.equal(h.add("a").book.data.finishes, 1);
});

test("repêchage : vérifie le refuge, puis le départ, sans téléporter dans un chunk vide", () => {
  const h = harbour();
  h.start("a");
  const p = h.race.people.get("a");
  const rock = COURSE.rocks[1];
  const pos = COURSE.at(rock.s, rock.u, MAP.start[1] + rock.height);
  h.reach("a", pos);
  assert.deepEqual(h.world.respawn("a"), pos);
  const solid = h.api.getBlockSolidity;
  h.api.getBlockSolidity = (x, y, z) => z < 20 && solid(x, y, z);
  assert.deepEqual(h.world.respawn("a"), MAP.start);
  h.api.getBlockSolidity = () => false;
  assert.equal(h.world.respawn("a"), undefined);
  h.reach("a", [3, -20, 19]);
  assert.equal(p.run, null);
  assert.deepEqual(h.api.getPosition("a"), [3, -20, 19]);
});
