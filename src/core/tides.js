import { HZ, MAP, WAVES } from "../config.js";

const TIDES = [
  { name: "Marée montante", speed: 8, interval: 8 * HZ, warning: 3 * HZ },
  { name: "Gros temps", speed: 11, interval: 6 * HZ, warning: 2.5 * HZ },
  { name: "Avis de tempête", speed: 14, interval: 5 * HZ, warning: 2 * HZ },
];
export function seaState(progress, elapsed) {
  if (progress >= 2 / 3 || elapsed >= 80 * HZ) return 2;
  if (progress >= 1 / 3 || elapsed >= 40 * HZ) return 1;
  return 0;
}
export function laneCue(lanes) {
  return lanes.length > 1 ? "Mur · prépare ton ancre" : lanes[0] < 0 ? "Passe à tribord" : "Passe à bâbord";
}
export function forecast(number, level, random) {
  const tide = TIDES[level],
    half = MAP.laneSpacing / 2;
  const both = level === 2 ? number % 3 === 0 : level === 1 && number % 4 === 0;
  const lanes = both ? [-half, half] : [random() < 0.5 ? -half : half];
  // La première houle laisse toujours un couloir libre. Les grandes lames
  // n'arrivent qu'en tempête ; un mur est annoncé avant que les mobs existent.
  const type = WAVES[level === 0 ? 0 : level === 1 ? 1 : random() < 0.65 ? 2 : 1];
  return { number, ...tide, type, lanes, cue: laneCue(lanes) };
}
