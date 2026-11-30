import { RULES } from "../config.js";

// Les accessoires suivent le joueur sans remplacer ses vêtements, son objet en main
// ou ses attachements de squelette. Le gameplay ne dépend pas du quota de meshes.
const sameSpeed = (a, b) =>
  Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));
export class Outfits {
  constructor(api, guard) {
    this.api = api;
    this.guard = guard;
    this.live = new Map(); // id du mesh → propriétaire et pièce portée
  }
  attach(p, key, blockName, size, offset) {
    if (!this.api.addFollowingEntityToPlayer) return; // la borne a son propre rendu
    let id;
    try {
      id = this.api.attemptCreateMeshEntity("BloxdBlock", { blockName, size });
      if (id == null) return;
      this.live.set(id, { owner: p.id, key });
      this.api.setPosition(id, this.api.getPosition(p.id));
      this.api.addFollowingEntityToPlayer(p.id, id, offset, true);
    } catch (e) {
      this.guard.report("accessoire porté", e);
      if (id != null) this.remove(id);
    }
  }
  embark(p) {
    if (p.run.buoyReady) this.attach(p, "bouee", "Orange Wool", [1.05, 0.24, 0.86], [0, 0.85, 0]);
    if (!p.book.data.gear.includes("planche")) return;
    p.run.boardOn = this.guard.safe(
      "planche de surf",
      () => {
        // Conserver la vraie vitesse du lobby ; ne jamais remultiplier une valeur
        // déjà bonifiée, même après une erreur transitoire de restauration.
        const current = this.api.getClientOption(p.id, "speedMultiplier");
        const base = p.baseSpeed != null && sameSpeed(current, p.appliedSpeed) ? p.baseSpeed : current;
        if (!Number.isFinite(base) || base <= 0) return false;
        p.baseSpeed = base;
        p.appliedSpeed = base * RULES.boardSpeed;
        this.api.setClientOption(p.id, "speedMultiplier", p.appliedSpeed);
        return true;
      },
      false,
    );
    if (p.run.boardOn) this.attach(p, "planche", "Cyan Planks", [0.88, 0.14, 2.15], [0, 0.08, 0]);
  }
  remove(id) {
    const part = this.live.get(id);
    if (!part) return;
    this.live.delete(id); // le moteur peut rappeler onEntityDeleted dans deleteMeshEntity
    this.guard.safe("détachement d’accessoire", () =>
      this.api.removeFollowingEntityFromPlayer(part.owner, id),
    );
    this.guard.safe("retrait d’accessoire", () => this.api.deleteMeshEntity(id));
  }
  detach(p, key) {
    for (const [id, part] of this.live)
      if (part.owner === p.id && (!key || key === part.key)) this.remove(id);
  }
  restore(p) {
    if (p.baseSpeed != null)
      this.guard.safe("retrait de la planche", () => {
        const current = this.api.getClientOption(p.id, "speedMultiplier");
        if (!Number.isFinite(current)) return; // lecture temporairement indisponible
        // Une autre mécanique de la carte a pu reprendre la main entre-temps.
        if (sameSpeed(current, p.appliedSpeed))
          this.api.setClientOption(p.id, "speedMultiplier", p.baseSpeed);
        p.baseSpeed = p.appliedSpeed = null;
      });
  }
  disembark(p) {
    this.detach(p);
    this.restore(p);
  }
}
