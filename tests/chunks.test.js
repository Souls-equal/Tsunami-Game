import test from "node:test";
import assert from "node:assert/strict";
import { lobby } from "./map-harness.js";
import { KEEP_LOADED_AREAS } from "../src/config.js";
import { mapWorld } from "../src/game/map-world.js";

const cell = (pos) => pos.map((v) => Math.floor(v / 32)).join(",");
const chunkCalls = (h) => h.atName("getBlock").map((c) => ({ tick: c.tick, key: cell(c.args) }));
const unique = (a) => [...new Set(a)].sort();

// Simulation du streaming : lire demande le chunk, MAIS n'envoie pas un bloc
// utilisable le même tick. Sans nouvelle lecture, les chunks froids sont évincés.
function streaming(h, latency = 2, lease = 30) {
  const requested = new Map(),
    last = new Map();
  function loaded(k) {
    return (
      requested.has(k) &&
      h.now - requested.get(k) >= (typeof latency === "function" ? latency(k) : latency) &&
      h.now - last.get(k) <= lease
    );
  }
  h.methods.getBlock = (...p) => {
    assert.ok(p.length === 3 && p.every(Number.isSafeInteger));
    const k = cell(p);
    if (!requested.has(k) || h.now - last.get(k) > lease) requested.set(k, h.now);
    last.set(k, h.now);
    return loaded(k) ? "Air" : "Unloaded";
  };
  return { requested, loaded };
}

test("zone XYZ en chunks de 32 : bornes inclusives, négatifs, doublons, entretien sans joueurs puis arrêt", () => {
  const h = lobby(),
    s = streaming(h),
    api = h.ctx.Tsunami;
  assert.equal(api.keepArea([32, 0, 64], [-0.25, -0.01, 31.9]), true); // 3 × 2 × 3, plus flèche
  assert.equal(api.keepArea([-0.25, -0.01, 31.9], [32, 0, 64]), true);
  assert.deepEqual(structuredClone(api.chunkStatus()), { tracked: 19, lastReady: 0, pendingSpawns: 0 });
  assert.equal(api.keepArea([1, 2], [0, 0, 0]), false);
  assert.equal(api.keepArea([-1e15, -1e15, -1e15], [1e15, 1e15, 1e15]), false);
  assert.equal(api.chunkStatus().tracked, 19);
  h.ticks(22);
  for (let t = 0; t < 120; t++) {
    h.ticks(1);
    for (let x = -1; x <= 1; x++)
      for (let y = -1; y <= 0; y++) for (let z = 0; z <= 2; z++) assert.ok(s.loaded(`${x},${y},${z}`));
  }
  assert.equal(api.chunkStatus().lastReady, 19);
  const calls = chunkCalls(h);
  assert.equal(unique(calls.map((c) => c.key)).length, 19);
  assert.equal(new Set(calls.map((c) => `${c.tick}/${c.key}`)).size, calls.length);
  assert.deepEqual(h.args("attemptSpawnMob"), []);
  assert.deepEqual(h.args("getPlayerIds"), []);
  h.ctx.onClose();
  const before = h.calls.length;
  h.ticks(100);
  assert.equal(h.calls.length, before);
  assert.equal(api.chunkStatus().tracked, 0);
  assert.equal(api.keepArea([1, 2, 3], [4, 5, 6]), false);
});

test("première vague froide : les quatre extrémités avant le spawn, un seul tirage, deux porteurs ensemble", () => {
  let draws = 0;
  const h = lobby({
      firstId: 0,
      roll: () => {
        draws++;
        return 0.5;
      },
    }),
    s = streaming(h, (k) => (k === "-3,1,2" ? 5 : 2));
  const spawn = h.methods.attemptSpawnMob;
  h.methods.attemptSpawnMob = (type, x, y, z, opts) => {
    assert.ok(s.loaded(cell([x, y, z])));
    return spawn(type, x, y, z, opts);
  };
  const target = [-106.5, 38, 76];
  h.ctx.generateWave("p", -1.5, 91, -2, target);
  target.fill(999);
  assert.equal(draws, 1);
  assert.equal(h.ctx.Tsunami.chunkStatus().pendingSpawns, 1);
  assert.deepEqual(
    unique(chunkCalls(h).map((c) => c.key)),
    unique(
      [
        [-1.5, -4, -2],
        [18.5, -4, -2],
        [-106.5, 38, 76],
        [-86.5, 38, 76],
      ].map(cell),
    ),
  );
  h.ticks(4);
  assert.equal(h.mobs.size, 0);
  assert.equal(h.status().timers, 0);
  h.ticks(1);
  assert.deepEqual(
    h.atName("attemptSpawnMob").map((c) => [c.tick, ...c.args.slice(1, 4)]),
    [
      [5, -1.5, -4, -2],
      [5, 18.5, -4, -2],
    ],
  );
  assert.deepEqual(
    h.args("setMobAiState").map((c) => c[2].pos),
    [
      [-106.5, 38, 76],
      [-86.5, 38, 76],
    ],
  );
  assert.ok(h.args("setMobAiState").every((c) => s.loaded(cell(c[2].pos))));
  h.ticks(2);
  assert.deepEqual(
    h.atName("updateEntityNodeMeshAttachment").map((c) => [c.tick, c.args[0], c.args[3].size]),
    [
      [7, 0, 1.5],
      [7, 1, 1.5],
    ],
  );
  h.ticks(12);
  assert.equal(h.mobs.size, 2);
  assert.equal(draws, 1);
  assert.equal(h.ctx.Tsunami.chunkStatus().pendingSpawns, 0);
});

test("le couloir oblique reste entretenu entre deux marées, aux deux hauteurs et sur les deux voies", () => {
  const h = lobby(),
    warm = (p) => h.atName("getBlock").some((c) => cell(c.args) === cell(p));
  h.ctx.generateWave("p", -65, 75, -50, [127, 3, 142]);
  h.ctx.Tsunami.clearWaves();
  h.ticks(100);
  for (let i = 0; i <= 192; i += 8)
    for (const offset of [0, 20])
      for (const side of [-9, 9])
        for (const y of [-5, 4]) {
          const x = -65 + i + offset + side / Math.SQRT2,
            z = -50 + i - side / Math.SQRT2;
          assert.ok(warm([x, y, z]), `case du couloir ${[x, y, z]}`);
        }
  assert.equal(warm([-65, -4, 142]), false); // pas tout le carré de la diagonale
  assert.equal(h.args("attemptSpawnMob").length, 2);
  assert.equal(h.mobs.size, 0);
});

test("terrain chaud : apparition synchrone ; terrain froid/lecture en erreur : pas de spawn prématuré", () => {
  const h = lobby(),
    t = h.ctx.Tsunami;
  let result = "Stone";
  h.methods.getBlock = () => {
    if (result instanceof Error) throw result;
    return result;
  };
  assert.equal(h.ctx.spawnNPC("p", [-0.3, 36, 0], 1), undefined);
  assert.equal(h.mobs.size, 1);
  result = "Unloaded";
  const coords = [97, 12, 65];
  h.ctx.spawnNPC("p", coords, 2);
  coords.fill(10);
  for (const r of [null, undefined, Error("quota lectures")]) {
    result = r;
    h.ticks(2);
    assert.equal(h.mobs.size, 1);
  }
  result = "Air";
  h.ticks(1);
  assert.deepEqual(h.mobs.get(2).pos, [97, 12, 65]);
  assert.equal(t.chunkStatus().pendingSpawns, 0);
  h.methods.attemptSpawnMob = () => null;
  assert.equal(h.ctx.spawnMob("p", 97, 0, 65, [99, 12, 69], 1), "Mob didn't spawn");
  h.ticks(20);
  assert.equal(h.args("attemptSpawnMob").length, 3); // pas de retry d'un refus sur terrain prêt
});

test("clearWaves annule aussi les départs en attente mais ni les PNJ ni leurs zones ; close vide tout", () => {
  const h = lobby(),
    t = h.ctx.Tsunami;
  h.methods.getBlock = () => "Unloaded";
  h.ctx.generateWave("p", 0, 0, 0, [32, -4, 80]);
  h.ctx.spawnNPC("p", [55, 32, 9], 2);
  assert.equal(t.chunkStatus().pendingSpawns, 2);
  assert.equal(t.clearWaves(), 0);
  assert.equal(t.chunkStatus().pendingSpawns, 1);
  h.methods.getBlock = () => "Air";
  h.ticks(5);
  assert.deepEqual(
    h.args("attemptSpawnMob").map((args) => args.slice(1, 4)),
    [[55, 32, 9]],
  );
  h.methods.getBlock = () => "Unloaded";
  h.ctx.spawnMob("p", 500, 0, 0, [599, -4, 0], 0);
  assert.equal(t.chunkStatus().pendingSpawns, 1);
  h.ctx.onClose();
  h.methods.getBlock = () => "Air";
  const calls = h.calls.length;
  h.ticks(200);
  assert.equal(h.calls.length, calls);
  assert.deepEqual(structuredClone(t.chunkStatus()), { tracked: 0, lastReady: 0, pendingSpawns: 0 });
});

test("budget global par tick, file bornée, absence de famine du maintien et abandon des vieilles demandes", () => {
  const h = lobby();
  let busy = true;
  h.methods.isNearInterrupt = () => busy;
  h.methods.getBlock = () => "Unloaded";
  h.ctx.Tsunami.keepArea([0, -32, 0], [192, 0, 191]);
  for (let i = 0; i < 50; i++) h.ctx.spawnNPC("p", [i * 32, 8, 1], 1);
  assert.equal(h.ctx.Tsunami.chunkStatus().pendingSpawns, 32);
  h.ticks(3);
  assert.deepEqual(h.args("getBlock"), []);
  assert.equal(h.mobs.size, 0);
  busy = false;
  h.ticks(160);
  assert.equal(h.ctx.Tsunami.chunkStatus().pendingSpawns, 0);
  h.methods.getBlock = () => "Air";
  h.ticks(40);
  assert.equal(h.mobs.size, 0);
  const counts = {};
  for (const c of chunkCalls(h)) counts[c.tick] = (counts[c.tick] || 0) + 1;
  assert.ok(Math.max(...Object.values(counts)) <= 8);
  assert.ok(chunkCalls(h).some((c) => c.key === "0,0,9"));
  assert.ok(h.args("log").length <= 2);
});

test("une file contenant une zone inaccessible n'empêche pas une demande saine d'aboutir", () => {
  const h = lobby();
  h.methods.getBlock = (x, y, z) => (x === 0 ? "Unloaded" : "Air");
  h.ctx.generateWave("p", 0, 1, 0, [70, -4, 90]);
  h.ctx.spawnNPC("p", [96, 64, 192], 2);
  h.ticks(4);
  assert.deepEqual(
    h.args("attemptSpawnMob").map((c) => c.slice(1, 4)),
    [[96, 64, 192]],
  );
  assert.equal(h.ctx.Tsunami.chunkStatus().pendingSpawns, 1);
});

test("clearWaves dans une lecture réentrante n'exécute pas le job annulé ni ne perd le PNJ suivant", () => {
  const h = lobby();
  h.methods.getBlock = () => "Unloaded";
  h.ctx.spawnMob("p", 0, 60, 0, [32, -4, 89], 0);
  h.ctx.spawnNPC("p", [91, 9, 9], 1);
  let reset = true;
  h.methods.getBlock = () => {
    if (reset) {
      reset = false;
      h.ctx.Tsunami.clearWaves();
    }
    return "Air";
  };
  h.ticks(8);
  assert.deepEqual(
    h.args("attemptSpawnMob").map((c) => c.slice(1, 4)),
    [[91, 9, 9]],
  );
  assert.equal(h.ctx.Tsunami.chunkStatus().pendingSpawns, 0);
});
test("saturation du registre : refus atomique sans éviction ; un porteur hors registre peut encore apparaître", () => {
  const h = lobby(),
    ext = h.ctx.Tsunami;
  assert.equal(ext.keepArea([0, 0, 0], [1024 * 32 - 1, 0, 0]), false);
  assert.equal(ext.chunkStatus().tracked, 1); // la flèche utilise déjà un slot
  assert.equal(ext.keepArea([0, 0, 0], [1023 * 32 - 1, 0, 0]), true);
  assert.equal(ext.chunkStatus().tracked, 1024);
  assert.equal(ext.keepArea([1, 0, 0], [3, 1, 1]), true);
  assert.equal(ext.keepArea([0, 0, -800], [0, 0, -800]), false);
  assert.equal(h.ctx.spawnMob("p", 0, -1, -800, [0, -4, -810], 0), undefined);
  assert.equal(h.mobs.size, 1);
  assert.equal(ext.chunkStatus().tracked, 1024);
});

test("zones configurées : préchauffage au boot, même sans premier appel d'un Code Block", () => {
  const probes = [];
  KEEP_LOADED_AREAS.push([
    [96, -33, -1],
    [96, -32, 0],
  ]);
  try {
    const world = mapWorld({
      getBlock: (...xyz) => {
        probes.push(xyz);
        return "Air";
      },
    });
    for (let i = 0; i < 30; i++) world.tick();
    assert.deepEqual(unique(probes.map(cell)), ["0,0,9", "3,-1,-1", "3,-1,0", "3,-2,-1", "3,-2,0"].sort());
    assert.equal(world.chunks.status().lastReady, 5);
    assert.equal(world.actors.status().timers, 0);
    world.close();
  } finally {
    KEEP_LOADED_AREAS.pop();
  }
});
