import test from "node:test";
import assert from "node:assert/strict";
import { MAP, WAVES } from "../src/config.js";
import { COURSE, makeCourse, near, overboard, sweptHit } from "../src/core/course.js";
import { forecast, seaState } from "../src/core/tides.js";
import { grade, readBook, record, time } from "../src/core/logbook.js";

const q = (s, u, y = 1) => ({ s, u, y });
test("repère du chenal et décalage perpendiculaire, même en diagonale", () => {
  assert.deepEqual(COURSE.at(300), [8, 1, 300]);
  assert.deepEqual(COURSE.at(0, -10, -4), [-2, -4, 0]);
  const c = makeCourse({ ...MAP, finish: [11, 1, 4] });
  assert.equal(c.length, 5);
  const p = c.local(c.at(3, -10, 7));
  assert.ok(Math.abs(p.s - 3) < 1e-9 && Math.abs(p.u + 10) < 1e-9);
  assert.throws(() => makeCourse({ ...MAP, finish: MAP.start }), /distincts/);
});
test("hitbox balayée : croisement rapide, couture, hauteur et voie libre", () => {
  const hit = (a, b, lane = -10, type = WAVES[0]) => sweptHit(a, b, 20, 0, lane, type);
  assert.ok(hit(q(0, -10), q(22, -10)));
  assert.ok(hit(q(10, 0), q(10, 0)) && hit(q(10, 0), q(10, 0), 10));
  assert.equal(hit(q(10, 9), q(10, 9)), false);
  assert.equal(hit(q(10, -10, -4), q(10, -10, -4)), false);
  assert.equal(hit(q(10, -10, 5), q(10, -10, 5)), false);
  assert.ok(hit(q(10, -10, 5), q(10, -10, 5), -10, WAVES[2]));
  assert.equal(hit(q(10, -10, 9), q(10, -10, 9), -10, WAVES[2]), false);
  // Les projections se recouvrent chacune, mais pas au même instant.
  assert.equal(hit(q(0, -10), q(0, 30)), false);
});
test("balise bornée verticalement, repêchage du vide et des bords", () => {
  assert.ok(near(MAP.start, MAP.start, 3));
  assert.equal(near([8, 30, 0], MAP.start, 3), false);
  for (const p of [q(50, 25), q(50, 0, -9), q(-10, 0), q(320, 0)]) assert.ok(overboard(p));
  assert.equal(overboard(q(150, 19, 9)), false);
});
test("trois régimes, annonce fidèle et mur évitable à l'ancre", () => {
  assert.deepEqual([seaState(0, 0), seaState(0.4, 0), seaState(0, 1600)], [0, 1, 2]);
  const a = forecast(1, 0, () => 0),
    b = forecast(2, 1, () => 0.9),
    c = forecast(3, 2, () => 0);
  assert.deepEqual(a.lanes, [-10]);
  assert.match(a.cue, /tribord/);
  assert.deepEqual(b.lanes, [10]);
  assert.match(b.cue, /bâbord/);
  assert.deepEqual(c.lanes, [-10, 10]);
  assert.match(c.cue, /ancre/);
  assert.ok(a.speed < b.speed && b.speed < c.speed && c.warning > 0 && c.interval < a.interval);
});
test("carnet versionné : minimum du chrono, sans-faute, rangs et entrées incorrectes", () => {
  const b = record(record(readBook(null), 1474, true), 1783, false);
  assert.deepEqual(b, { best: 1474, finishes: 2, clean: 1 });
  assert.equal(time(b.best), "1:13.7");
  assert.equal(grade(20), "Légende du phare");
  assert.equal(grade(0), "Mousse");
  assert.deepEqual(readBook('{"v":1,"best":-2,"finishes":2,"clean":90}'), {
    finishes: 2,
    best: 0,
    clean: 2,
  });
  assert.throws(() => readBook('{"v":2}'));
  assert.throws(() => readBook("pas du JSON"));
});
