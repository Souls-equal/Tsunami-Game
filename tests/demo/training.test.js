import assert from "node:assert/strict";
import test from "node:test";
import { training } from "../../preview/trainer.js";
import { COURSE } from "../../preview/demo/core/course.js";
import { RULES } from "../../preview/demo/config.js";

test("essai solo : parcours entier par déplacement, vague réelle, record au rechargement", () => {
  const db = new Map();
  const storage = { getItem: (k) => db.get(k) ?? null, setItem: (k, v) => db.set(k, v) };
  const effects = { flash() {}, sound() {}, hit() {} };
  const sim = training(storage, effects, () => 0.33);
  sim.play();
  let fronts = 0,
    highest = 0;
  for (let i = 0; i <= RULES.countdown + RULES.raceLimit; i++) {
    const r = sim.p.run;
    if (!r) {
      if (sim.race.phase === "podium") break;
      sim.step(0, 0);
      continue;
    }
    const target = COURSE.finish,
      [x, , z] = sim.position();
    // Pas d’équipement de départ : le phare est atteignable gratuitement.
    fronts = Math.max(fronts, sim.race.surf.number);
    highest = Math.max(highest, sim.position()[1]);
    sim.step(Math.abs(target[0] - x) > 0.5 ? Math.sign(target[0] - x) : 0, Math.sign(target[2] - z));
  }
  assert.ok(fronts >= 3);
  assert.ok(highest >= 9, "le marin gravit le grand rocher, pas un décor plat");
  assert.ok(sim.p.book.data.money >= 8);
  assert.equal(sim.race.phase, "podium");
  assert.equal(sim.p.book.data.finishes, 1);
  assert.ok(sim.p.book.data.best > 600 && sim.p.book.data.best < RULES.raceLimit);
  sim.close();
  const next = training(storage, effects);
  assert.equal(next.p.book.data.best, sim.p.book.data.best);
  assert.ok(next.buy("bouee").ok);
  assert.equal(next.p.book.data.money, sim.p.book.data.money - 8);
  next.close();
});

test("borne : traverser sur le passage latéral sans équipement ni détour obligatoire", () => {
  const db = new Map(),
    sim = training(
      { getItem: (k) => db.get(k), setItem: (k, v) => db.set(k, v) },
      { flash() {}, sound() {}, hit() {} },
      () => 0,
    );
  sim.play();
  for (let i = 0; i < RULES.countdown; i++) sim.step(0, 0);
  for (let i = 0; i < 54; i++) sim.step(1, 0); // berge tribord, u ≈ 23
  for (let i = 0; sim.p.run && i <= RULES.raceLimit; i++) sim.step(0, 1);
  assert.equal(sim.p.book.data.finishes, 1);
  assert.equal(sim.p.book.data.clean, 1);
  assert.equal(sim.hp, 100);
  assert.equal(sim.p.book.data.money, 2);
  assert.deepEqual(sim.p.book.data.gear, []);
  sim.close();
});
