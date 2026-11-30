import { GEAR, RULES, TAGS, HZ } from "../config.js";
import { COURSE } from "../core/course.js";
import { grade, time, offer } from "../../../src/core/logbook.js";

const C = { sea: "#6ee7dd", gold: "#ffd084", foam: "#dcf8ff", warn: "#ffa58d" };
const text = (str, color) => ({ str, style: { color } });
export const CATEGORY = "tsunami:port";
export const STORE = "tsunami:echoppe";
export const MENU = [
  ["jouer", "Homing Beacon", "Embarquer", "Prendre le prochain départ, seul ou à plusieurs."],
  ["carnet", "Book", "Carnet de bord", "Voir mes arrivées, mon grade et mon meilleur chrono."],
  ["podium", "Block of Gold", "Podium", "Lire les résultats de la marée en cours ou de la précédente."],
  ["aide", "Compass", "École de la marée", "Rochers, berges, pièces et équipements."],
  ["quitter", "Cedar Wood Planks", "Débarquer", "Quitter la file ou abandonner la traversée."],
];
export const HELP =
  "Atteins le phare, sans étape imposée. Grimpe sur les rochers, cache-toi derrière eux ou emprunte les berges. Les pièces valent 1, 3 ou 5 d’argent. Au port : Shop → Échoppe ou /ts boutique. /ts jouer · /ts carnet · /ts quitter";

export class Interface {
  constructor(api, guard) {
    this.api = api;
    this.guard = guard;
  }
  menu() {
    if (typeof this.api.createShopItem !== "function") return;
    this.guard.safe("catégorie du port", () =>
      this.api.configureShopCategory(CATEGORY, {
        customTitle: "Tsunami · Capitainerie",
        description: "Traversées du phare",
      }),
    );
    MENU.forEach(([key, image, title, description], i) =>
      this.guard.safe("bouton du port", () =>
        this.api.createShopItem(CATEGORY, key, {
          image,
          cost: 0,
          customTitle: title,
          description,
          buyButtonText: title,
          sortPriority: 10 - i,
        }),
      ),
    );
    this.guard.safe("catégorie de l’échoppe", () =>
      this.api.configureShopCategory(STORE, {
        customTitle: "Échoppe du port",
        description: "Achats permanents avec l’argent du parcours. Équipement automatique.",
      }),
    );
    for (const g of GEAR)
      this.guard.safe("article de l’échoppe", () =>
        this.api.createShopItem(STORE, g.key, {
          image: g.image,
          cost: 0,
          customTitle: `${g.name} · ${g.price} d’argent`,
          description: g.effect,
          buyButtonText: `Acheter · ${g.price}`,
        }),
      ); // Bouton sans devise native : une seule transaction, dans le carnet.
  }
  stock(p) {
    if (!p.shopOpen || !this.api.updateShopItemForPlayer) return;
    const b = p.book.data,
      sig = [!!p.run, b.money, ...b.gear].join("|");
    if (sig === p.stockKey) return;
    this.guard.safe("étal personnel", () => {
      for (const g of GEAR) {
        const deal = offer(b, g.key, !!p.run);
        this.api.updateShopItemForPlayer(p.id, STORE, g.key, {
          canBuy: deal.ok,
          buyButtonText: deal.ok ? `Acheter · ${g.price}` : deal.reason,
          description: `${g.effect} Bourse : ${b.money}.`,
        });
      }
      p.stockKey = sig;
    });
  }
  receipt(id, message) {
    if (
      !this.guard.safe(
        "ticket de caisse",
        () => {
          this.api.sendOverShopInfo(id, message);
          return true;
        },
        false,
      )
    )
      this.say(id, message);
  }
  catalog(p) {
    this.say(
      p.id,
      `Échoppe · ${p.book.data.money} d’argent\n` +
        GEAR.map(
          (g) =>
            `${g.name} : ${g.price} · ${p.book.data.gear.includes(g.key) ? "acquis" : "/ts acheter " + g.key} · ${g.effect}`,
        ).join("\n"),
    );
  }
  say(id, message) {
    this.guard.safe("message privé", () => this.api.sendMessage(id, message, { color: C.foam }));
  }
  flash(id, message, alert = false) {
    this.guard.safe("signal visuel", () =>
      this.api.sendFlyingMiddleMessage(id, [text(message, alert ? C.warn : C.gold)], 0, 1800),
    );
  }
  sound(id, name) {
    this.guard.safe("son", () => this.api.playSound(id, name, 0.55, 1));
  }
  arrow(id, key, pos, label, color) {
    this.guard.safe("flèche", () => this.api.setDirectionArrow(id, key, pos, label, true, { color }));
  }
  clearArrow(id, key) {
    this.guard.safe("retrait flèche", () => this.api.clearDirectionArrow(id, key));
  }
  point(p) {
    if (!p.run) {
      this.clearArrow(p.id, "end");
      this.arrow(p.id, "ts:cap", COURSE.pad, "Embarquement", C.gold);
    } else {
      this.arrow(p.id, "end", COURSE.finish, "Arrivée · toute la largeur", "#1D4ED8");
      this.clearArrow(p.id, "ts:cap");
    }
  }
  clear(p) {
    this.clearArrow(p.id, "end");
    this.clearArrow(p.id, "ts:cap");
    this.guard.safe("effacement du HUD", () => this.api.setClientOption(p.id, "RightInfoText", ""));
  }
  chatPrefix(p) {
    const n = p.book.data.finishes;
    const tag = TAGS.get(p.name) || { label: n ? grade(n) : "Player", color: n ? C.sea : "#66aaff" };
    return [text("[" + tag.label + "] ", tag.color)]; // préfixe natif : respecte canaux, mute et signalement
  }
  book(p) {
    const b = p.book.data;
    this.say(
      p.id,
      `Carnet de ${p.name} · ${grade(b.finishes)}\n${b.finishes} arrivée(s), dont ${b.clean} sans choc ni sauvetage. Record : ${b.best ? time(b.best) : "—"}.\nBourse : ${b.money} · Équipement : ${
        GEAR.filter((g) => b.gear.includes(g.key))
          .map((g) => g.name)
          .join(", ") || "aucun"
      }.` + (!p.book.writable || p.book.dirty ? " (Carnet en mémoire)" : ""),
    );
  }
  hud(p, race) {
    const now = race.now,
      r = p.run,
      left = Math.max(0, Math.ceil((race.until - now) / HZ));
    this.stock(p);
    let body;
    if (r) {
      const dist = Math.min(Math.round(COURSE.length), Math.max(0, Math.round(r.pos.s)));
      const near = race.surf.nearest(r.pos.s),
        warning = race.surf.pending;
      const alert = near
        ? `${near.plan.type.label} à ${Math.max(0, Math.round(near.s - r.pos.s))} m · ${near.plan.cue}`
        : warning
          ? `${warning.type.label} dans ${Math.max(0, Math.ceil((warning.launch - now) / HZ))} s · ${warning.cue}`
          : "Horizon dégagé";
      const anchor = !p.book.data.gear.includes("ancre")
        ? "non acquise"
        : now < r.anchorUntil
          ? "prise"
          : now < r.anchorAt
            ? `dans ${Math.ceil((r.anchorAt - now) / HZ)} s`
            : "prête · interagir";
      body = `${dist} / ${Math.round(COURSE.length)} m · ${left} s\n${r.shelter ? r.shelter + " · " : ""}${alert}\nAncre ${anchor}${r.boardOn ? " · planche" : ""}${r.buoyReady ? " · bouée prête" : ""}\n+${r.earned} cette course · ${r.rescues} sauvetage(s)`;
    } else if (race.phase === "depart")
      body = `Embarquement · départ dans ${left} s\n${p.queued ? "Ta place est réservée." : "/ts jouer pour embarquer."}`;
    else if (race.phase === "podium")
      body = `${race.summary()}\n${left} s avant la réouverture · ${p.queued ? "Place réservée" : "/ts jouer"}`;
    else if (race.phase === "course")
      body = `Traversée en cours · ${left} s\n${p.queued ? "Tu es sur la liste du prochain départ." : "/ts jouer : réserver la prochaine marée."}`;
    else
      body = `Port d’attache · ${grade(p.book.data.finishes)}\nPlaque d’or ou /ts jouer\nRochers et berges · ${RULES.rescues} sauvetages`;
    body += `\nBourse : ${p.book.data.money} · /ts boutique`;
    if (p.lastHud === body) return;
    this.guard.safe("panneau de bord", () => {
      this.api.setClientOption(p.id, "RightInfoText", [text("TSUNAMI RUN\n", C.sea), text(body, C.foam)]);
      p.lastHud = body;
    });
  }
}
