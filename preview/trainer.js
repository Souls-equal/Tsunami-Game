import { createWorld } from "../src/game/world.js";
import { COURSE, rockHeight } from "../src/core/course.js";
import { HZ, MAP } from "../src/config.js";

/* Adaptateur solo, PAS un second moteur de règles. Seuls le clavier, le sol,
 * la physique des corps et le rendu remplacent le client et le serveur Bloxd. */
export function training(storage, effects, random = Math.random) {
  const id = "solo",
    bodies = new Map([[id, [...COURSE.port]]]);
  let nextId = 0,
    hp = 100,
    speed = 1,
    vx = 0,
    vz = 0,
    world;
  const api = {
    getPlayerIds: () => [id],
    getEntityName: () => "Marin",
    getPosition: (i) => bodies.get(i),
    setPosition: (i, pos) => bodies.set(i, [...pos]),
    setVelocity(i, x, y, z) {
      if (i === id) {
        vx = x;
        vz = z;
      }
    },
    getBlock(x, y, z) {
      const q = COURSE.local([x + 0.5, y, z + 0.5]);
      return y <= MAP.start[1] - 1 + rockHeight(q.s, q.u) ? "Andesite" : "Air";
    },
    getBlockSolidity: (x, y, z) => api.getBlock(x, y, z) !== "Air",
    getClientOption: (id, option) => (option === "speedMultiplier" ? speed : 100),
    getHealth: () => hp,
    setHealth(i, n) {
      hp = n;
    },
    applyImpulse(i, x, y, z) {
      vx += x * 0.32;
      vz += z * 0.32;
    },
    applyHealthChange(i, n) {
      hp += n;
      effects.hit();
      if (hp <= 0) world.death(i);
    },
    attemptSpawnMob(type, x, y, z) {
      const i = ++nextId;
      bodies.set(i, [x, y, z]);
      return i;
    },
    checkValid: (i) => bodies.has(i),
    setMobAiState() {},
    setTargetedPlayerSettingForEveryone() {},
    setEntityRotation() {},
    updateEntityNodeMeshAttachment() {},
    despawnMob(i) {
      bodies.delete(i);
    },
    setDirectionArrow() {},
    clearDirectionArrow() {},
    setClientOption(id, option, value) {
      if (option === "speedMultiplier") speed = value;
    },
    attemptCreateMeshEntity() {
      const id = ++nextId;
      bodies.set(id, [0, 0, 0]);
      return id;
    },
    deleteMeshEntity: (id) => bodies.delete(id),
    setOtherEntitySetting() {},
    getPlayerDbValue: (i, key) => storage.getItem(key),
    setPlayerDbValue: (i, key, v) => storage.setItem(key, v),
    sendMessage() {},
    sendFlyingMiddleMessage(i, msg) {
      effects.flash(msg.map((part) => part.str).join(""));
    },
    playSound(i, sound) {
      effects.sound(sound);
    },
    log: (message) => console.warn(message),
  };
  world = createWorld(api, random);
  world.tick();
  const p = world.race.people.get(id);
  function step(x, z) {
    if (p.run) {
      const pos = bodies.get(id),
        d = Math.hypot(x, z) || 1;
      // Franchissement automatique d'une marche. Les grandes faces des rochers
      // bloquent réellement ; un déplacement diagonal glisse le long de la paroi.
      function tryStep(axis, amount) {
        const next = [...pos];
        next[axis] += amount;
        const q = COURSE.local(next),
          y = MAP.start[1] + rockHeight(q.s, q.u);
        if (y <= pos[1] + 1) {
          pos[axis] = next[axis];
          pos[1] = y;
        }
      }
      const pace = (8.5 * speed) / d;
      tryStep(0, ((x * COURSE.uz + z * COURSE.ux) * pace + vx) / HZ);
      tryStep(2, ((z * COURSE.uz - x * COURSE.ux) * pace + vz) / HZ);
      vx *= 0.89;
      vz *= 0.89;
    }
    world.tick();
  }
  return {
    race: world.race,
    actors: world.actors,
    p,
    step,
    get hp() {
      return hp;
    },
    play: () => world.command(id, "ts jouer"),
    leave: () => world.command(id, "ts quitter"),
    anchor: () => world.interact(id, null),
    buy: (key) => world.buy(id, key),
    position: () => bodies.get(id),
    close: () => world.close(),
  };
}
