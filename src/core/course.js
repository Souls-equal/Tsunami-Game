import { MAP, METALS } from "../config.js";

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
  const rocks = map.rocks.map(([fraction, u, height]) => {
    const s = Math.round(length * fraction),
      layers = [];
    // Intervalles semi-ouverts identiques pour le kit, la borne et les pièces.
    // Une marche par bloc sur l'axe longitudinal, sans saut impossible.
    for (let level = 1; level <= height; level++) {
      const radius = height - level + 1,
        width = Math.min(radius, 4);
      layers.push({
        s0: s - radius,
        s1: s + radius + 1,
        u0: u - width,
        u1: u + width + 1,
        level,
        block: level === height ? "Smooth Andesite" : level % 2 ? "Andesite" : "Stone",
      });
    }
    return { s, u, height, layers };
  });
  const coins = map.coins.map(([fraction, u, value], key) => {
    if (![1, 3, 5].includes(value)) throw new Error("Valeur de pièce inconnue");
    const s = Math.round(fraction * length),
      y = map.start[1] + rockHeight(s, u, rocks);
    return { key, s, u, value, metal: METALS[value], pos: at(s, u, y) };
  });
  return {
    map,
    at,
    local,
    length,
    ux,
    uz,
    rocks,
    coins,
    port: at(map.port),
    pad: at(map.pad, 0, map.start[1] - 1),
    finish: map.finish,
  };
}
export const COURSE = makeCourse(MAP);

export function rockHeight(s, u, rocks = COURSE.rocks) {
  for (const rock of rocks) {
    let height = 0;
    for (const layer of rock.layers) {
      if (s < layer.s0 || s >= layer.s1 || u < layer.u0 || u >= layer.u1) break;
      height = layer.level;
    }
    if (height) return height;
  }
  return 0;
}
export function onBank(p, c = COURSE) {
  return Math.abs(p.u) >= c.map.halfWidth && Math.abs(p.u) <= c.map.halfWidth + c.map.bankWidth;
}
export const waveTop = (type, map = MAP) => map.groundY - type.meshOffsetY + type.heightCoef * 5;
export const stone = new Set([
  "Stone",
  "Andesite",
  "Smooth Andesite",
  "Granite",
  "Diorite",
  "Messy Stone",
  "Mossy Stone",
]);
// La vague vient du phare. Vérifier le rocher RÉEL, près du coureur et jusqu'à la crête :
// ni un cercle d'immunité invisible sur une carte vide, ni une petite pierre contre une lame géante.
export function inRockWake(p, type, blockAt, c = COURSE) {
  const crest = Math.floor(waveTop(type, c.map)),
    foot = Math.floor(p.y);
  let inStone = false;
  // Le pied du rocher doit commencer à trois blocs au plus. Suivre ensuite la
  // même masse de pierre : une marche basse ne masque pas la cime derrière elle.
  for (let d = 1; d <= 12; d++) {
    const [x, , z] = c.at(p.s + d, p.u).map(Math.floor);
    if (!stone.has(blockAt(x, foot, z))) {
      if (inStone || d >= 3) break;
      continue;
    }
    inStone = true;
    if (crest === foot || stone.has(blockAt(x, crest, z))) return true;
  }
  return false;
}

export function near(pos, centre, radius, yAbove = 3) {
  return (
    !!pos &&
    pos[1] >= centre[1] - 1.5 &&
    pos[1] <= centre[1] + yAbove &&
    (pos[0] - centre[0]) ** 2 + (pos[2] - centre[2]) ** 2 <= radius ** 2
  );
}
export function overboard(p, c = COURSE) {
  return (
    Math.abs(p.u) > c.map.halfWidth + c.map.bankWidth ||
    p.s < -8 ||
    p.s > c.length + 10 ||
    p.y < c.map.groundY - 2
  );
}

// Le phare indique le milieu de la ligne, il n'est pas une dernière balise.
// Une arrivée par une des berges vaut exactement une arrivée par le milieu.
export function crossedFinish(p, c = COURSE) {
  return p.s >= c.length && !overboard(p, c) && p.y >= c.finish[1] - 1.5 && p.y <= c.finish[1] + 3;
}

/* Intersection continue du segment joueur/front, dans le référentiel de la vague.
 * Les trois axes doivent être dans la boîte AU MÊME instant. Un test des seules
 * extrémités raterait deux entités rapides qui se croisent entre deux mesures. */
export function contactTime(a, b, oldS, newS, lane, type, map = MAP) {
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
  const intersects =
    slab(oldS - a.s, newS - b.s, -5, type.thickness) &&
    slab(
      a.u,
      b.u,
      Math.max(-map.halfWidth + 1e-6, lane - half),
      Math.min(map.halfWidth - 1e-6, lane + half),
    ) &&
    slab(a.y, b.y, bottom, waveTop(type, map));
  return intersects ? enter : null;
}
