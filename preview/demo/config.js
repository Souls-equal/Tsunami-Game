import { WAVE_TYPES, RULES as equipment } from "../../src/config.js";
/* Toutes les distances sont en blocs, toutes les durées en ticks (20/s).
 * Les positions des rochers et des pièces sont relatives à l'axe départ → phare. */
export const HZ = 20;
export const MAP = {
  start: [8, 1, 0],
  finish: [8, 1, 300],
  groundY: -4,
  halfWidth: 20,
  bankWidth: 5, // en plus des 20 blocs du demi-canal, de chaque côté
  laneWidth: 19.6,
  laneSpacing: 20,
  port: -10,
  pad: -4,
  // [fraction du parcours, décalage depuis le milieu, hauteur en blocs]
  rocks: [
    [0.14, -3, 3],
    [0.32, 4, 5],
    [0.5, 0, 8],
    [0.68, -4, 5],
    [0.86, 3, 8],
  ],
  // [fraction, décalage, valeur]. Sur un rocher, la pièce repose sur sa terrasse.
  coins: [
    [0.04, 0, 1],
    [0.08, 0, 1],
    [0.12, 0, 3],
    [0.14, -3, 5],
    [0.2, -23, 1],
    [0.22, 0, 1],
    [0.27, 6, 3],
    [0.32, 4, 5],
    [0.38, 0, 1],
    [0.42, 23, 1],
    [0.44, 0, 3],
    [0.5, 0, 5],
    [0.56, -4, 3],
    [0.6, -23, 1],
    [0.63, 0, 1],
    [0.68, -4, 5],
    [0.72, 0, 3],
    [0.78, 23, 1],
    [0.8, 0, 3],
    [0.86, 3, 5],
    [0.92, 0, 3],
    [0.96, 0, 1],
  ],
};
export const RULES = {
  countdown: 5 * HZ,
  raceLimit: 150 * HZ,
  podium: 8 * HZ,
  sample: 2,
  hudPeriod: 10,
  rescueShield: 3 * HZ,
  rescues: 2,
  ...equipment,
  meshDelay: 2,
  maxFronts: 4,
  horizon: 42,
  push: 75,
  lift: 1.2,
  meshLift: 5,
  baseDamage: 10,
};
export const WAVES = WAVE_TYPES.map(({ name: key, ...type }, i) => ({
  ...type,
  key,
  label: ["Houle", "Déferlante", "Lame de fond"][i],
}));
export const GUIDES = [
  {
    key: "pilote",
    name: "Maître du port · embarquer",
    side: -5,
    parts: [
      ["LegLeftMesh", "Grass Slab", 0.92, [-0.125, 1.3, 0], 0],
      ["TorsoNode", "Dirt", 0.85, [0, 1, 0], 0],
    ],
  },
  {
    key: "vigie",
    name: "Vigie · carnet de bord",
    side: 5,
    parts: [["TorsoNode", "Jack o'Lantern", 0.85, [0, 1, 0], Math.PI]],
  },
];
/* Un tag est décoratif : il ne donne JAMAIS le droit d'écrire sur la carte. */
export const TAGS = new Map([["K4miNoK4mi", { label: "Owner][Coder", color: "#FFD700" }]]);
/* Pour une variation sans ownerDbId, mettre ici des ID de base, jamais des pseudos. */
export const BUILDERS = [];
export { GEAR, METALS, PROFILE_KEY } from "../../src/config.js";
