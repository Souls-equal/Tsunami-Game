import { WAVE_WIDTH } from "../config.js";
export const isPos = (p) =>
  Array.isArray(p) &&
  p.length === 3 &&
  Number.isFinite(p[0]) &&
  Number.isFinite(p[1]) &&
  Number.isFinite(p[2]);
export const distance2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

// Repère du trajet fourni par le bloc (et non de la flèche d'arrivée).
export function direction(x, z, target) {
  const dx = target[0] - x,
    dz = target[2] - z,
    length = Math.hypot(dx, dz);
  return length && Number.isFinite(length) ? [dx / length, dz / length] : null;
}
export function inWave(p, mob, [dx, dz], type) {
  const x = p[0] - mob[0],
    y = p[1] - mob[1],
    z = p[2] - mob[2];
  const forward = x * dx + z * dz,
    side = z * dx - x * dz;
  return (
    forward > -5 &&
    forward < type.thickness &&
    Math.abs(side) < WAVE_WIDTH / 2 &&
    y > -type.meshOffsetY &&
    y < type.heightCoef * 5 - type.meshOffsetY
  );
}
