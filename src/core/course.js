import { MAP } from "../config.js";

export function makeCourse(map) {
  const dx = map.finish[0] - map.start[0],
    dz = map.finish[2] - map.start[2];
  const length = Math.hypot(dx, dz);
  if (!(length > 0) || !Number.isFinite(length)) throw new Error("Départ et phare doivent être distincts.");
  const ux = dx / length,
    uz = dz / length;
  // s = distance vers le phare ; u = décalage transversal (+X sur la carte livrée).
  const at = (s, u = 0, y = map.start[1]) => [
    map.start[0] + ux * s + uz * u,
    y,
    map.start[2] + uz * s - ux * u,
  ];
  const local = ([x, y, z]) => ({
    s: (x - map.start[0]) * ux + (z - map.start[2]) * uz,
    u: (x - map.start[0]) * uz - (z - map.start[2]) * ux,
    y,
  });
  const gates = map.gates.map((g) => ({ ...g, pos: at(g.fraction * length, g.side) }));
  return {
    map,
    at,
    local,
    length,
    ux,
    uz,
    gates,
    port: at(map.port),
    pad: at(map.pad, 0, map.start[1] - 1),
    finish: map.finish,
  };
}
export const COURSE = makeCourse(MAP);

export function near(pos, centre, radius, yAbove = 3) {
  return (
    !!pos &&
    pos[1] >= centre[1] - 1.5 &&
    pos[1] <= centre[1] + yAbove &&
    (pos[0] - centre[0]) ** 2 + (pos[2] - centre[2]) ** 2 <= radius ** 2
  );
}
export function overboard(p, c = COURSE) {
  return Math.abs(p.u) > c.map.halfWidth || p.s < -8 || p.s > c.length + 10 || p.y < c.map.groundY - 2;
}

/* Intersection continue du segment joueur/front, dans le référentiel de la vague.
 * Les trois axes doivent être dans la boîte AU MÊME instant. Un test des seules
 * extrémités raterait deux entités rapides qui se croisent entre deux mesures. */
export function sweptHit(a, b, oldS, newS, lane, type, map = MAP) {
  let enter = 0,
    exit = 1;
  function slab(from, to, min, max) {
    const d = to - from;
    if (Math.abs(d) < 1e-9) return from >= min && from <= max;
    const t1 = (min - from) / d,
      t2 = (max - from) / d;
    enter = Math.max(enter, Math.min(t1, t2));
    exit = Math.min(exit, Math.max(t1, t2));
    return enter <= exit;
  }
  const bottom = map.groundY - type.meshOffsetY;
  const half = map.laneWidth / 2 + 0.3; // rayon du coureur, y compris à la couture des deux meshes
  return (
    slab(oldS - a.s, newS - b.s, -5, type.thickness) &&
    slab(a.u, b.u, lane - half, lane + half) &&
    slab(a.y, b.y, bottom, bottom + type.heightCoef * 5)
  );
}
