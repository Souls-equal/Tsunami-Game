import { createWorld } from "../src/game/world.js";
import { COURSE } from "../src/core/course.js";
import { HZ, MAP } from "../src/config.js";

/* Adaptateur solo, PAS un second moteur de règles. Seuls le clavier, le sol,
 * la physique des corps et le rendu remplacent le client et le serveur Bloxd. */
export function training(storage, effects, random = Math.random) {
  const id = "solo",
    bodies = new Map([[id, [...COURSE.port]]]);
  let nextId = 0,
    hp = 100,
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
    getBlockSolidity: (x, y, z) => y === 0,
    getClientOption: () => 100,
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
    setClientOption() {},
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
      pos[0] += ((x / d) * 8.5 + vx) / HZ;
      pos[2] += ((z / d) * 8.5 + vz) / HZ;
      vx *= 0.89;
      vz *= 0.89;
      const q = COURSE.local(pos);
      pos[1] = MAP.start[1];
      for (const g of COURSE.gates) {
        const ds = q.s - COURSE.length * g.fraction,
          du = q.u - Math.sign(g.side) * (MAP.halfWidth - 4);
        if (Math.abs(du) < 1.6 && ds >= -11 && ds < -3) pos[1] += Math.floor(ds + 12);
        else if (Math.abs(du) <= 2.5 && ds >= -3 && ds < 4) pos[1] += 8;
      }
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
    position: () => bodies.get(id),
    close: () => world.close(),
  };
}
