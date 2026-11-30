// Contrat de la carte d’origine : aucun départ de vague, PNJ, rocher ou passage prédéfini ici.
// Facultatif : [[coinA, coinB], ...] en coordonnées monde, pour les zones connues
// avant tout appel de bloc. La flèche et les trajets réellement fournis sont automatiques.
export const KEEP_LOADED_AREAS = [];
export const GROUND_LAYER = -4;
export const WAVE_WIDTH = 19.6;
export const WAVE_TYPES = [
  { name: "small", thickness: 1.5, heightCoef: 1.15, damageCoef: 1, size: 1.3, meshOffsetY: -1.45 },
  { name: "medium", thickness: 2, heightCoef: 1.6, damageCoef: 1.5, size: 1.5, meshOffsetY: -1.45 },
  { name: "large", thickness: 2, heightCoef: 2.1, damageCoef: 2, size: 1.95, meshOffsetY: -1.5 },
];
export const PUSH_POWER = 75,
  PUSH_HEIGHT = 1.2,
  BASE_DAMAGE = 10,
  HEIGHT_OFFSET = 5;
export const arrows = [{ id: "end", pos: [8, 1, 300], label: "The end", color: "#1D4ED8" }];
export const userTags = { K4miNoK4mi: { tag: "Owner][Coder", color: "Gold" } };

// Extension de traversée (aucun emplacement ni déclenchement implicite).
export const RULES = { anchorDuration: 32, anchorCooldown: 180, boardSpeed: 1.35, coinRadius: 1.65 };
export const PROFILE_KEY = "tsunami.log.v1";
export const GEAR = [
  {
    key: "bouee",
    name: "Bouée",
    price: 8,
    image: "Orange Wool",
    effect: "Absorbe automatiquement le premier choc de chaque traversée.",
  },
  {
    key: "ancre",
    name: "Ancre",
    price: 12,
    image: "Block of Iron",
    effect: "Interagir : résiste aux vagues pendant 1,6 s, disponible toutes les 9 s.",
  },
  {
    key: "planche",
    name: "Planche de surf",
    price: 18,
    image: "Boat",
    effect: "En course, déplace-toi 35 % plus vite.",
  },
];
export const METALS = {
  1: { block: "Copper Block", color: "#e5a575", label: "cuivre" },
  3: { block: "Block of Iron", color: "#d5e8f3", label: "argent" },
  5: { block: "Block of Gold", color: "#ffd368", label: "or" },
};
