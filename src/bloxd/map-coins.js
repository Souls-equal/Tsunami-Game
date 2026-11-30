import { METALS, RULES } from "../config.js";
import { isPos } from "../core/wave.js";

// Les coordonnées sont celles du mesh, reçues d'un bloc de la map (pas de Y reconstruit).
export class MapCoins {
  constructor(api, guard, chunks) {
    this.chunks = chunks;
    this.api = api;
    this.guard = guard;
    this.sites = new Map();
    this.live = new Map();
  }
  register(pos, value) {
    if (!isPos(pos) || ![1, 3, 5].includes(value)) return false;
    const key = pos.join(","),
      prev = this.sites.get(key);
    if (prev) return prev.value === value;
    this.chunks.pin(pos);
    this.sites.set(key, { key, pos: [...pos], value, id: null, retry: 0 });
    return true;
  }
  forget(id) {
    const site = this.live.get(id);
    if (site) {
      site.id = null;
      this.live.delete(id);
    }
  }
  remove(id) {
    this.forget(id);
    this.guard.safe("retrait de pièce", () => this.api.deleteMeshEntity(id));
  }
  visible(player, id, show) {
    this.guard.safe("visibilité de pièce", () => this.api.setOtherEntitySetting(player, id, "canSee", show));
  }
  resetViewer(p) {
    for (const key of p.run.collected) {
      const id = this.sites.get(key)?.id;
      if (id != null) this.visible(p.id, id, true);
    }
  }
  spawn(site, people) {
    let id;
    try {
      id = this.api.attemptCreateMeshEntity(
        "BloxdBlock",
        { blockName: METALS[site.value].block, size: [0.8, 0.95, 0.18], autoRotate: true },
        "+" + site.value,
      );
      if (id == null) {
        this.guard.report("pièces", "quota de meshes atteint");
        return;
      }
      site.id = id;
      this.live.set(id, site);
      this.api.setPosition(id, [...site.pos]); // onEntityDeleted peut être synchrone
      if (site.id !== id) return;
      for (const p of people.values()) if (p.run?.collected.has(site.key)) this.visible(p.id, id, false);
    } catch (err) {
      this.guard.report("création de pièce", err);
      if (id != null && this.live.get(id) === site) this.remove(id);
    }
  }
  step(now, people, samples, credit) {
    if (!this.sites.size || now % 2) return;
    const runners = samples()
      .map(([id, pos]) => [people.get(id), pos])
      .filter(([p]) => p?.run);
    const rewards = new Map();
    let spawns = 2,
      retires = 4;
    for (const s of this.sites.values()) {
      let nearby = false;
      for (const [p, pos] of runners) {
        const d2 = (pos[0] - s.pos[0]) ** 2 + (pos[2] - s.pos[2]) ** 2,
          dy = Math.abs(pos[1] + 0.9 - s.pos[1]);
        if (d2 + dy * dy > 42 ** 2) continue;
        nearby = true;
        if (p.run.collected.has(s.key)) continue;
        if (s.id == null && spawns && now >= s.retry) {
          spawns--;
          if (!this.chunks.readyAt(s.pos)) {
            s.retry = now + 2;
            continue;
          }
          this.spawn(s, people);
          if (s.id == null) s.retry = now + 40;
        }
        if (s.id == null || d2 > RULES.coinRadius ** 2 || dy > 1.25) continue;
        const valid = this.guard.safe("validité de pièce", () => this.api.checkValid(s.id), null);
        if (valid === false) this.forget(s.id);
        if (!valid) continue;
        p.run.collected.add(s.key);
        this.visible(p.id, s.id, false);
        rewards.set(p, (rewards.get(p) || 0) + s.value);
      }
      if (!nearby && s.id != null && retires) {
        retires--;
        this.remove(s.id);
      }
    }
    for (const [p, value] of rewards) credit(p, value); // une écriture par marin et par échantillon
  }
  clearMeshes() {
    for (const id of this.live.keys()) this.remove(id);
    for (const site of this.sites.values()) site.retry = 0;
  }
}
