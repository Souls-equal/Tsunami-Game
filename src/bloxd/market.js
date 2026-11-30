import { GEAR } from "../config.js";
import { offer } from "../core/logbook.js";

export const STORE = "tsunami:echoppe";
// Comme pour les trous de Golf Rush : catalogue partagé, disponibilité par joueur.
// Un clic est une demande. Le prix vient de GEAR, jamais du payload du client.
export function market(api, guard) {
  let installed = false;
  function install() {
    if (installed || !api.createShopItem) return;
    guard.safe("catégorie équipement", () =>
      api.configureShopCategory(STORE, { customTitle: "Équipement Tsunami" }),
    );
    installed = guard.safe(
      "catalogue équipement",
      () => {
        for (const g of GEAR)
          api.createShopItem(STORE, g.key, {
            image: g.image,
            canBuy: false,
            customTitle: `${g.name} · ${g.price} d’argent`,
            description: g.effect,
            buyButtonText: `Acheter · ${g.price}`,
          });
        return true;
      },
      false,
    );
  }
  function refresh(p, opening = false) {
    if (!installed || !(opening || p.shopOpen) || !api.updateShopItemForPlayer) return;
    const b = p.book.data,
      signature = [!!p.run, b.money, ...b.gear].join("/");
    if (p.stock === signature) return;
    guard.safe("stock personnel", () => {
      for (const g of GEAR) {
        const deal = offer(b, g.key, !!p.run);
        api.updateShopItemForPlayer(p.id, STORE, g.key, {
          canBuy: deal.ok,
          buyButtonText: deal.ok ? `Acheter · ${g.price}` : deal.reason,
          description: `${g.effect} Bourse : ${b.money}`,
        });
      }
      p.stock = signature;
    });
  }
  const say = (id, msg) =>
    guard.safe("message équipement", () => api.sendMessage(id, msg, { color: "#dff8ff" }));
  function open(p) {
    install();
    refresh(p, true); // même si le Shop était déjà ouvert sur une autre catégorie
    if (
      installed &&
      api.updateShopItemForPlayer &&
      guard.safe(
        "ouverture équipement",
        () => {
          api.openShop(p.id, false, STORE);
          return true;
        },
        false,
      )
    )
      return;
    say(
      p.id,
      `Bourse : ${p.book.data.money}\n` +
        GEAR.map((g) => `${g.name} · ${g.price} — /ts acheter ${g.key}`).join("\n"),
    );
  }
  function receipt(id, msg) {
    if (
      !guard.safe(
        "ticket équipement",
        () => {
          api.sendOverShopInfo(id, msg);
          return true;
        },
        false,
      )
    )
      say(id, msg);
  }
  return {
    install,
    refresh,
    open,
    receipt,
    say,
    get installed() {
      return installed;
    },
  };
}
