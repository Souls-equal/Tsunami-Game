import { HZ, MAP, RULES } from "../config.js";
import { COURSE, crossedFinish, overboard, onBank, inRockWake, stone } from "../core/course.js";
import { time } from "../../../src/core/logbook.js";
import { win, updateBook } from "../../../src/bloxd/books.js";
import { Outfits } from "../../../src/bloxd/outfits.js";
import { CoinField } from "../bloxd/coins.js";
import { Surf } from "./surf.js";

/* Une seule traversée pour le lobby. Un joueur a une réservation OU une course,
 * jamais deux courses. Les résultats conservent des noms, pas des entités. */
export class Regatta {
  constructor(api, guard, ui, actors, random) {
    this.api = api;
    this.guard = guard;
    this.ui = ui;
    this.surf = new Surf(actors, random);
    this.coins = new CoinField(api, guard);
    this.outfits = new Outfits(api, guard);
    this.people = new Map();
    this.now = 0;
    this.phase = "port";
    this.until = 0;
    this.start = 0;
    this.results = [];
  }
  hasQueue() {
    for (const p of this.people.values()) if (p.queued) return true;
    return false;
  }
  hasRunners() {
    for (const p of this.people.values()) if (p.run) return true;
    return false;
  }
  canLand(pos) {
    const [x, y, z] = pos.map(Math.floor);
    // Un chunk non chargé est déclaré solide jusque dans la tête : on
    // conserve alors le spawn natif plutôt que de téléporter dans le vide.
    return this.guard.safe(
      "vérification du quai",
      () =>
        this.api.getBlockSolidity(x, y - 1, z) &&
        !this.api.getBlockSolidity(x, y, z) &&
        !this.api.getBlockSolidity(x, y + 1, z),
      false,
    );
  }
  move(id, pos) {
    this.guard.safe("arrêt de l’élan", () => this.api.setVelocity(id, 0, 0, 0));
    return this.guard.safe(
      "téléportation",
      () => {
        this.api.setPosition(id, pos);
        return true;
      },
      false,
    );
  }
  heal(id) {
    this.guard.safe("rétablissement", () => {
      if (this.api.getHealth(id) != null) this.api.setHealth(id, this.api.getClientOption(id, "maxHealth"));
    });
  }
  countdown() {
    this.phase = "depart";
    this.until = this.now + RULES.countdown;
  }
  enter(p) {
    if (p.run || p.queued) return;
    p.queued = true;
    if (this.phase === "port") this.countdown();
    this.ui.say(
      p.id,
      this.phase === "depart"
        ? "Place réservée. Prépare-toi sur le quai !"
        : "Place réservée pour la prochaine marée.",
    );
    this.ui.hud(p, this);
  }
  begin() {
    if (!this.canLand(MAP.start) || !this.canLand(COURSE.port)) {
      this.phase = "port";
      for (const p of this.people.values())
        if (p.queued) {
          p.queued = false;
          this.ui.say(
            p.id,
            "Départ annulé : le quai et le départ doivent être chargés, sur sol solide avec deux blocs libres au-dessus.",
          );
          this.ui.hud(p, this);
        }
      return;
    }
    this.results = [];
    this.phase = "course";
    this.coins.begin();
    this.start = this.now;
    this.until = this.now + RULES.raceLimit;
    for (const p of this.people.values()) {
      if (!p.queued) continue;
      p.queued = false;
      if (!this.move(p.id, MAP.start)) {
        this.ui.say(p.id, "Départ impossible : embarque à nouveau.");
        continue;
      }
      this.heal(p.id);
      p.run = {
        refuge: MAP.start,
        collected: new Set(),
        earned: 0,
        buoyReady: p.book.data.gear.includes("bouee"),
        boardOn: false,
        pos: COURSE.local(MAP.start),
        rescues: RULES.rescues,
        hits: 0,
        saved: 0,
        immuneUntil: this.now + HZ,
        anchorUntil: 0,
        anchorAt: 0,
        shelter: "",
      };
      this.outfits.embark(p);
      this.ui.point(p);
      this.ui.flash(p.id, "Au large ! Cap sur le phare.");
      this.ui.sound(p.id, "doorbell");
      this.ui.hud(p, this);
    }
  }
  anchor(p, silent = false) {
    const r = p.run;
    if (!r) {
      if (!silent) this.ui.say(p.id, "L’ancre s’utilise pendant la traversée.");
      return false;
    }
    if (!p.book.data.gear.includes("ancre")) {
      if (!silent) this.ui.say(p.id, "L’ancre s’achète à l’Échoppe du port.");
      return false;
    }
    if (this.now < r.anchorAt) {
      if (!silent) this.ui.say(p.id, `Ancre en recharge · ${Math.ceil((r.anchorAt - this.now) / HZ)} s.`);
      return false;
    }
    r.anchorUntil = this.now + RULES.anchorDuration;
    r.anchorAt = this.now + RULES.anchorCooldown;
    this.ui.flash(p.id, "Ancre prise !");
    this.ui.hud(p, this);
    return true;
  }
  rescuePoint(p) {
    if (this.canLand(p.run.refuge)) return p.run.refuge;
    return this.canLand(MAP.start) ? MAP.start : null;
  }
  finish(p, cause) {
    const r = p.run;
    if (!r) return;
    this.outfits.disembark(p);
    p.run = null; // d'abord : une arrivée, un seul résultat et une seule écriture DB
    const ticks = this.now - this.start;
    if (!cause) {
      const recordBefore = p.book.data.best,
        clean = !r.hits && !r.saved;
      win(this.api, this.guard, p, ticks, clean);
      const place = 1 + this.results.filter((row) => !row.cause).length;
      this.ui.say(
        p.id,
        `Phare atteint ! Nº ${place} · ${time(ticks)}${clean ? " · traversée sans faute" : ""}${!recordBefore || ticks < recordBefore ? " · record personnel !" : ""}`,
      );
      this.ui.sound(p.id, "exp_levelup");
    } else this.ui.say(p.id, "Fin de traversée : " + cause + ".");
    this.results.push({
      name: p.name,
      ticks,
      cause,
      earned: r.earned,
      distance: cause ? r.pos.s : COURSE.length,
    });
    if (this.canLand(COURSE.port)) this.move(p.id, COURSE.port);
    this.ui.point(p);
    this.ui.hud(p, this);
  }
  rescue(p, reason) {
    const r = p.run;
    if (!r) return;
    this.heal(p.id);
    if (r.rescues === 0) {
      this.finish(p, "sauvetages épuisés");
      return;
    }
    const pos = this.rescuePoint(p);
    if (!pos || !this.move(p.id, pos)) {
      this.finish(p, "sauvetage impossible");
      return;
    }
    r.rescues--;
    r.saved++;
    r.pos = COURSE.local(pos);
    r.shelter = "";
    r.immuneUntil = this.now + RULES.rescueShield;
    this.ui.flash(p.id, `Repêché · ${reason} · reste ${r.rescues}`, true);
    this.ui.hud(p, this);
  }
  death(p) {
    if (!p?.run) return;
    // Certains moteurs signalent deux coups mortels pendant le même sauvetage.
    if (this.now < p.run.immuneUntil) this.heal(p.id);
    else this.rescue(p, "K.-O.");
    return "preventDeath";
  }
  sample(p) {
    const r = p.run,
      pos = this.guard.safe("position du coureur", () => this.api.getPosition(p.id));
    if (!Array.isArray(pos) || pos.length < 3 || !pos.every(Number.isFinite)) return null;
    const q = COURSE.local(pos),
      prev = r.pos;
    if (overboard(q)) {
      this.rescue(p, "hors du chenal");
      return null;
    }
    if (crossedFinish(q)) {
      this.finish(p);
      return null;
    }
    const floor = Math.round(q.y),
      onFloor = Math.abs(q.y - floor) < 0.08;
    const bank = onBank(q);
    r.shelter = bank ? "Berge · hors des vagues" : "";
    if (onFloor && (bank || floor > MAP.start[1])) {
      const x = Math.floor(pos[0]),
        z = Math.floor(pos[2]);
      // Lire la vraie carte à l'entrée d'une case, pas les coordonnées théoriques
      // du kit. Un rocher personnel peut lui aussi servir de point de repêchage.
      if (x !== r.floorX || z !== r.floorZ || floor !== r.floorY || bank !== r.bankFooting) {
        r.floorX = x;
        r.floorZ = z;
        r.floorY = floor;
        r.footing = this.guard.safe(
          "sol de refuge",
          () =>
            bank ? this.api.getBlockSolidity(x, floor - 1, z) : stone.has(this.api.getBlock(x, floor - 1, z)),
          false,
        );
        // Deux positions d'une même case peuvent se trouver de part et d'autre
        // d'une limite oblique. Ne pas confondre bois et pierre.
        r.bankFooting = bank;
      }
      if (r.footing) {
        r.refuge = [pos[0], floor, pos[2]];
        if (!bank) r.shelter = `Rocher · +${floor - MAP.start[1]} m`;
      }
    }
    const amount = this.coins.collect(p, pos);
    if (amount) {
      r.earned += amount;
      updateBook(this.api, this.guard, p, {
        ...p.book.data,
        money: Math.min(Number.MAX_SAFE_INTEGER, p.book.data.money + amount),
      });
      this.ui.flash(p.id, `+${amount} d’argent · bourse ${p.book.data.money}`);
      this.ui.sound(p.id, "exp_levelup");
    }
    r.pos = q;
    return { player: p, run: r, pos: q, prev };
  }
  impact({ player: p, run: r }, plan, at) {
    if (onBank(at) || this.now < r.immuneUntil) return;
    if (
      this.guard.safe(
        "abri rocheux",
        () => inRockWake(at, plan.type, (x, y, z) => this.api.getBlock(x, y, z)),
        false,
      )
    ) {
      this.ui.flash(p.id, "Le rocher brise la vague.");
      return;
    }
    if (this.now < r.anchorUntil) {
      this.ui.flash(p.id, "La vague passe sur l’ancre.");
      return;
    }
    if (r.buoyReady) {
      r.buoyReady = false;
      this.outfits.detach(p, "bouee");
      this.ui.flash(p.id, "La bouée absorbe le choc !");
      return;
    }
    r.hits++;
    this.guard.safe("impulsion", () =>
      this.api.applyImpulse(p.id, -COURSE.ux * RULES.push, RULES.lift, -COURSE.uz * RULES.push),
    );
    this.guard.safe("dégâts de la vague", () => {
      if (this.api.getHealth(p.id) != null)
        this.api.applyHealthChange(p.id, -Math.round(RULES.baseDamage * plan.type.damageCoef));
    });
    this.ui.sound(p.id, "splash1");
  }
  summary() {
    const winner = this.results.find((row) => !row.cause);
    return winner ? `1 · ${winner.name} · ${time(winner.ticks)}` : "Aucune arrivée classée";
  }
  standings(id) {
    const rows = this.results
      .filter((r) => !r.cause)
      .slice(0, 5)
      .map((r, i) => `${i + 1}. ${r.name} · ${time(r.ticks)}`);
    const dnfs = this.results.filter((r) => r.cause).length;
    this.ui.say(
      id,
      `Podium de la marée\n${rows.join("\n") || "Aucune arrivée classée."}${dnfs ? "\nNon classés : " + dnfs : ""}`,
    );
  }
  clearSea() {
    this.surf.clear();
    this.coins.clear();
  }
  end() {
    this.clearSea();
    this.phase = "podium";
    this.until = this.now + RULES.podium;
    for (const p of this.people.values()) {
      this.ui.say(p.id, "Pavillon baissé · " + this.summary());
      this.ui.hud(p, this);
    }
  }
  cancel() {
    for (const p of this.people.values()) {
      p.queued = false;
      if (p.run) this.finish(p, "traversée annulée");
    }
    this.clearSea();
    this.phase = "port";
    this.until = this.now;
    for (const p of this.people.values()) this.ui.hud(p, this);
  }
  withdraw(p) {
    p.queued = false;
    if (p.run) this.finish(p, "abandon");
    else this.ui.say(p.id, "Tu es à quai, hors de la file.");
    this.reconcile();
    this.ui.hud(p, this);
  }
  reconcile() {
    if (!this.people.size) {
      this.clearSea();
      this.phase = "port";
      this.results = [];
      this.until = this.now;
    } else if (this.phase === "depart" && !this.hasQueue()) this.phase = "port";
    else if (this.phase === "course" && !this.hasRunners()) this.end();
  }
  step() {
    if (this.phase === "depart" && this.now >= this.until) this.begin();
    if (this.phase === "podium" && this.now >= this.until) {
      this.phase = "port";
      if (this.hasQueue()) this.countdown();
    }
    if (this.phase === "course") {
      this.coins.step(this.now, this.people);
      if (this.now >= this.until) {
        for (const p of this.people.values()) if (p.run) this.finish(p, "temps écoulé");
      } else if (this.now % RULES.sample === 0) {
        const samples = [];
        let lead = 0,
          tail = Infinity;
        for (const p of this.people.values())
          if (p.run) {
            const q = this.sample(p);
            if (q) {
              samples.push(q);
              lead = Math.max(lead, q.pos.s);
              tail = Math.min(tail, q.pos.s, q.prev.s);
            }
          }
        if (samples.length) {
          this.surf.direct(
            this.now,
            this.now - this.start,
            lead,
            (plan) => {
              for (const q of samples) this.ui.flash(q.player.id, `${plan.type.label} ! ${plan.cue}`, true);
            },
            () => {
              for (const q of samples) this.ui.flash(q.player.id, "Alerte levée : la vague s’est dissipée.");
            },
          );
        }
        // Même sans position exploitable ce tick, les visuels avancent et expirent.
        this.surf.advance(this.now, samples, samples.length ? tail : -Infinity, (q, plan, at) =>
          this.impact(q, plan, at),
        );
      }
      this.reconcile();
    }
    if (this.now % RULES.hudPeriod === 0)
      for (const p of this.people.values()) {
        if (!p.run) this.outfits.restore(p);
        this.ui.hud(p, this);
      }
  }
}
