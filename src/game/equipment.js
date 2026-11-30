import { GEAR, RULES } from "../config.js";
import { offer } from "../core/logbook.js";
import { loadBook, saveBook, updateBook } from "../bloxd/books.js";
import { Outfits } from "../bloxd/outfits.js";
import { MapCoins } from "../bloxd/map-coins.js";
import { market, STORE } from "../bloxd/market.js";

// Extension sans automate de manche. Seul le départ/la sortie DE LA MAP décide
// quand activer les objets. Un joueur non inscrit subit toujours les vagues normales.
export function equipment(api, guard, clock, chunks) {
  const people = new Map(),
    coins = new MapCoins(api, guard, chunks),
    outfits = new Outfits(api, guard),
    shop = market(api, guard);
  let active = 0;
  function player(id) {
    if (people.has(id)) return people.get(id);
    if (!guard.safe("joueur présent", () => api.playerIsInGame(id), false)) return null;
    const p = {
      id,
      book: loadBook(api, guard, id),
      baseSpeed: null,
      run: null,
      shopOpen: false,
      stock: null,
    };
    people.set(id, p);
    return p;
  }
  function begin(id) {
    const p = player(id);
    if (!p || p.run) return false;
    p.run = {
      collected: new Set(),
      buoyReady: p.book.data.gear.includes("bouee"),
      savedFront: null,
      anchorAt: 0,
      anchorUntil: 0,
    };
    active++;
    outfits.embark(p);
    shop.refresh(p);
    return true;
  }
  function end(id) {
    const p = people.get(id);
    if (!p?.run) return false;
    coins.resetViewer(p);
    outfits.disembark(p);
    p.run = null;
    if (--active === 0) coins.clearMeshes();
    shop.refresh(p);
    return true;
  }
  function leave(id) {
    const p = people.get(id);
    if (!p) return;
    p.shopOpen = false;
    end(id);
    outfits.restore(p);
    saveBook(api, guard, p);
    people.delete(id);
  }
  function buy(id, key) {
    const p = player(id);
    if (!p) return "Marin absent.";
    const b = p.book.data,
      deal = offer(b, key, !!p.run);
    if (!deal.ok) return deal.reason;
    updateBook(api, guard, p, { ...b, money: b.money - deal.item.price, gear: [...b.gear, key] });
    shop.refresh(p);
    return `${deal.item.name} acquise · solde ${p.book.data.money}${p.book.dirty ? " (en mémoire)" : ""}`;
  }
  function open(id) {
    const p = player(id);
    if (p) shop.open(p);
  }
  function anchor(id) {
    const p = people.get(id),
      r = p?.run;
    if (!r || !p.book.data.gear.includes("ancre") || clock.now < r.anchorAt) return false;
    r.anchorUntil = clock.now + RULES.anchorDuration;
    r.anchorAt = clock.now + RULES.anchorCooldown;
    shop.say(id, "Ancre prise.");
    return true;
  }
  function shield(id, front, now) {
    const p = people.get(id),
      r = p?.run;
    if (!r) return false;
    if (now < r.anchorUntil || (r.savedFront !== null && front === r.savedFront)) return true;
    if (!r.buoyReady) return false;
    r.buoyReady = false;
    r.savedFront = front;
    outfits.detach(p, "bouee");
    shop.say(id, "La bouée absorbe cette vague.");
    return true;
  }
  function step(now, samples) {
    if (active)
      coins.step(now, people, samples, (p, value) => {
        updateBook(api, guard, p, {
          ...p.book.data,
          money: Math.min(Number.MAX_SAFE_INTEGER, p.book.data.money + value),
        });
        shop.say(p.id, `+${value} · bourse ${p.book.data.money}`);
        shop.refresh(p);
      });
    if (now % 20 === 0) for (const p of people.values()) if (!p.run) outfits.restore(p);
  }
  return {
    // Seules ces opérations sont publiées pour les blocs, pas de commande « crédit ».
    blocks: { begin, end, coin: (pos, value) => coins.register(pos, value), shop: open },
    anchor,
    shield,
    step,
    leave,
    command(id, raw) {
      if (!people.has(id)) return; // seuls les blocs du monde peuvent activer l’extension pour ce joueur
      const [prefix, verb, ...args] = String(raw).trim().toLowerCase().replace(/^\//, "").split(/\s+/);
      if (prefix !== "ts") return;
      if (verb === "boutique") open(id);
      else if (verb === "acheter" && args.length === 1)
        shop.say(id, buy(id, args[0] === "bouée" ? "bouee" : args[0]));
      else if (verb === "ancre") anchor(id);
      else return; // ne pas avaler une commande du lobby
      return true;
    },
    toggleShop(id, open) {
      if (!shop.installed) return;
      const p = people.get(id);
      if (!p) return;
      p.shopOpen = open;
      if (open) shop.refresh(p);
      else p.stock = null;
    },
    bought(id, category, key) {
      if (people.has(id) && category === STORE && GEAR.some((g) => g.key === key))
        shop.receipt(id, buy(id, key));
    },
    deleted(id) {
      coins.forget(id);
      outfits.live.delete(id);
    },
    save() {
      for (const p of people.values()) saveBook(api, guard, p);
    },
    close() {
      for (const id of people.keys()) leave(id);
      coins.clearMeshes();
      coins.sites.clear();
    },
  };
}
