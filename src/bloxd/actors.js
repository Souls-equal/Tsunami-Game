import { GUIDES, RULES } from "../config.js";
import { COURSE } from "../core/course.js";

/* Registre exclusif : aucune énumération/destruction des PNJ des autres scripts.
 * Le délai de deux ticks avant le mesh est un état, pas un timer par entité. */
export class Actors {
  constructor(api, guard) {
    this.api = api;
    this.guard = guard;
    this.all = new Map();
    this.guides = new Map();
  }
  spawn(kind, pos, parts, now, name, role) {
    const { api } = this;
    const opts = { playSoundOnSpawn: false, physicsOpts: { width: 1, height: 1, collidesEntities: false } };
    if (name) opts.name = name;
    const id = this.guard.safe("création du PNJ", () => api.attemptSpawnMob("NPC", ...pos, opts), null);
    if (id == null) {
      this.guard.report(
        "quota de PNJ",
        "apparition refusée ; vérifie la protection du spawn et les places libres",
      );
      return null;
    }
    this.all.set(id, { id, kind, role, pos, parts, dressAt: now + RULES.meshDelay, ready: false });
    try {
      api.setMobAiState(id, "disabled", null, { hold: true });
      api.setTargetedPlayerSettingForEveryone(id, "canAttack", false, true);
      if (kind === "guide") {
        // Sans interactable, un appui sur E peut viser le bloc derrière le guide.
        api.setTargetedPlayerSettingForEveryone(id, "interactable", true, true);
      } else {
        // Le yaw du mesh est relatif à la tête, pas au monde. Neutraliser
        // l'orientation de spawn avant de lui appliquer le cap du chenal.
        api.setTargetedPlayerSettingForEveryone(id, "lockHeadToBody", true, true);
        api.setEntityRotation(id, 0, 0, 0);
        api.setTargetedPlayerSettingForEveryone(id, "alwaysInInterest", true, true);
      }
    } catch (err) {
      this.guard.report("préparation du PNJ", err);
      this.remove(id);
      return null;
    }
    if (role) this.guides.set(role, id);
    return id;
  }
  wave(s, lane, type, now) {
    const yaw = Math.atan2(-COURSE.ux, -COURSE.uz);
    return this.spawn(
      "wave",
      COURSE.at(s, lane, COURSE.map.groundY),
      [["HeadMesh", "Light Blue Wave", type.size, [0, RULES.meshLift + type.meshOffsetY, 0], yaw]],
      now,
    );
  }
  step(now, atPort, canDock) {
    // Dans un petit lobby le quota de mobs compte : quand tout le monde court,
    // rendre les deux places des guides aux vagues plutôt que les réancrer au loin.
    if (!atPort) for (const id of this.guides.values()) this.remove(id);
    if (atPort && this.guides.size < GUIDES.length && now % 60 === 1 && canDock()) {
      for (const g of GUIDES)
        if (!this.guides.has(g.key)) {
          this.spawn("guide", COURSE.at(COURSE.map.port, g.side), g.parts, now, g.name, g.key);
        }
    }
    for (const a of this.all.values()) {
      if (!a.ready && now >= a.dressAt) {
        try {
          if (!this.api.checkValid(a.id)) {
            this.forget(a.id);
            continue;
          }
          for (const [node, blockName, size, offset, yaw] of a.parts) {
            this.api.updateEntityNodeMeshAttachment(
              a.id,
              node,
              "BloxdBlock",
              { blockName, size, meshOffset: [0, 0, 0] },
              offset,
              [0, yaw, 0],
            );
          }
          a.ready = true;
        } catch (err) {
          this.guard.report("habillage du PNJ", err);
          this.remove(a.id);
        }
      }
      if (a.kind === "guide" && now % 15 === 0) this.move(a.id, a.pos);
    }
  }
  /* false = disparu, refus de déplacement OU mesh pas encore affiché. La
   * physique n'arme le segment qu'après un positionnement réussi du visuel. */
  move(id, pos) {
    const a = this.all.get(id);
    if (!a?.ready) return false;
    try {
      if (!this.api.checkValid(id)) {
        this.forget(id);
        return false;
      }
      this.api.setPosition(id, pos);
      a.pos = pos;
      return true;
    } catch (error) {
      this.guard.report("déplacement du PNJ", error);
      this.remove(id);
      return false;
    }
  }
  forget(id) {
    const a = this.all.get(id);
    if (a?.role) this.guides.delete(a.role);
    this.all.delete(id);
  }
  remove(id) {
    if (!this.all.has(id)) return;
    this.forget(id); // despawnMob peut déclencher onMobDespawned immédiatement
    this.guard.safe("retrait du PNJ", () => this.api.despawnMob(id));
  }
  clear() {
    for (const id of this.all.keys()) this.remove(id);
  }
}
