import { BUILDERS } from "../config.js";
import { COURSE } from "../core/course.js";

export function canBuild(api, id) {
  const dbId = api.getPlayerDbId(id);
  return dbId != null && dbId !== "" && (dbId === api.ownerDbId || BUILDERS.includes(dbId));
}

/* Kit facultatif sur monde vide. Pas de cuboïde géant, ni d'effacement à
 * l'Air. Chaque opération a au plus 256 blocs, une seule par tick. */
export function coursePlan(c = COURSE) {
  if (c.ux * c.uz !== 0 || ![...c.map.start, ...c.map.finish].every(Number.isInteger)) {
    throw new Error("Le kit de blocs nécessite un axe cardinal et des coordonnées entières.");
  }
  const ops = [],
    y = c.map.start[1] - 1,
    n = Math.round(c.length),
    h = c.map.halfWidth;
  function rect(s1, s2, u1, u2, height, block) {
    for (let s = s1; s <= s2; s += 16)
      for (let u = u1; u <= u2; u += 16) {
        const a = c.at(s, u, height),
          b = c.at(Math.min(s + 15, s2), Math.min(u + 15, u2), height);
        ops.push([a.map((v, i) => Math.min(v, b[i])), a.map((v, i) => Math.max(v, b[i])), block]);
      }
  }
  rect(-16, n + 10, -h, h - 1, y, "Light Blue Planks");
  const bank = c.map.bankWidth;
  rect(-16, n + 10, -h - bank, -h - 1, y, "Cedar Wood Planks");
  rect(-16, n + 10, h, h + bank - 1, y, "Cedar Wood Planks");
  for (const lane of [-c.map.laneSpacing / 2, c.map.laneSpacing / 2]) {
    rect(-10, n + 9, lane - 1, lane + 1, c.map.groundY - 1, "Stone");
  }
  for (const edge of [-h, h - 1]) rect(-16, n + 10, edge, edge, y, "White Concrete");
  for (let s = 4; s < n; s += 12) rect(s, s + 3, 0, 0, y, "Cyan Planks");
  rect(c.map.pad, c.map.pad, 0, 0, y, "Block of Gold");
  for (const rock of c.rocks)
    for (const l of rock.layers) {
      rect(l.s0, l.s1 - 1, l.u0, l.u1 - 1, y + l.level, l.block);
    }
  rect(n, n + 1, -h - bank, h + bank - 1, y, "Finish Block");
  for (let level = 1; level <= 9; level++) {
    rect(
      n + 6,
      n + 8,
      -1,
      1,
      y + level,
      level === 8 ? "Yellow Glass" : level % 4 < 2 ? "Red Concrete" : "White Concrete",
    );
  }
  rect(n + 7, n + 7, 0, 0, y + 10, "Lantern");
  return ops;
}
export class CourseKit {
  constructor(api, guard, say) {
    this.api = api;
    this.guard = guard;
    this.say = say;
    this.job = null;
  }
  start(id) {
    this.job = { owner: id, ops: coursePlan(), index: 0 };
  }
  step() {
    const j = this.job;
    if (!j) return;
    try {
      if (this.api.isNearInterrupt && this.api.isNearInterrupt()) return;
      this.api.setBlockRect(...j.ops[j.index]);
    } catch (e) {
      this.guard.report("kit de parcours", e);
      this.job = null;
      this.say(j.owner, "Chantier interrompu. Les blocs déjà posés restent en place.");
      return;
    }
    if (++j.index === j.ops.length) {
      this.job = null;
      this.say(j.owner, "Piste prête ! Marche sur la plaque d’or pour embarquer.");
    }
  }
}
