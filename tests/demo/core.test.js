import test from "node:test";
import assert from "node:assert/strict";
import { MAP, WAVES } from "../../preview/demo/config.js";
import {
  COURSE,
  makeCourse,
  near,
  overboard,
  contactTime,
  onBank,
  inRockWake,
  rockHeight,
  crossedFinish,
} from "../../preview/demo/core/course.js";
import { forecast, seaState } from "../../preview/demo/core/tides.js";
import { grade, readBook, record, time } from "../../src/core/logbook.js";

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
  const hit = (a, b, lane = -10, type = WAVES[0]) => contactTime(a, b, 20, 0, lane, type) !== null;
  assert.ok(hit(q(0, -10), q(22, -10)));
  assert.ok(hit(q(10, 0), q(10, 0)) && hit(q(10, 0), q(10, 0), 10));
  assert.equal(hit(q(10, 9), q(10, 9)), false);
  assert.equal(hit(q(10, -10, -4), q(10, -10, -4)), false);
  assert.equal(hit(q(10, -10, 5), q(10, -10, 5)), false);
  assert.ok(hit(q(10, -10, 5), q(10, -10, 5), -10, WAVES[2]));
  assert.equal(hit(q(10, -10, 9), q(10, -10, 9), -10, WAVES[2]), false);
  // Une berge n’est pas un contact ; la quitter dans le front, en revanche, expose.
  assert.equal(contactTime(q(10, 20), q(10, 20), 12, 10, 10, WAVES[1]), null);
  const t = contactTime(q(10, 21), q(10, 18), 12, 10, 10, WAVES[1]);
  assert.ok(t !== null && 21 - 3 * t < 20);
  // Les projections se recouvrent chacune, mais pas au même instant.
  assert.equal(hit(q(0, -10), q(0, 30)), false);
});
test("arrivée bornée verticalement, repêchage du vide et des bords", () => {
  assert.ok(crossedFinish(q(300, -23)) && crossedFinish(q(301, 23)));
  for (const p of [q(298, 0), q(300, 28), q(300, 0, 16), q(300, 0, -3)])
    assert.equal(crossedFinish(p), false);
  assert.ok(near(MAP.start, MAP.start, 3));
  assert.equal(near([8, 30, 0], MAP.start, 3), false);
  for (const p of [q(50, 26), q(50, 0, -9), q(-10, 0), q(320, 0)]) assert.ok(overboard(p));
  assert.equal(overboard(q(150, 19, 9)), false);
});
test("trois régimes, annonce fidèle et berges ouvertes face au mur", () => {
  assert.deepEqual([seaState(0, 0), seaState(0.4, 0), seaState(0, 1600)], [0, 1, 2]);
  const a = forecast(1, 0, () => 0),
    b = forecast(2, 1, () => 0.9),
    c = forecast(3, 2, () => 0);
  assert.deepEqual(a.lanes, [-10, 10]);
  assert.match(a.cue, /berge/);
  assert.deepEqual(b.lanes, [10]);
  assert.match(b.cue, /bâbord/);
  assert.deepEqual(c.lanes, [-10, 10]);
  assert.match(c.cue, /rocher/);
  assert.ok(a.speed < b.speed && b.speed < c.speed && c.warning > 0 && c.interval < a.interval);
});
test("carnet versionné : minimum du chrono, sans-faute, rangs et entrées incorrectes", () => {
  const b = record(record(readBook(null), 1474, true), 1783, false);
  assert.deepEqual(b, { best: 1474, finishes: 2, clean: 1, money: 0, gear: [] });
  assert.equal(time(b.best), "1:13.7");
  assert.equal(grade(20), "Légende du phare");
  assert.equal(grade(0), "Mousse");
  assert.deepEqual(readBook('{"v":1,"best":-2,"finishes":2,"clean":90}'), {
    finishes: 2,
    best: 0,
    clean: 2,
    money: 0,
    gear: [],
  });
  assert.throws(() => readBook('{"v":3}'));
  assert.throws(() => readBook("pas du JSON"));
});

test("seules les deux berges sont hors du canal ; un vrai rocher couvre jusqu’à sa propre hauteur", () => {
  for (const side of [-23, 23]) {
    assert.ok(onBank(q(50, side)));
    assert.equal(overboard(q(50, side)), false);
  }
  assert.equal(onBank(q(50, 19)), false);
  const rock = COURSE.rocks[0],
    r = q(rock.s - 4, rock.u);
  const terrain = (x, y, z) => {
    const pt = COURSE.local([x + 0.5, y, z + 0.5]);
    return y <= rockHeight(pt.s, pt.u) ? "Andesite" : "Air";
  };
  assert.ok(inRockWake(r, WAVES[0], terrain));
  assert.equal(inRockWake(r, WAVES[2], terrain), false);
  assert.equal(
    inRockWake(r, WAVES[0], () => "Air"),
    false,
  );
  assert.equal(inRockWake(q(rock.s + 6, rock.u), WAVES[0], terrain), false);
});
