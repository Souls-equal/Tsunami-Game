import assert from "node:assert/strict";
import test from "node:test";
import { training } from "../preview/trainer.js";
import { COURSE } from "../src/core/course.js";
import { RULES } from "../src/config.js";

test("essai solo : parcours entier par déplacement, vague réelle, record au rechargement", () => {
  const db = new Map();
  const storage = { getItem: (k) => db.get(k) ?? null, setItem: (k, v) => db.set(k, v) };
  const effects = { flash() {}, sound() {}, hit() {} };
  const sim = training(storage, effects, () => 0.33);
  sim.play();
  let fronts = 0;
  for (let i = 0; i <= RULES.countdown + RULES.raceLimit; i++) {
    const r = sim.p.run;
    if (!r) {
      if (sim.race.phase === "podium") break;
      sim.step(0, 0);
      continue;
    }
    const target = COURSE.gates[r.gate]?.pos || COURSE.finish,
      [x, , z] = sim.position();
    const f = sim.race.surf.nearest(r.pos.s);
    if (f && f.s - r.pos.s < 5) sim.anchor();
    fronts = Math.max(fronts, sim.race.surf.number);
    sim.step(Math.abs(target[0] - x) > 0.5 ? Math.sign(target[0] - x) : 0, Math.sign(target[2] - z));
  }
  assert.ok(fronts >= 3);
  assert.equal(sim.race.phase, "podium");
  assert.equal(sim.p.book.data.finishes, 1);
  assert.ok(sim.p.book.data.best > 600 && sim.p.book.data.best < RULES.raceLimit);
  sim.close();
  const next = training(storage, effects);
  assert.equal(next.p.book.data.best, sim.p.book.data.best);
  next.close();
});
