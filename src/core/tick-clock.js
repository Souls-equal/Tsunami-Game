// ABI des Code Blocks : identifiants numériques, délais en ticks, timeout 0 synchrone.
// TTimers[id] conserve [callback, échéance, précédent, suivant, période?].
export function tickClock(report) {
  const timers = {};
  let now = 0,
    serial = 0,
    first = 0,
    last = 0,
    wake = Infinity;
  function cancel(id) {
    const t = timers[id];
    if (!Array.isArray(t)) return;
    if (t[2]) timers[t[2]][3] = t[3];
    else first = t[3];
    if (t[3]) timers[t[3]][2] = t[2];
    else last = t[2];
    delete timers[id];
  }
  function invoke(cb, receiver) {
    try {
      cb.call(receiver);
    } catch (err) {
      report("rappel de Code Block", err);
    }
  }
  function add(cb, delay, repeat) {
    if (typeof cb !== "function" || !Number.isFinite(delay)) throw new TypeError("Minuterie invalide");
    const id = ++serial,
      n = Math.max(repeat ? 1 : 0, Math.ceil(delay));
    timers[id] = [cb, now + n, last, 0];
    if (last) timers[last][3] = id;
    else first = id;
    last = id;
    if (repeat) timers[id][4] = n;
    if (!n) {
      invoke(cb);
      cancel(id);
    } else wake = Math.min(wake, now + n);
    return id;
  }
  function step() {
    if (++now < wake) return;
    const due = [];
    wake = Infinity;
    for (let id = first; id; id = timers[id][3]) {
      const at = timers[id][1];
      if (at <= now) due.push(id);
      else wake = Math.min(wake, at);
    }
    // Un rappel peut annuler le suivant, s'annuler lui-même ou en créer d'autres.
    for (const id of due) {
      const t = timers[id];
      if (!t) continue;
      invoke(t[0], t);
      if (!timers[id]) continue;
      if (!t[4]) cancel(id);
      else {
        t[1] = now + t[4];
        wake = Math.min(wake, t[1]);
      }
    }
  }
  return {
    timers,
    get now() {
      return now;
    },
    step,
    cancel,
    after: (cb, n = 0) => add(cb, n, false),
    every: (cb, n) => add(cb, n || 1, true),
    clear() {
      while (first) cancel(first);
      wake = Infinity;
    },
  };
}
