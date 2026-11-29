export const emptyBook = () => ({ finishes: 0, clean: 0, best: 0 });
const count = (n) => (Number.isSafeInteger(n) && n >= 0 ? n : 0);
export function readBook(value) {
  if (value == null || value === "") return emptyBook();
  const data = JSON.parse(value);
  if (!data || data.v !== 1) throw new Error("Version de carnet illisible");
  const finishes = count(data.finishes);
  return { finishes, clean: Math.min(finishes, count(data.clean)), best: finishes ? count(data.best) : 0 };
}
export function record(book, ticks, clean) {
  return {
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
