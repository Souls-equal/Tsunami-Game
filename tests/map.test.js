import test from "node:test";
import assert from "node:assert/strict";
import { lobby } from "./map-harness.js";
import { inWave } from "../src/core/wave.js";
import { WAVE_TYPES } from "../src/config.js";

test("un monde chargé, même occupé, ne génère aucun départ, terrain, PNJ, achat ni flèche", () => {
  const h = lobby();
  h.add("p", [62, 42, -97]);
  h.ticks(960);
  assert.deepEqual(h.status(), { waveCarriers: 0, npcs: 0, timers: 0 });
  assert.equal(h.ctx.onPlayerJoin, undefined);
  for (const cmd of ["ts jouer", "ts construire confirmer", "ts boutique", "ts acheter ancre", "ts ancre"])
    assert.equal(h.ctx.playerCommand("p", cmd), undefined);
  h.ctx.onPlayerToggledShopMenu("p", true);
  h.ctx.onPlayerBoughtShopItem("p", "tsunami:echoppe", "planche");
  assert.equal(h.ctx.onRespawnRequest("p"), undefined);
  // Seul le chunk du repère fourni est entretenu ; ni départ ni zone inventée.
  assert.ok(h.args("getBlock").length > 1);
  for (const pos of h.args("getBlock")) assert.deepEqual(pos, [0, 0, 288]);
  assert.deepEqual(
    h.calls.filter((c) => c.name !== "getBlock" && c.name !== "isNearInterrupt"),
    [],
  );
  for (const name of [
    "spawnMob",
    "generateWave",
    "spawnNPC",
    "showPoint",
    "setTickTimeout",
    "setTickInterval",
    "clearTickTimeout",
    "clearTickInterval",
    "tick",
    "onPlayerChat",
  ])
    assert.equal(h.block(`typeof ${name}`), "function", name);
});

// Contrat différentiel sur des trajets arbitraires. On ne compare que les effets
// de jeu (la nouvelle version a moins de lectures et ajoute {hold:true} à l'IA).
const effects = new Set([
  "attemptSpawnMob",
  "setMobAiState",
  "updateEntityNodeMeshAttachment",
  "applyImpulse",
  "applyHealthChange",
  "setPosition",
  "setDirectionArrow",
  "broadcastMessage",
]);
const trace = (h) =>
  h.calls
    .filter((c) => effects.has(c.name))
    .map(({ tick, name, args }) => [tick, name, ...(name === "setMobAiState" ? args.slice(0, 3) : args)]);
for (const [index, name, size, damage] of [
  [0, "small", 1.3, 10],
  [1, "medium", 1.5, 15],
  [2, "large", 1.95, 20],
]) {
  test(`bloc generateWave oblique / ${name} : mêmes effets que les extraits, deuxième trajet en X monde`, () => {
    function scenario(baseline) {
      let draws = 0;
      const h = lobby({
        baseline,
        roll: () => {
          draws++;
          return (index + 0.5) / 3;
        },
      });
      h.add("a", [-999, 22, 1]);
      h.add("b", [-999, 22, 0], "sans PV", null);
      // La cible a un Y distinct du porteur. Sa mutation ultérieure ne change pas la route.
      h.block(`let target=[109,19,-61]; generateWave('a', 79, 37, -101, target); target.fill(888)`);
      h.ticks(2);
      const keys = [...h.mobs.keys()];
      keys.forEach((id, j) => (h.mobs.get(id).pos = [82 + j * 20, -2, -97]));
      h.players.get("a").pos = [82, 0, -97];
      h.players.get("b").pos = [102, 0, -97];
      h.ticks(6);
      assert.equal(draws, 1);
      return h;
    }
    const h = scenario(false);
    assert.deepEqual(trace(h), trace(scenario(true)));
    assert.deepEqual(
      h.args("attemptSpawnMob").map((a) => a.slice(0, 4)),
      [
        ["NPC", 79, -4, -101],
        ["NPC", 99, -4, -101],
      ],
    );
    assert.deepEqual(h.args("setMobAiState"), [
      [1, "walkingToPosition", { pos: [109, 19, -61] }, { hold: true }],
      [2, "walkingToPosition", { pos: [129, 19, -61] }, { hold: true }],
    ]);
    const [mesh] = h.atName("updateEntityNodeMeshAttachment");
    assert.equal(mesh.tick, 2);
    assert.deepEqual(mesh.args, [
      1,
      "HeadMesh",
      "BloxdBlock",
      { blockName: "Light Blue Wave", size, meshOffset: [0, 0, 0] },
      [0, 5 + (index === 2 ? -1.5 : -1.45), 0],
      [0, Math.PI, 0],
    ]);
    assert.deepEqual(h.args("applyImpulse"), [
      ["a", 45, 1.2, 60],
      ["b", 45, 1.2, 60],
      ["a", 45, 1.2, 60],
      ["b", 45, 1.2, 60],
    ]);
    assert.deepEqual(
      h.atName("applyHealthChange").map((c) => [c.tick, ...c.args]),
      [
        [4, "a", -damage],
        [8, "a", -damage],
      ],
    );
    assert.deepEqual(h.args("log"), []);
  });
}

test("hitbox : les six faces sont strictes, dans le repère courant du porteur", () => {
  for (const t of WAVE_TYPES) {
    const bottom = -t.meshOffsetY,
      top = t.heightCoef * 5 + bottom,
      hit = (p) => inWave(p, [0, 0, 0], [0, -1], t);
    for (const p of [
      [0, 3, 5],
      [0, 3, -t.thickness],
      [9.8, 3, 0],
      [-9.8, 3, 0],
      [0, bottom, 0],
      [0, top, 0],
    ])
      assert.equal(hit(p), false);
    for (const p of [
      [0, 3, 4.999],
      [0, 3, 0.001 - t.thickness],
      [9.799, 3, 0],
      [-9.799, 3, 0],
      [0, bottom + 0.001, 0],
      [0, top - 0.001, 0],
    ])
      assert.equal(hit(p), true);
  }
});

test("les impacts suivent la position réelle ; chaque porteur garde sa phase de quatre ticks", () => {
  const h = lobby();
  h.add("a", [-23, 54, -88]);
  h.add("ancien", [12, -2, 3]);
  h.block("spawnMob('a',12,-80,3,[-88,4,3],0)");
  h.mobs.get(1).pos = [-23, 52, -88];
  h.ticks(1);
  h.block("spawnMob('a',12,24,3,[-88,4,3],2)");
  h.mobs.get(2).pos = [-23, 52, -88];
  h.ticks(8);
  assert.deepEqual(
    h.atName("applyImpulse").map((c) => [c.tick, ...c.args]),
    [4, 5, 8, 9].map((n) => [n, "a", -75, 1.2, 0]),
  );
  assert.deepEqual(
    h.args("applyHealthChange").map((c) => c[1]),
    [-10, -20, -10, -20],
  );
  assert.equal(h.players.get("ancien").hp, 100);
});

test("douze porteurs dus : une seule liste et une position par joueur ; un départ en cours de lecture est isolé", () => {
  const h = lobby();
  for (let i = 0; i < 16; i++) h.add("p" + i, [0, -2, 0]);
  const position = h.methods.getPosition;
  h.methods.getPosition = (id) => {
    if (id === "p0") throw Error("sorti");
    return position(id);
  };
  for (let i = 0; i < 6; i++) h.ctx.generateWave("p1", 0, 8, 0, [0, -4, 200]);
  h.ticks(3);
  assert.equal(h.args("getPlayerIds").length, 0);
  h.ticks(1);
  assert.equal(h.args("getPlayerIds").length, 1);
  assert.equal(h.args("getPosition").filter(([id]) => typeof id === "string").length, 16);
  assert.equal(h.args("applyHealthChange").length, 6 * 15);
  assert.equal(h.status().waveCarriers, 12);
});

test("les deux costumes et l'ancrage à la position exacte toutes les 15 frames depuis l'appel", () => {
  function scenario(baseline) {
    const h = lobby({ baseline });
    assert.equal(h.block("let coords=[17.25,32,-7];spawnNPC(undefined,coords,1)"), undefined);
    h.block("coords[0]=88");
    h.ticks(3);
    h.block("spawnNPC(undefined,[-50,-9.5,21],2)");
    h.ticks(5);
    for (const npc of h.mobs.values()) npc.pos = [0, 200, 0];
    h.ticks(25);
    return h;
  }
  const h = scenario(false);
  assert.deepEqual(trace(h), trace(scenario(true)));
  assert.deepEqual(h.args("attemptSpawnMob")[0], [
    "NPC",
    17.25,
    32,
    -7,
    {
      playSoundOnSpawn: false,
      variation: "default",
      physicsOpts: { width: 1, height: 1, collidesEntities: false },
    },
  ]);
  assert.deepEqual(
    h.atName("updateEntityNodeMeshAttachment").map((c) => [c.tick, ...c.args]),
    [
      [
        2,
        1,
        "LegLeftMesh",
        "BloxdBlock",
        { blockName: "Grass Slab", size: 0.92, meshOffset: [0, 0, 0] },
        [-0.125, 1.3, 0],
        [0, 0, 0],
      ],
      [
        2,
        1,
        "TorsoNode",
        "BloxdBlock",
        { blockName: "Dirt", size: 0.85, meshOffset: [0, 0, 0] },
        [0, 1, 0],
        [0, 0, 0],
      ],
      [
        5,
        2,
        "TorsoNode",
        "BloxdBlock",
        { blockName: "Jack o'Lantern", size: 0.85, meshOffset: [0, 0, 0] },
        [0, 1, 0],
        [0, Math.PI, 0],
      ],
    ],
  );
  assert.deepEqual(
    h.atName("setPosition").map((c) => [c.tick, ...c.args]),
    [
      [15, 1, 17.25, 32, -7],
      [18, 2, -50, -9.5, 21],
      [30, 1, 17.25, 32, -7],
      [33, 2, -50, -9.5, 21],
    ],
  );
  assert.deepEqual(h.args("setTargetedPlayerSettingForEveryone"), []);
});

test("showPoint reste à la demande, chat identique aux extraits (un seul envoi, les ! passent)", () => {
  for (const baseline of [true, false]) {
    const h = lobby({ baseline });
    h.add("a", [0, 0, 0], "K4miNoK4mi");
    h.add("b", [0, 0, 0], "Nina");
    h.ticks(12);
    h.block('showPoint("b")');
    assert.deepEqual(h.args("setDirectionArrow"), [
      ["b", "end", [8, 1, 300], "The end", true, { color: "#1D4ED8" }],
    ]);
    for (const [id, name, badge, color] of [
      ["a", "K4miNoK4mi", "[Owner][Coder] ", "Gold"],
      ["b", "Nina", "[Player] ", "Blue"],
    ]) {
      assert.equal(h.ctx.onPlayerChat(id, "  !ts jouer"), undefined);
      assert.equal(h.ctx.onPlayerChat(id, "!test"), undefined);
      assert.equal(h.ctx.onPlayerChat(id, "Ça passe ? "), false);
      assert.deepEqual(h.args("broadcastMessage").at(-1), [
        [
          { str: badge, style: { color } },
          { str: name, style: { color: "#dff8ff" } },
          { str: ": Ça passe ? ", style: { color: "#dff8ff" } },
        ],
      ]);
    }
    assert.equal(h.args("broadcastMessage").length, 2);
  }
});

test("generateWave délègue deux appels de SIX arguments au spawnMob visible des Code Blocks", () => {
  for (const baseline of [true, false]) {
    const h = lobby({ baseline });
    h.block(`args=[]; Math.random=()=>.99;
      spawnMob=(...a)=>{args.push([...a.slice(0,4),a[4].slice(),a[5],a.length]);a[4][0]=777;};
      const goal=[3,15,29]; generateWave('source',-55,-10,17,goal);`);
    assert.deepEqual(structuredClone(h.ctx.args), [
      ["source", -55, -10, 17, [3, 15, 29], 2, 6],
      ["source", -35, -10, 17, [23, 15, 29], 2, 6],
    ]);
    assert.deepEqual(h.block("goal.join()"), "3,15,29");
    assert.equal(h.mobs.size, 0);
  }
});

test("cadence entièrement pilotée par la minuterie du bloc, même après annulation du générateur", () => {
  const h = lobby();
  h.block(`let g=setTickInterval(()=>generateWave('source',7,19,-1,[7,12,110]),7)`);
  h.ticks(15);
  h.block("clearTickInterval(g)");
  h.ticks(36);
  assert.deepEqual(
    h.atName("attemptSpawnMob").map((c) => c.tick),
    [7, 7, 14, 14],
  );
  assert.deepEqual(
    h.atName("updateEntityNodeMeshAttachment").map((c) => c.tick),
    [9, 9, 16, 16],
  );
});
