import { HZ, RULES } from "../config.js";
import { COURSE } from "../core/course.js";

// Un mesh sans physique par emplacement partagé. Le droit de ramassage, lui,
// est individuel : pas de vol entre coureurs, pas de nouvelle pièce au repêchage.
export class CoinField {
  constructor(api, guard) {
    this.api = api;
    this.guard = guard;
    this.live = new Map();
    this.waiting = new Map();
  }
  begin() {
    this.waiting = new Map(COURSE.coins.map((coin) => [coin, 0]));
  }
  step(now, people) {
    if (!this.waiting.size || now % RULES.sample) return;
    let budget = 2;
    for (const [coin, retry] of this.waiting) {
      if (now < retry) continue;
      // Ne pas envoyer une pièce dans un chunk à 300 m, avant même qu'un marin
      // l'approche. Avec un groupe étiré, desservir aussi les retardataires.
      let near = false;
      for (const p of people.values()) {
        if (p.run && Math.abs(p.run.pos.s - coin.s) <= RULES.horizon) {
          near = true;
          break;
        }
      }
      if (!near) continue;
      if (this.spawn(coin)) this.waiting.delete(coin);
      else this.waiting.set(coin, now + 2 * HZ);
      if (!--budget) break;
    }
  }
  spawn(coin) {
    let id;
    try {
      id = this.api.attemptCreateMeshEntity(
        "BloxdBlock",
        { blockName: coin.metal.block, size: [0.8, 0.95, 0.18], autoRotate: true },
        "+" + coin.value,
      );
      if (id == null) {
        this.guard.report("pièces", "quota de meshes atteint");
        return false;
      }
      const [x, y, z] = coin.pos;
      this.api.setPosition(id, [x, y + 0.9, z]);
      this.live.set(id, coin);
      return true;
    } catch (err) {
      this.guard.report("création de pièce", err);
      if (id != null) this.drop(id);
      return false;
    }
  }
  collect(p, pos) {
    const r = p.run;
    let amount = 0;
    for (const [id, c] of this.live) {
      if (
        r.collected.has(c.key) ||
        Math.abs(pos[1] - c.pos[1]) > 1.25 ||
        (pos[0] - c.pos[0]) ** 2 + (pos[2] - c.pos[2]) ** 2 > RULES.coinRadius ** 2
      )
        continue;
      const valid = this.guard.safe("validité de pièce", () => this.api.checkValid(id), null);
      if (valid === false) this.live.delete(id);
      if (!valid) continue;
      r.collected.add(c.key);
      amount += c.value;
      this.guard.safe("masquage de pièce", () => this.api.setOtherEntitySetting(p.id, id, "canSee", false));
    }
    return amount;
  }
  drop(id) {
    this.live.delete(id);
    this.guard.safe("retrait de pièce", () => this.api.deleteMeshEntity(id));
  }
  clear() {
    for (const id of this.live.keys()) this.drop(id);
    this.waiting.clear();
  }
}
