import { createWorld } from "../../preview/demo/game/world.js";
import { COURSE, rockHeight } from "../../preview/demo/core/course.js";
import { MAP, RULES } from "../../preview/demo/config.js";

/* Vrai point d'entrée métier, fausse API synchrone. despawn déclenche le
 * callback immédiatement : cela révèle les erreurs d'ordre du nettoyage. */
export function harbour() {
  const users = new Map(),
    mobs = new Map(),
    meshes = new Map(),
    db = new Map();
  const calls = {
    damage: [],
    impulses: [],
    writes: [],
    blocks: [],
    log: [],
    says: [],
    sounds: [],
    menu: [],
    hud: [],
    spawned: [],
    meshes: [],
    hidden: [],
    receipts: [],
    offers: [],
  };
  let mobSeq = 0,
    world;
  const actor = (id) => {
    const a = users.get(id) || mobs.get(id) || meshes.get(id);
    if (!a) throw new Error("Entité disparue");
    return a;
  };
  const api = {
    ownerDbId: "db:owner",
    getPlayerDbId: (id) => "db:" + id,
    getPlayerIds: () => [...users.keys()],
    getEntityName: (id) => users.get(id).name,
    getPosition: (id) => [...actor(id).pos],
    setPosition: (id, pos) => {
      actor(id).pos = [...pos];
    },
    setVelocity() {},
    getBlock(x, y, z) {
      const q = COURSE.local([x + 0.5, y, z + 0.5]);
      return y <= rockHeight(q.s, q.u) ? "Andesite" : "Air";
    },
    getBlockSolidity: (x, y, z) => api.getBlock(x, y, z) !== "Air",
    getClientOption: (id, key) => (key === "speedMultiplier" ? (actor(id).speed ?? 1) : 100),
    getHealth: (id) => actor(id).hp,
    setHealth: (id, v) => {
      actor(id).hp = v;
    },
    applyHealthChange(id, amount) {
      calls.damage.push([id, amount]);
      actor(id).hp += amount;
      if (actor(id).hp <= 0) world.death(id);
    },
    applyImpulse: (...args) => calls.impulses.push(args),
    checkValid: (id) => mobs.has(id) || users.has(id) || meshes.has(id),
    attemptCreateMeshEntity(type, opts, name) {
      const id = mobSeq++;
      meshes.set(id, { pos: [0, 0, 0], type, opts, name });
      return id;
    },
    deleteMeshEntity(id) {
      const ok = meshes.delete(id);
      world.deleted(id);
      return ok;
    },
    addFollowingEntityToPlayer(owner, id, offset, rotate) {
      actor(id).following = { owner, offset, rotate };
    },
    removeFollowingEntityFromPlayer(owner, id) {
      delete actor(id).following;
    },
    setOtherEntitySetting: (...args) => calls.hidden.push(args),
    attemptSpawnMob(type, x, y, z, opts) {
      const id = mobSeq++;
      mobs.set(id, { pos: [x, y, z], opts });
      calls.spawned.push(id);
      return id;
    },
    setMobAiState() {},
    setTargetedPlayerSettingForEveryone(id, key, value) {
      actor(id)[key] = value;
    },
    setEntityRotation(id, x, y, z) {
      actor(id).rotation = [x, y, z];
    },
    updateEntityNodeMeshAttachment: (...args) => {
      actor(args[0]);
      calls.meshes.push(args);
    },
    despawnMob(id) {
      mobs.delete(id);
      world.actors.forget(id);
    },
    setDirectionArrow: (id, key, pos) => actor(id).arrows.set(key, [...pos]),
    clearDirectionArrow: (id, k) => actor(id).arrows.delete(k),
    sendMessage: (...args) => calls.says.push(args),
    sendFlyingMiddleMessage() {},
    setClientOption(id, key, value) {
      if (key === "speedMultiplier") actor(id).speed = value;
      else calls.hud.push([id, key, value]);
    },
    playSound: (...args) => calls.sounds.push(args),
    log: (msg) => calls.log.push(msg),
    getPlayerDbValue: (id, key) => db.get(id + key) ?? null,
    setPlayerDbValue: (id, key, val) => {
      calls.writes.push([id, key, val]);
      db.set(id + key, val);
    },
    configureShopCategory() {},
    updateShopItemForPlayer: (...args) => calls.offers.push(args),
    sendOverShopInfo: (...args) => calls.receipts.push(args),
    createShopItem: (...args) => calls.menu.push(args),
    isNearInterrupt: () => false,
    setBlockRect: (...args) => calls.blocks.push(args),
  };
  world = createWorld(api, () => 0.1);
  const ticks = (n) => {
    for (let i = 0; i < n; i++) world.tick();
  };
  function add(id, name = id) {
    users.set(id, { name, pos: [...COURSE.port], hp: 100, arrows: new Map() });
    return world.join(id);
  }
  function remove(id) {
    world.leave(id);
    users.delete(id);
  }
  function start(...ids) {
    for (const id of ids) {
      if (!users.has(id)) add(id);
      world.command(id, "ts jouer");
    }
    ticks(RULES.countdown);
  }
  function reach(id, pos) {
    api.setPosition(id, pos);
    ticks(RULES.sample);
  }
  function finish(id) {
    reach(id, MAP.finish);
  }
  return {
    world,
    race: world.race,
    users,
    mobs,
    meshes,
    calls,
    db,
    api,
    add,
    remove,
    start,
    reach,
    finish,
    ticks,
  };
}
