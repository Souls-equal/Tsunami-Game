import { MAP, RULES, TAGS, HZ } from "../config.js";
import { COURSE } from "../core/course.js";
import { grade, time } from "../core/logbook.js";

const C = { sea: "#6ee7dd", gold: "#ffd084", foam: "#dcf8ff", warn: "#ffa58d" };
const text = (str, color) => ({ str, style: { color } });
export const CATEGORY = "tsunami:port";
export const MENU = [
  ["jouer", "Homing Beacon", "Embarquer", "Prendre le prochain départ, seul ou à plusieurs."],
  ["carnet", "Book", "Carnet de bord", "Voir mes arrivées, mon grade et mon meilleur chrono."],
  ["podium", "Block of Gold", "Podium", "Lire les résultats de la marée en cours ou de la précédente."],
  ["aide", "Compass", "École de la marée", "Balises, abris et utilisation de l’ancre."],
  ["quitter", "Cedar Wood Planks", "Débarquer", "Quitter la file ou abandonner la traversée."],
];
export const HELP =
  "Marche sur l’or ou tape /ts jouer. Touche les 3 balises dans l’ordre, puis le phare. Change de couloir, monte sur les refuges ou interagis (E / toucher) pour t’ancrer 1,6 s. Deux sauvetages par course. /ts carnet · /ts podium · /ts quitter";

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
    const gate = p.run && COURSE.gates[p.run.gate];
    if (!p.run) {
      this.clearArrow(p.id, "end");
      this.arrow(p.id, "ts:cap", COURSE.pad, "Embarquement", C.gold);
    } else {
      this.arrow(p.id, "end", COURSE.finish, "Le phare · arrivée", "#1D4ED8");
      if (gate) this.arrow(p.id, "ts:cap", gate.pos, gate.name, C.gold);
      else this.clearArrow(p.id, "ts:cap");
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
      `Carnet de ${p.name} · ${grade(b.finishes)}\n${b.finishes} arrivée(s), dont ${b.clean} sans choc ni sauvetage. Record : ${b.best ? time(b.best) : "—"}.` +
        (!p.book.writable || p.book.dirty ? " (Carnet en mémoire)" : ""),
    );
  }
  hud(p, race) {
    const now = race.now,
      r = p.run,
      left = Math.max(0, Math.ceil((race.until - now) / HZ));
    let body;
    if (r) {
      const gate = COURSE.gates[r.gate],
        dist = Math.min(Math.round(COURSE.length), Math.max(0, Math.round(r.pos.s)));
      const near = race.surf.nearest(r.pos.s),
        warning = race.surf.pending;
      const alert = near
        ? `${near.plan.type.label} à ${Math.max(0, Math.round(near.s - r.pos.s))} m · ${near.plan.cue}`
        : warning
          ? `${warning.type.label} dans ${Math.max(0, Math.ceil((warning.launch - now) / HZ))} s · ${warning.cue}`
          : "Horizon dégagé";
      const anchor =
        now < r.anchorUntil
          ? "prise"
          : now < r.anchorAt
            ? `dans ${Math.ceil((r.anchorAt - now) / HZ)} s`
            : "prête · interagir";
      body = `${dist} / ${Math.round(COURSE.length)} m   ·   ${left} s\n${r.gate}/${MAP.gates.length} balises · ${gate?.name || "Le phare"}\n${r.sheltered ? "À l’abri" : "Ancre " + anchor} · ${r.rescues} sauvetage(s)\n${alert}`;
    } else if (race.phase === "depart")
      body = `Embarquement · départ dans ${left} s\n${p.queued ? "Ta place est réservée." : "/ts jouer pour embarquer."}`;
    else if (race.phase === "podium")
      body = `${race.summary()}\n${left} s avant la réouverture · ${p.queued ? "Place réservée" : "/ts jouer"}`;
    else if (race.phase === "course")
      body = `Traversée en cours · ${left} s\n${p.queued ? "Tu es sur la liste du prochain départ." : "/ts jouer : réserver la prochaine marée."}`;
    else
      body = `Port d’attache · ${grade(p.book.data.finishes)}\nPlaque d’or ou /ts jouer\n3 balises · ${RULES.rescues} sauvetages`;
    if (p.lastHud === body) return;
    this.guard.safe("panneau de bord", () => {
      this.api.setClientOption(p.id, "RightInfoText", [text("TSUNAMI RUN\n", C.sea), text(body, C.foam)]);
      p.lastHud = body;
    });
  }
}
