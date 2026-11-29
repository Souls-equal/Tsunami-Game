/* Toutes les distances sont en blocs, toutes les durées en ticks (20/s).
 * Les positions des bouées sont relatives à l'axe départ → phare. */
export const HZ = 20;
export const MAP = {
  start: [8, 1, 0],
  finish: [8, 1, 300],
  groundY: -4,
  halfWidth: 20,
  laneWidth: 19.6,
  laneSpacing: 20,
  port: -10,
  pad: -4,
  gates: [
    { name: "Les Dunes", fraction: 0.25, side: -10 },
    { name: "L’Estacade", fraction: 0.5, side: 10 },
    { name: "Le Brisant", fraction: 0.75, side: -10 },
  ],
  gateRadius: 3.8,
  finishRadius: 4.5,
};
export const RULES = {
  countdown: 5 * HZ,
  raceLimit: 150 * HZ,
  podium: 8 * HZ,
  sample: 2,
  hudPeriod: 10,
  rescueShield: 3 * HZ,
  rescues: 2,
  anchorDuration: 32,
  anchorCooldown: 9 * HZ,
  meshDelay: 2,
  maxFronts: 4,
  horizon: 42,
  push: 75,
  lift: 1.2,
  meshLift: 5,
  baseDamage: 10,
};
export const WAVES = [
  {
    key: "small",
    label: "Houle",
    thickness: 1.5,
    heightCoef: 1.15,
    damageCoef: 1,
    size: 1.3,
    meshOffsetY: -1.45,
  },
  {
    key: "medium",
    label: "Déferlante",
    thickness: 2,
    heightCoef: 1.6,
    damageCoef: 1.5,
    size: 1.5,
    meshOffsetY: -1.45,
  },
  {
    key: "large",
    label: "Lame de fond",
    thickness: 2,
    heightCoef: 2.1,
    damageCoef: 2,
    size: 1.95,
    meshOffsetY: -1.5,
  },
];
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
export const PROFILE_KEY = "tsunami.log.v1";
