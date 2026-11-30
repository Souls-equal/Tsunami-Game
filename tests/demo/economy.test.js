import assert from "node:assert/strict";
import test from "node:test";
import { harbour } from "./harness.js";
import { COURSE } from "../../preview/demo/core/course.js";
import { GEAR, MAP, PROFILE_KEY, RULES, WAVES } from "../../preview/demo/config.js";
import { readBook } from "../../src/core/logbook.js";
import { STORE } from "../../preview/demo/bloxd/interface.js";
import { coursePlan } from "../../preview/demo/bloxd/course-kit.js";

const seed = (h, id, data) => h.db.set(id + PROFILE_KEY, JSON.stringify({ v: 2, ...data }));
function touchCoins(h, id, values) {
  // La création visuelle est étalée ; on ne gagne rien pour un mesh absent.
  h.ticks(COURSE.coins.length);
  for (const value of values) h.reach(id, COURSE.coins.find((c) => c.value === value).pos);
}

test("1/3/5 par marin : une prise par objet et par course, pas de crédit au spectateur", () => {
  const h = harbour();
  h.start("a", "b");
  const spectator = h.add("c");
  touchCoins(h, "a", [1, 3, 5, 3, 1, 5]);
  touchCoins(h, "b", [3]);
  touchCoins(h, "c", [5]);
  const p = h.race.people.get("a");
  assert.equal(p.book.data.money, 9);
  assert.equal(p.run.earned, 9);
  assert.equal(h.race.people.get("b").book.data.money, 3);
  assert.equal(spectator.book.data.money, 0);
  assert.equal(h.calls.hidden.filter(([id]) => id === "a").length, 3);
  assert.equal(h.calls.hidden.length, 4);
  h.reach("a", COURSE.at(82, 50));
  touchCoins(h, "a", [3]);
  assert.equal(p.book.data.money, 9);
  h.world.command("a", "ts quitter");
  h.remove("a");
  assert.equal(h.add("a").book.data.money, 9);
  h.world.command("b", "ts quitter");
  assert.equal(h.meshes.size, 0);
  assert.equal(h.race.coins.live.size, 0);
  h.ticks(RULES.podium);
  h.start("a");
  touchCoins(h, "a", [3]);
  assert.equal(h.race.people.get("a").book.data.money, 12);
});

test("pas de pièce fantôme à travers un rocher, après suppression ou quota de meshes", () => {
  const h = harbour();
  h.start("a");
  h.ticks(30);
  const high = COURSE.coins.find((c) => c.value === 5);
  h.reach("a", COURSE.at(high.s, high.u));
  assert.equal(h.race.people.get("a").book.data.money, 0);
  const [meshId] = [...h.race.coins.live].find(([, c]) => c === high);
  h.api.deleteMeshEntity(meshId);
  h.reach("a", high.pos);
  assert.equal(h.race.people.get("a").book.data.money, 0);
  h.world.close();
  assert.equal(h.meshes.size, 0);
  const other = harbour();
  other.api.attemptCreateMeshEntity = () => null;
  other.start("a");
  touchCoins(other, "a", [1, 3, 5]);
  assert.equal(other.race.people.get("a").book.data.money, 0);
  other.finish("a");
  assert.equal(other.race.results.length, 1);
});

test("migration du carnet, refus des clés/solde forgés et écriture atomique argent + propriété", () => {
  const h = harbour();
  seed(h, "a", { money: 18, finishes: 4, clean: 1, best: 770 });
  const p = h.add("a");
  assert.equal(h.world.buy("a", "__proto__").ok, false);
  h.world.shop("a", "autre", "planche");
  assert.equal(p.book.data.money, 18);
  h.world.shopOpen("a", true);
  h.world.shop("a", STORE, "planche");
  h.world.shop("a", STORE, "planche");
  h.world.command("a", "ts acheter bouée");
  assert.equal(h.world.buy("a", "bouee").ok, false);
  assert.equal(h.calls.writes.length, 1);
  assert.equal(h.calls.receipts.length, 2);
  assert.deepEqual(JSON.parse(h.calls.writes[0][2]), {
    v: 2,
    money: 0,
    gear: ["planche"],
    finishes: 4,
    clean: 1,
    best: 770,
  });
  assert.ok(h.calls.offers.some(([, cat, key, opts]) => cat === STORE && key === "planche" && !opts.canBuy));
  h.remove("a");
  assert.deepEqual(h.add("a").book.data.gear, ["planche"]);
  assert.deepEqual(readBook('{"v":1,"best":770,"finishes":4,"clean":1}'), {
    best: 770,
    finishes: 4,
    clean: 1,
    money: 0,
    gear: [],
  });
  const bad = readBook('{"v":2,"money":-8,"gear":["admin","ancre","ancre"]}');
  assert.equal(bad.money, 0);
  assert.deepEqual(bad.gear, ["ancre"]);
});

test("la bouée protège une fois par traversée ; aucune ancre gratuite ni achat en course", () => {
  const h = harbour();
  seed(h, "a", { money: 100, gear: ["bouee"] });
  h.start("a");
  const p = h.race.people.get("a");
  assert.equal(h.race.anchor(p), false);
  h.world.interact("a", null);
  assert.equal(p.run.anchorUntil, 0);
  assert.equal(h.world.buy("a", "ancre").ok, false);
  assert.equal(p.book.data.money, 100);
  const hit = () => h.race.impact({ player: p, run: p.run }, { type: WAVES[1] }, p.run.pos);
  h.ticks(21);
  hit();
  assert.deepEqual(h.calls.damage, []);
  assert.equal(p.run.buoyReady, false);
  hit();
  assert.deepEqual(h.calls.damage, [["a", -15]]);
  h.finish("a");
  h.ticks(RULES.podium);
  h.start("a");
  assert.ok(p.run.buoyReady);
});

test("planche : multiplicateur relatif non cumulable et restauration sur chaque sortie", () => {
  for (const end of ["arrivée", "abandon", "déconnexion", "fermeture", "délai", "annulation", "naufrage"]) {
    const h = harbour();
    seed(h, "owner", { money: 18 });
    const p = h.add("owner");
    h.users.get("owner").speed = 0.8;
    h.world.command("owner", "ts acheter planche");
    h.start("owner");
    assert.equal(h.users.get("owner").speed, 0.8 * RULES.boardSpeed);
    if (end === "arrivée") h.finish("owner");
    if (end === "abandon") h.world.command("owner", "ts quitter");
    if (end === "déconnexion") h.world.leave("owner");
    if (end === "fermeture") h.world.close();
    if (end === "délai") h.ticks(RULES.raceLimit);
    if (end === "annulation") h.world.command("owner", "ts arreter");
    if (end === "naufrage") {
      p.run.rescues = 0;
      h.reach("owner", COURSE.at(3, 40));
    }
    assert.equal(h.users.get("owner").speed, 0.8, end);
    assert.equal(h.meshes.size, 0, end);
  }
});

test("le kit pose les deux berges et chaque terrasse des rochers aux positions du moteur", () => {
  const ops = coursePlan();
  const contains = (pos, block) =>
    ops.some(([a, b, k]) => k === block && pos.every((v, i) => a[i] <= v && v <= b[i]));
  for (const u of [-23, 23])
    for (const s of [0, 75, 200, 300]) assert.ok(contains(COURSE.at(s, u, 0), "Cedar Wood Planks"));
  for (const r of COURSE.rocks)
    for (const l of r.layers) assert.ok(contains(COURSE.at(r.s, r.u, MAP.start[1] - 1 + l.level), l.block));
  assert.equal(new Set(GEAR.map((g) => g.key)).size, 3);
});

test("les pièces s'annoncent près des marins, réessaient un chunk/quotas indisponible, jamais deux fois", () => {
  const h = harbour();
  const place = h.api.setPosition;
  h.api.setPosition = (id, pt) => {
    if (h.meshes.has(id)) throw Error("chunk");
    place(id, pt);
  };
  h.start("a");
  h.ticks(6);
  assert.equal(h.meshes.size, 0);
  assert.equal(h.race.coins.live.size, 0);
  h.api.setPosition = place;
  const c = COURSE.coins[0];
  h.reach("a", c.pos);
  h.ticks(42);
  assert.equal(h.race.people.get("a").book.data.money, 1);
  assert.ok(h.meshes.size > 0 && h.meshes.size < COURSE.coins.length);
  const far = COURSE.coins.at(-1);
  h.reach("a", far.pos);
  h.ticks(10);
  assert.equal(h.race.people.get("a").book.data.money, 1 + far.value);
  h.world.close();
  assert.equal(h.meshes.size, 0);
});
test("les accessoires suivent leur propriétaire ; pas de bouée visible usée ni de destruction étrangère", () => {
  const h = harbour();
  seed(h, "a", { gear: ["bouee", "planche"] });
  h.start("a");
  h.ticks(21);
  const p = h.race.people.get("a");
  assert.equal(h.race.outfits.live.size, 2);
  for (const id of h.race.outfits.live.keys()) assert.equal(h.meshes.get(id).following.owner, "a");
  h.race.impact({ player: p, run: p.run }, { type: WAVES[0] }, p.run.pos);
  assert.equal(h.race.outfits.live.size, 1);
  const foreign = h.api.attemptCreateMeshEntity("Box", {}, "étranger");
  h.finish("a");
  assert.deepEqual([...h.meshes.keys()], [foreign]);
});
test("échec de restitution de vitesse : le port réessaie sans cumuler deux bonus", () => {
  const h = harbour();
  seed(h, "a", { gear: ["planche"] });
  h.start("a");
  const set = h.api.setClientOption;
  h.api.setClientOption = (id, opt, val) => {
    if (opt === "speedMultiplier" && val === 1) throw Error("client");
    set(id, opt, val);
  };
  h.finish("a");
  assert.equal(h.users.get("a").speed, RULES.boardSpeed);
  h.api.setClientOption = set;
  h.ticks(RULES.hudPeriod);
  assert.equal(h.users.get("a").speed, 1);
});
