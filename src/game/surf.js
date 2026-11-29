import { HZ, RULES } from "../config.js";
import { COURSE, contactTime } from "../core/course.js";
import { forecast, laneCue, seaState } from "../core/tides.js";

export class Surf {
  constructor(actors, random) {
    this.actors = actors;
    this.random = random;
    this.clear();
  }
  clear() {
    for (const f of this.fronts || []) for (const seg of f.segments) this.actors.remove(seg.id);
    this.fronts = [];
    this.pending = null;
    this.next = 0;
    this.number = 0;
    this.level = 0;
  }
  /* Une alerte décrit exactement le front à venir (pas de nouveau tirage au spawn).
   * Lancer devant le groupe, pas dans un chunk vide à 300 blocs du départ. */
  direct(now, elapsed, lead, warn, cancelWarning) {
    if (this.pending && now >= this.pending.launch) {
      const p = this.pending;
      this.pending = null;
      const s = Math.min(COURSE.length + 8, lead + RULES.horizon);
      const segments = [];
      for (const lane of p.lanes) {
        const id = this.actors.wave(s, lane, p.type, now);
        if (id != null) segments.push({ id, lane });
      }
      if (segments.length) this.fronts.push({ plan: p, segments, born: now, origin: s, s, hit: new Set() });
      else cancelWarning();
      this.next = now + p.interval - p.warning;
    }
    if (this.pending || now < this.next || this.fronts.length >= RULES.maxFronts) return;
    this.level = Math.max(this.level, seaState(lead / COURSE.length, elapsed));
    const p = forecast(++this.number, this.level, this.random);
    this.pending = { ...p, launch: now + p.warning };
    warn(p);
  }
  advance(now, samples, tail, onHit) {
    const keep = [];
    for (const f of this.fronts) {
      const prev = f.s;
      f.s = f.origin - ((now - f.born) * f.plan.speed) / HZ;
      if (prev < -8 || prev < tail - 12) {
        for (const seg of f.segments) this.actors.remove(seg.id);
        continue;
      }
      f.segments = f.segments.filter((seg) => this.actors.all.has(seg.id));
      if (f.segments.length !== f.plan.lanes.length && f.segments.length) {
        const lanes = f.segments.map((seg) => seg.lane);
        f.plan = { ...f.plan, lanes, cue: laneCue(lanes) };
      }
      for (const seg of f.segments) {
        if (!this.actors.move(seg.id, COURSE.at(f.s, seg.lane, COURSE.map.groundY))) continue;
        for (const q of samples) {
          if (!q.player.run || q.player.run !== q.run || f.hit.has(q.player.id)) continue;
          const t = contactTime(q.prev, q.pos, prev, f.s, seg.lane, f.plan.type);
          if (t === null) continue;
          const at = {
            s: q.prev.s + t * (q.pos.s - q.prev.s),
            u: q.prev.u + t * (q.pos.u - q.prev.u),
            y: q.prev.y + t * (q.pos.y - q.prev.y),
          };
          f.hit.add(q.player.id); // partagé entre les deux moitiés ; pas de dégâts en boucle
          onHit(q, f.plan, at);
        }
      }
      if (f.segments.length) keep.push(f);
    }
    this.fronts = keep;
  }
  nearest(s) {
    let best = null;
    for (const f of this.fronts) if (f.s >= s - 4 && (!best || f.s < best.s)) best = f;
    return best;
  }
}
