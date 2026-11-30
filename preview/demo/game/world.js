import { GEAR, MAP } from "../config.js";
import { COURSE, near } from "../core/course.js";
import { Actors } from "../bloxd/actors.js";
import { loadBook, saveBook, updateBook } from "../../../src/bloxd/books.js";
import { CourseKit, canBuild } from "../bloxd/course-kit.js";
import { offer } from "../../../src/core/logbook.js";
import { CATEGORY, STORE, HELP, Interface, MENU } from "../bloxd/interface.js";
import { makeGuard } from "../../../src/bloxd/guard.js";
import { Regatta } from "./regatta.js";

export function createWorld(api, random = Math.random) {
  const guard = makeGuard(api),
    ui = new Interface(api, guard),
    actors = new Actors(api, guard);
  const race = new Regatta(api, guard, ui, actors, random),
    people = race.people;
  const kit = new CourseKit(api, guard, (id, msg) => ui.say(id, msg));
  let booted = false;
  function join(id) {
    if (people.has(id)) return people.get(id);
    const p = {
      id,
      name: guard.safe("nom du joueur", () => api.getEntityName(id), "Marin"),
      book: loadBook(api, guard, id),
      run: null,
      queued: false,
      talkAt: 0,
      baseSpeed: null,
      lastHud: null,
      shopOpen: false,
      stockKey: null,
    };
    people.set(id, p);
    if (race.canLand(COURSE.port)) race.move(id, COURSE.port);
    else
      ui.say(
        id,
        "Quai non préparé ou non chargé : tu gardes ton point d’apparition. Le propriétaire peut préparer la piste avec /ts construire.",
      );
    ui.say(
      id,
      "Bienvenue au port ! Ouvre la Capitainerie dans le Shop, marche sur l’or ou tape /ts jouer. /ts aide pour les règles.",
    );
    ui.point(p);
    ui.hud(p, race);
    return p;
  }
  function leave(id) {
    const p = people.get(id);
    if (!p) return;
    if (p.run)
      race.results.push({
        name: p.name,
        cause: "déconnexion",
        earned: p.run.earned,
        distance: p.run.pos.s,
        ticks: race.now - race.start,
      });
    race.outfits.disembark(p);
    if (kit.job?.owner === id) kit.job = null;
    saveBook(api, guard, p);
    ui.clear(p);
    people.delete(id);
    race.reconcile();
    if (!people.size) actors.clear();
  }
  function enter(p) {
    if (kit.job) ui.say(p.id, "Le chantier est en cours. Attends que le chenal soit prêt.");
    else race.enter(p);
  }
  function buy(id, key) {
    const p = people.get(id);
    if (!p) return { ok: false, message: "Marin absent." };
    const book = p.book.data,
      deal = offer(book, key, !!p.run);
    if (!deal.ok) return { ok: false, message: deal.reason };
    updateBook(api, guard, p, { ...book, money: book.money - deal.item.price, gear: [...book.gear, key] });
    ui.hud(p, race);
    return {
      ok: true,
      message: `Achat : ${deal.item.name} · solde ${p.book.data.money}${!p.book.writable || p.book.dirty ? " · sauvegarde indisponible" : ""}`,
    };
  }
  function command(id, raw) {
    const [prefix, verb = "aide", ...args] = String(raw).trim().toLowerCase().replace(/^\//, "").split(/\s+/);
    if (prefix !== "ts") return; // même false bloquerait les commandes natives
    const p = people.get(id);
    if (!p) return true;
    switch (verb) {
      case "jouer":
        enter(p);
        break;
      case "quitter":
        race.withdraw(p);
        break;
      case "ancre":
        race.anchor(p);
        break;
      case "boutique":
        ui.catalog(p);
        break;
      case "acheter": {
        if (args.length !== 1) ui.catalog(p);
        else ui.say(id, buy(id, args[0] === "bouée" ? "bouee" : args[0]).message);
        break;
      }
      case "carnet":
        ui.book(p);
        break;
      case "podium":
        race.standings(id);
        break;
      case "etat":
        ui.say(
          id,
          `Port : ${race.phase} · ${people.size} marin(s) · ${race.surf.fronts.length} front(s) · ${actors.all.size} PNJ gérés.` +
            (kit.job ? ` Chantier ${kit.job.index}/${kit.job.ops.length}.` : ""),
        );
        break;
      case "construire":
      case "arreter": {
        if (!guard.safe("identité du bâtisseur", () => canBuild(api, id), false)) {
          ui.say(id, "Réservé au propriétaire du monde.");
          break;
        }
        if (verb === "arreter") {
          kit.job = null;
          race.cancel();
          ui.say(id, "Activité arrêtée. Les blocs déjà posés restent en place.");
          break;
        }
        if (race.phase !== "port" || kit.job) {
          ui.say(id, "Le port doit être libre pour lancer un chantier.");
          break;
        }
        if (args.length !== 1 || args[0] !== "confirmer") {
          ui.say(
            id,
            "Attention : le kit remplace le sol, les rails et les refuges dans l’emprise du parcours. Utilise une copie VIDE, puis /ts construire confirmer.",
          );
          break;
        }
        kit.start(id);
        ui.say(id, "Chantier lancé. /ts etat pour le suivi ; /ts arreter pour interrompre.");
        break;
      }
      case "aide":
        ui.say(id, HELP);
        break;
      default:
        ui.say(id, "Commande du port inconnue. /ts aide");
    }
    return true;
  }
  return {
    race,
    actors,
    kit,
    guard,
    tick() {
      if (!booted) {
        booted = true;
        ui.menu();
        // Rechargement F8 : les joueurs déjà présents ne repassent pas forcément par onPlayerJoin.
        for (const id of guard.safe("joueurs du lobby", () => api.getPlayerIds(), [])) join(id);
      }
      race.now++;
      kit.step();
      let atPort = false;
      for (const p of people.values())
        if (!p.run) {
          atPort = true;
          break;
        }
      actors.step(race.now, atPort, () => race.canLand(COURSE.port));
      race.step();
    },
    join,
    leave,
    command,
    buy,
    chat(id, message) {
      const msg = String(message).trim();
      if (msg.startsWith("!")) {
        if (command(id, msg.slice(1))) return false;
        return;
      }
      const p = people.get(id);
      if (p) return ui.chatPrefix(p);
    },
    deleted(id) {
      race.coins.live.delete(id);
      race.outfits.live.delete(id);
    },
    shopOpen(id, open) {
      const p = people.get(id);
      if (!p) return;
      p.shopOpen = open;
      p.stockKey = null;
      if (open) ui.stock(p);
    },
    shop(id, category, key) {
      if (category === STORE && GEAR.some((g) => g.key === key)) {
        const result = buy(id, key);
        ui.receipt(id, result.message);
        return;
      }
      if (category === CATEGORY && MENU.some(([k]) => k === key)) command(id, "ts " + key);
    },
    stand(id, x, y, z) {
      const p = people.get(id),
        pad = COURSE.pad;
      if (p && x === Math.floor(pad[0]) && y === Math.floor(pad[1]) && z === Math.floor(pad[2])) enter(p);
    },
    interact(id, target) {
      const p = people.get(id);
      if (!p) return;
      if (p.run) {
        race.anchor(p, true);
        return;
      }
      const guide = actors.all.get(target);
      if (guide?.kind !== "guide" || race.now < p.talkAt) return;
      const pos = guard.safe("distance au guide", () => api.getPosition(id));
      if (!near(pos, guide.pos, 6)) return;
      p.talkAt = race.now + 30;
      if (guide.role === "pilote") enter(p);
      else ui.book(p);
    },
    death(id) {
      return race.death(people.get(id));
    },
    respawn(id) {
      const p = people.get(id);
      if (p?.run) {
        const pos = race.rescuePoint(p);
        if (pos) return pos;
      }
      if (race.canLand(COURSE.port)) return COURSE.port;
    },
    pvp(a, b) {
      if (people.get(a)?.run || people.get(b)?.run) return "preventDamage";
    },
    protectMob(id) {
      if (actors.all.has(id)) return "preventDamage";
    },
    protectBlock(x, y, z) {
      if (race.phase !== "course" && race.phase !== "depart" && !kit.job) return;
      const p = COURSE.local([x, y, z]);
      if (
        Math.abs(p.u) <= MAP.halfWidth + MAP.bankWidth + 1 &&
        p.s >= -16 &&
        p.s <= COURSE.length + 10 &&
        y >= MAP.groundY - 1 &&
        y <= MAP.start[1] + 12
      )
        return "preventChange";
    },
    save() {
      for (const p of people.values()) saveBook(api, guard, p);
    },
    close() {
      for (const p of people.values()) {
        race.outfits.disembark(p);
        saveBook(api, guard, p);
        ui.clear(p);
      }
      people.clear();
      race.reconcile();
      actors.clear();
      kit.job = null;
      booted = false;
    },
  };
}
