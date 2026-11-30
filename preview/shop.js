import { GEAR } from "./demo/config.js";
import { offer } from "../src/core/logbook.js";

// Pictogrammes du comptoir, dessinés dans la palette de la borne.
const gearArt = {
  bouee:
    '<path fill="#e27d52" fill-rule="evenodd" d="M9 3h14v3h5v5h2v10h-3v5h-5v3H9v-3H5v-5H2V11h3V6h4zm2 7v3H9v6h3v3h8v-3h3v-6h-3v-3z"/><path fill="#ffdfaf" d="M10 3h7v7h-6zM23 13h7v7h-7zM9 22h7v7h-6zM2 11h7v6H2z"/>',
  ancre:
    '<path fill="#a3c6d6" fill-rule="evenodd" d="M13 2h6v2h2v5h-3v4h6v3h-6v9h3v-2h3v-5h5v7h-3v2h-4v2h-4v2h-4v-2h-4v-2H6v-3H3v-6h5v5h3v2h3v-9H8v-3h6V9h-3V4h2zm2 3v2h3V5z"/>',
  planche:
    '<path fill="#429b9a" d="M25 2h6v8h-2v5h-4v4h-3v3h-4v4h-5v3H4v-6h3v-6h4v-4h3v-3h4V6h4V3h3z"/><path fill="#ffcc85" d="M25 3h4v6h-3v5h-4v4h-4v4h-5v3H7v-3h3v-5h4v-4h4V9h4V6h3z"/><path fill="#d98558" d="M23 6h3v4h-4v4h-4v4h-4v4h-4v-3h3v-4h4v-4h4V7h2z"/>',
};
export function shopCounter(sim, sound, clearKeys) {
  const $ = (id) => document.getElementById(id),
    shop = $("shop");
  $("wares").innerHTML = GEAR.map(
    (g) =>
      `<article class="ware"><div class="gear-art"><svg viewBox="0 0 32 32" aria-hidden="true">${gearArt[g.key]}</svg></div><div class="ware-copy"><h3>${g.name}</h3><p>${g.effect}</p></div><button data-buy="${g.key}"></button></article>`,
  ).join("");
  let stockSignature = "";
  function updateWallet() {
    const b = sim.p.book.data,
      signature = [b.money, ...b.gear, !!sim.p.run].join("/");
    if (stockSignature === signature) return;
    stockSignature = signature;
    document.querySelectorAll("[data-wallet]").forEach((el) => (el.textContent = b.money));
    document
      .querySelector(".wallet-button")
      .setAttribute("aria-label", `Échoppe du port · bourse : ${b.money} d’argent`);
    $("anchor-hint").hidden = !b.gear.includes("ancre");
    for (const g of GEAR) {
      const btn = shop.querySelector(`[data-buy="${g.key}"]`),
        info = offer(b, g.key, !!sim.p.run),
        owned = b.gear.includes(g.key);
      btn.disabled = !info.ok;
      btn.textContent = owned ? "✓ À bord" : `◈ ${g.price} · Acheter`;
      btn.title = info.ok ? `Acheter ${g.name}` : info.reason;
      btn.classList.toggle("owned", owned);
      btn.setAttribute(
        "aria-label",
        `${g.name} · ${g.price} d’argent · ${info.ok ? "Acheter" : info.reason}`,
      );
    }
  }
  for (const btn of shop.querySelectorAll("[data-buy]"))
    btn.onclick = () => {
      const receipt = sim.buy(btn.dataset.buy);
      $("shop-feedback").textContent = receipt.message;
      updateWallet();
      if (receipt.ok) sound("exp_levelup");
    };
  for (const btn of document.querySelectorAll("[data-shop]"))
    btn.onclick = () => {
      clearKeys();
      updateWallet();
      $("shop-feedback").textContent =
        !sim.p.book.writable || sim.p.book.dirty
          ? "Sauvegarde indisponible : la bourse reste en mémoire dans cet onglet."
          : sim.p.run
            ? "Consulte le catalogue. Les achats se font à quai."
            : "Paiement avec les pièces ramassées dans le canal.";
      shop.showModal();
    };
  $("close-shop").onclick = () => shop.close();
  updateWallet();
  return updateWallet;
}
