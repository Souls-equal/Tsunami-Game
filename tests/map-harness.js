import { readFileSync } from "node:fs";
import vm from "node:vm";

const f8 = readFileSync(new URL("../world-code/worldCode.js", import.meta.url), "utf8");
const original = readFileSync(new URL("../reference/worldCode.original.js", import.meta.url), "utf8");

// Exécute le vrai fichier F8 puis les blocs dans des scripts séparés du même
// contexte. Pas d'import des fonctions métier ni de simulation du pathfinding :
// le test déplace le porteur, comme le ferait le moteur, avant le prochain tick.
export function lobby({ baseline = false, firstId = 1, roll = () => 0.1 } = {}) {
  const mobs = new Map(),
    players = new Map(),
    meshes = new Map(),
    db = new Map(),
    calls = [];
  let now = 0,
    serial = firstId,
    ctx;
  function entity(id) {
    const obj = mobs.get(id) || players.get(id) || meshes.get(id);
    if (!obj) throw new Error(`Entité disparue : ${id}`);
    return obj;
  }
  const valid = (id) => players.has(id) || mobs.has(id) || meshes.has(id);
  const methods = {
    log() {},
    getBlock: () => "Air",
    isNearInterrupt: () => false,
    getPlayerIds: () => [...players.keys()],
    getEntityName: (id) => entity(id).name,
    getPosition: (id) => [...entity(id).pos],
    getHealth: (id) => entity(id).hp,
    applyImpulse() {},
    applyHealthChange(id, amount) {
      entity(id).hp += amount;
    },
    attemptSpawnMob(type, x, y, z, opts) {
      const id = serial++;
      mobs.set(id, { pos: [x, y, z], type, opts });
      return id;
    },
    setMobAiState() {},
    getMobSetting: () => 0.5,
    checkValid: valid,
    updateEntityNodeMeshAttachment(id) {
      entity(id);
    },
    setPosition(id, ...coords) {
      entity(id).pos = Array.isArray(coords[0]) ? [...coords[0]] : coords;
    },
    despawnMob(id) {
      mobs.delete(id);
      ctx.onMobDespawned?.(id);
      ctx.onEntityDeleted?.(id);
    },
    setDirectionArrow() {},
    clearDirectionArrow() {},
    broadcastMessage() {},
    sendMessage() {},
    setTargetedPlayerSettingForEveryone() {},
    playerIsInGame: (id) => players.has(id),
    getPlayerDbValue: (id, key) => db.get(id + "/" + key) ?? null,
    setPlayerDbValue(id, key, value) {
      db.set(id + "/" + key, value);
    },
    getClientOption: (id) => entity(id).speed,
    setClientOption(id, key, value) {
      if (key === "speedMultiplier") entity(id).speed = value;
    },
    attemptCreateMeshEntity(type, opts, name) {
      const id = serial++;
      meshes.set(id, { pos: [], type, opts, name });
      return id;
    },
    deleteMeshEntity(id) {
      const ok = meshes.delete(id);
      ctx.onEntityDeleted?.(id);
      return ok;
    },
    addFollowingEntityToPlayer() {},
    removeFollowingEntityFromPlayer() {},
    setOtherEntitySetting() {},
    createShopItem() {},
    updateShopItemForPlayer() {},
    configureShopCategory() {},
    openShop() {},
    sendOverShopInfo() {},
  };
  const api = Object.fromEntries(
    Object.keys(methods).map((name) => [
      name,
      (...args) => {
        // Copier les arguments à la frontière des contextes, AVANT toute mutation.
        calls.push({ tick: now, name, args: structuredClone(args) });
        return methods[name](...args);
      },
    ]),
  );
  ctx = vm.createContext({ api, roll });
  const block = (source) => vm.runInContext(source, ctx);
  block("Math.random = roll");
  block(baseline ? original : f8);
  return {
    ctx,
    methods,
    api,
    mobs,
    players,
    meshes,
    db,
    calls,
    block,
    atName: (name) => calls.filter((c) => c.name === name),
    args: (name) => calls.filter((c) => c.name === name).map((c) => c.args),
    add(id, pos = [0, 1, 0], name = id, hp = 100) {
      players.set(id, { pos: [...pos], name, hp, speed: 1 });
    },
    ticks(n = 1) {
      for (let i = 0; i < n; i++) {
        now++;
        ctx.tick(50);
      }
    },
    status: () => structuredClone(ctx.Tsunami.status()),
    get now() {
      return now;
    },
  };
}
