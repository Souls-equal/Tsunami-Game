import { GEAR } from "../config.js";
export const emptyBook = () => ({ finishes: 0, clean: 0, best: 0, money: 0, gear: [] });
const count = (n) => (Number.isSafeInteger(n) && n >= 0 ? n : 0);
export function readBook(value) {
  if (value == null || value === "") return emptyBook();
  const data = JSON.parse(value);
  if (!data || ![1, 2].includes(data.v)) throw new Error("Version de carnet illisible");
  const finishes = count(data.finishes);
  // Même clé DB que la première édition. Une migration ne perd pas les records.
  const money = data.v === 2 ? count(data.money) : 0;
  const gear =
    data.v === 2 && Array.isArray(data.gear)
      ? GEAR.map((g) => g.key).filter((k) => data.gear.includes(k))
      : [];
  return {
    money,
    gear,
    finishes,
    clean: Math.min(finishes, count(data.clean)),
    best: finishes ? count(data.best) : 0,
  };
}
export function record(book, ticks, clean) {
  return {
    ...book,
    finishes: book.finishes + 1,
    clean: book.clean + (clean ? 1 : 0),
    best: book.best ? Math.min(book.best, ticks) : ticks,
  };
}
export function grade(finishes) {
  return finishes >= 20
    ? "Légende du phare"
    : finishes >= 8
      ? "Capitaine"
      : finishes >= 3
        ? "Pilote"
        : finishes
          ? "Matelot"
          : "Mousse";
}
export function time(ticks) {
  const tenths = Math.floor(ticks / 2);
  return (
    Math.floor(tenths / 600) +
    ":" +
    String(Math.floor(tenths / 10) % 60).padStart(2, "0") +
    "." +
    (tenths % 10)
  );
}

// Le prix et le produit viennent du catalogue local, jamais du callback d'achat.
export function offer(book, key, racing = false) {
  const item = GEAR.find((i) => i.key === key);
  if (!item) return { ok: false, reason: "Objet inconnu." };
  if (book.gear.includes(key)) return { ok: false, reason: "Déjà acquis" };
  if (racing) return { ok: false, reason: "Achat entre deux traversées" };
  if (book.money < item.price) return { ok: false, reason: `Il manque ${item.price - book.money} d’argent` };
  return { ok: true, item };
}
