import { WAVE_TYPES, WAVE_WIDTH } from "../config.js";
import { isPos } from "../core/wave.js";

// Un chunk Bloxd est un cube, pas une colonne : -4 et +1 sont sur deux étages.
const SIZE = 32,
  LIMIT = 1024,
  PER_LANE = 4,
  REFRESH = 20;
const WAIT_LIMIT = 32,
  WAIT_TICKS = 120;
const SIDE = Math.ceil(Math.hypot(WAVE_WIDTH / 2, 5));
const CREST = Math.ceil(Math.max(...WAVE_TYPES.map((t) => 5 * t.heightCoef - t.meshOffsetY)));
const safePos = (p) => isPos(p) && p.every((n) => Number.isSafeInteger(Math.floor(n)));
const cell = (n) => Math.floor(n / SIZE);
const key = (x, y, z) => `${x},${y},${z}`;
const probe = (x, y, z) => ({
  key: key(x, y, z),
  pos: [x * SIZE, y * SIZE, z * SIZE],
  last: -Infinity,
  loaded: false,
});
const FAILED = "Mob didn't spawn";

export function mapChunks(api, guard, clock) {
  const cells = new Map(),
    ring = [],
    routes = new Set(),
    pending = [],
    reads = new Map();
  let cursor = 0,
    frame = -1,
    urgent = 0,
    waveEpoch = 0,
    closed = false;
  function entry(pos) {
    if (!safePos(pos)) return null;
    const [x, y, z] = pos.map(cell);
    return cells.get(key(x, y, z)) ?? probe(x, y, z);
  }
  function remember(e) {
    cells.set(e.key, e);
    ring.push(e);
  }
  function pin(pos) {
    const e = entry(pos);
    if (!e || closed) return false;
    if (cells.has(e.key)) return true;
    if (cells.size >= LIMIT) {
      guard.report("limite de chunks", "registre de maintien plein");
      return false;
    }
    remember(e);
    return true;
  }
  // Enregistrement atomique et borné, même pour deux coins inversés ou absurdes.
  // Les boucles parcourent des CHUNKS ; ne jamais lire tous les blocs d'un volume.
  function addBox(a, b, fresh) {
    if (!safePos(a) || !safePos(b)) return false;
    const lo = a.map((v, i) => cell(Math.min(v, b[i]))),
      hi = a.map((v, i) => cell(Math.max(v, b[i])));
    if ((hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) > LIMIT) return false;
    for (let x = lo[0]; x <= hi[0]; x++)
      for (let y = lo[1]; y <= hi[1]; y++)
        for (let z = lo[2]; z <= hi[2]; z++) {
          const k = key(x, y, z);
          if (cells.has(k) || fresh.has(k)) continue;
          if (cells.size + fresh.size >= LIMIT) return false;
          fresh.set(k, probe(x, y, z));
        }
    return true;
  }
  function keepArea(a, b) {
    const fresh = new Map();
    if (closed || !addBox(a, b, fresh)) return false;
    for (const e of fresh.values()) remember(e);
    return true;
  }
  function keepRoute(a, b) {
    if (closed || !safePos(a) || !safePos(b)) return;
    const k = `${a}/${b}`;
    if (routes.has(k)) return;
    // Mémoriser les bouts même si un trajet exceptionnel dépasse le plafond.
    pin(a);
    pin(b);
    const dx = b[0] - a[0],
      dz = b[2] - a[2],
      steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / SIZE));
    const low = Math.min(a[1], b[1]) - 1,
      high = Math.max(a[1], b[1]) + CREST;
    const fresh = new Map();
    let ok = steps <= LIMIT;
    let x = a[0],
      z = a[2];
    for (let i = 1; ok && i <= steps; i++) {
      const nx = a[0] + dx * (i / steps),
        nz = a[2] + dz * (i / steps);
      // Couloir autour du trajet réel : pas le grand rectangle vide d'une diagonale.
      ok = addBox(
        [Math.min(x, nx) - SIDE, low, Math.min(z, nz) - SIDE],
        [Math.max(x, nx) + SIDE, high, Math.max(z, nz) + SIDE],
        fresh,
      );
      x = nx;
      z = nz;
    }
    if (ok) for (const e of fresh.values()) remember(e);
    else
      guard.report(
        "zone de chunks",
        "couloir trop grand ; maintien des extrémités et des positions visitées dans la limite disponible",
      );
    if (routes.size >= 64) routes.delete(routes.values().next().value);
    routes.add(k);
  }
  function resetFrame() {
    if (frame === clock.now) return;
    frame = clock.now;
    urgent = 0;
    reads.clear();
  }
  const busy = () => guard.safe("budget des chunks", () => api.isNearInterrupt?.() === true, false);
  function read(e) {
    // Un seul appel moteur par chunk et par tick, même si deux porteurs le partagent.
    if (reads.has(e.key)) return reads.get(e.key);
    reads.set(e.key, false); // une callback moteur réentrante ne doit pas relire cette cellule
    const block = guard.safe("lecture de chunk", () => api.getBlock(...e.pos), null);
    if (closed) return false;
    const loaded = typeof block === "string" && block.length > 0 && block !== "Unloaded";
    reads.set(e.key, loaded);
    const tracked = cells.get(e.key);
    if (tracked) {
      tracked.last = clock.now;
      tracked.loaded = loaded;
    }
    return loaded;
  }
  // null : budget épuisé ; false : lecture faite, au moins un chunk est froid.
  function ready(points, allowReads) {
    resetFrame();
    const need = points.reduce((n, e) => (reads.has(e.key) ? n : n + 1), 0);
    if (need && (!allowReads || urgent + need > PER_LANE)) return null;
    let ok = true;
    for (const e of points) {
      if (closed) return null;
      if (!reads.has(e.key)) {
        if (urgent >= PER_LANE || busy()) return null;
        urgent++;
      }
      if (!read(e)) ok = false; // demander AUSSI l'autre extrémité, même si la première est froide
    }
    return ok;
  }
  function withLoaded(kind, positions, start) {
    if (closed) return FAILED;
    const points = [];
    for (const pos of positions) {
      const e = entry(pos);
      if (!e) return FAILED;
      if (!points.some((p) => p.key === e.key)) points.push(e);
    }
    const epoch = waveEpoch,
      ok = ready(points, pending.length === 0);
    if (closed || (kind === "wave" && epoch !== waveEpoch)) return FAILED;
    if (ok) return start();
    if (pending.length >= WAIT_LIMIT) {
      guard.report("attente de spawn", "file pleine");
      return FAILED;
    }
    pending.push({ kind, points, start, expires: clock.now + WAIT_TICKS });
    // Requête acceptée. Aucun mob ni timer d'impact avant la disponibilité réelle.
  }
  function cancel(wavesOnly) {
    waveEpoch++;
    for (let i = pending.length - 1; i >= 0; i--)
      if (!wavesOnly || pending[i].kind === "wave") pending.splice(i, 1);
  }
  function step() {
    if (closed) return;
    resetFrame();
    // Un chunk froid ne monopolise pas la file ; ne pas relâcher une rafale de vieux fronts.
    for (let n = Math.min(2, pending.length); n > 0 && pending.length; n--) {
      const job = pending[0];
      if (clock.now >= job.expires) {
        pending.shift();
        guard.report("expiration de spawn", "chunks toujours indisponibles");
        continue;
      }
      const ok = ready(job.points, true);
      if (job !== pending[0]) continue; // annulée dans une callback moteur pendant getBlock
      if (ok === null) break;
      pending.shift();
      if (ok) guard.safe("spawn différé", job.start);
      else pending.push(job);
    }
    // Voie de budget réservée au maintien : même sans joueurs, PNJ ou vagues.
    for (let n = Math.min(PER_LANE, ring.length); n > 0 && !closed; n--) {
      const e = ring[cursor];
      if (clock.now - e.last >= (e.loaded ? REFRESH : 2)) {
        if (busy()) break; // ne pas sauter à jamais la cellule dont le tour est venu
        read(e);
        if (closed) break;
      }
      cursor = (cursor + 1) % ring.length;
    }
  }
  return {
    pin,
    keepArea,
    keepRoute,
    withLoaded,
    cancel,
    step,
    readyAt(pos) {
      const e = entry(pos);
      return !closed && !!e && ready([e], pending.length === 0) === true;
    },
    status() {
      let lastReady = 0;
      for (const e of ring) if (e.loaded) lastReady++;
      return { tracked: cells.size, lastReady, pendingSpawns: pending.length };
    },
    close() {
      closed = true;
      pending.length = ring.length = 0;
      cells.clear();
      routes.clear();
      reads.clear();
    },
  };
}
