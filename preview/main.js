import { HZ, RULES, WAVES } from "../src/config.js";
import { COURSE } from "../src/core/course.js";
import { grade, time } from "../src/core/logbook.js";
import { training } from "./trainer.js";
import { shopCounter } from "./shop.js";
import { renderer } from "./scene.js";

const $ = (id) => document.getElementById(id);
function stateLabel(label) {
  if ($("state-label").textContent !== label) $("state-label").textContent = label;
}
const keys = new Set(),
  touch = new Set();
const clearKeys = () => {
  keys.clear();
  touch.clear();
};
const directions = {
  up: ["arrowup", "w", "z"],
  down: ["arrowdown", "s"],
  left: ["arrowleft", "a", "q"],
  right: ["arrowright", "d"],
};
const held = (dir) => Number(touch.has(dir) || directions[dir].some((k) => keys.has(k)));
let mode = "port",
  paused = false,
  audio = null,
  audible = false,
  flash = "",
  flashTick = 0,
  hitTick = -100;
const store = { getItem: (k) => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v) };
function sound(name) {
  if (!audio || !audible) return;
  const t = audio.currentTime,
    notes =
      name === "exp_levelup" ? [523.25, 659.25, 783.99] : name === "splash1" ? [155, 98] : [349.23, 523.25];
  notes.forEach((freq, i) => {
    const osc = audio.createOscillator(),
      amp = audio.createGain(),
      at = t + i * 0.075;
    osc.type = name === "splash1" ? "triangle" : "square";
    osc.frequency.value = freq;
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.linearRampToValueAtTime(0.042, at + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.13);
    osc.connect(amp);
    amp.connect(audio.destination);
    osc.start(at);
    osc.stop(at + 0.14);
  });
}
const sim = training(store, {
  flash: (msg) => {
    flash = msg;
    flashTick = sim.race.now;
    $("callout").textContent = msg;
  },
  sound,
  hit: () => {
    hitTick = sim.race.now;
  },
});
const canvas = $("sea"),
  paint = renderer(canvas),
  manual = $("manual"),
  shop = $("shop");
const dialogOpen = () => manual.open || shop.open;
canvas.tabIndex = 0;
function updateBook() {
  const b = sim.p.book.data;
  $("best").textContent = b.best ? time(b.best) : "—:—";
  $("wins").textContent = String(b.finishes).padStart(2, "0");
  $("clean").textContent = String(b.clean).padStart(2, "0");
  $("rank").textContent = grade(b.finishes);
}
const chartX = (s) => 14 + Math.max(0, Math.min(1, s / COURSE.length)) * 572;
const chartY = (u) => 30 + u * 0.8;
$("channel-map").innerHTML =
  `<rect x="12" y="6" width="576" height="48" rx="2" fill="#896f52"/><rect x="12" y="13" width="576" height="34" fill="#256777"/><path d="M12 30h576" stroke="#7fabaf" stroke-dasharray="3 5"/>` +
  COURSE.rocks
    .map((r) => `<path d="M${chartX(r.s) - 6} ${chartY(r.u) + 3} l4 -7 6 -2 4 8 -6 3z" fill="#abb9ad"/>`)
    .join("") +
  COURSE.coins
    .map(
      (c) =>
        `<circle data-site="${c.key}" cx="${chartX(c.s)}" cy="${chartY(c.u)}" r="2" fill="${c.metal.color}"/>`,
    )
    .join("") +
  `<path d="M582 33V17l10 3-10 4" stroke="#ffe0a0" fill="#ffe0a0"/><circle id="map-boat" r="4" stroke="#124958" stroke-width="1.5" fill="#9ffff0"/>`;
const boat = $("map-boat"),
  sites = document.querySelectorAll("#channel-map [data-site]");
let lastPurse, lastCount;
function setChart(s, u = 0, collected = null) {
  boat.setAttribute("cx", chartX(s));
  boat.setAttribute("cy", chartY(u));
  if (collected === lastPurse && collected?.size === lastCount) return;
  lastPurse = collected;
  lastCount = collected?.size;
  for (const spot of sites)
    spot.setAttribute("opacity", collected?.has(Number(spot.dataset.site)) ? 0.18 : 1);
}
setChart(0);
const updateWallet = shopCounter(sim, sound, clearKeys);
const waveFace =
  '<svg viewBox="0 0 32 32" shape-rendering="crispEdges" aria-hidden="true"><path fill="var(--crest)" d="M1 22h4v-5h3v-4h3V9h4V6h9v3h4v6h-4v-3h-5v3h-3v6h4v3h7v-3h4v6h-5v3H6v-3H1z"/><path fill="#e7fff2" d="M11 9h4V6h9v3h4v6h-4v-3h-5v2h-8z"/><path fill="#255c72" d="M6 26h9v-3h5v1h7v-3h4v6h-5v3H6z"/></svg>';
$("wave-list").innerHTML = WAVES.map(
  (w, i) =>
    `<article class="wave-card"><div class="wave-glyph" style="--crest:${["#70d7c7", "#68b9e0", "#b192d7"][i]}">${waveFace}</div><div><small>CLASSE ${["I", "II", "III"][i]}</small><h3>${w.label}</h3><p>${RULES.baseDamage * w.damageCoef} dégâts · ${["Marée montante", "Gros temps", "Avis de tempête"][i]}</p></div></article>`,
).join("");
updateBook();
function veil(label, title, copy, action, back) {
  $("veil").hidden = false;
  $("veil-label").textContent = label;
  $("veil-title").textContent = title;
  $("veil-copy").textContent = copy;
  $("continue").hidden = !action;
  if (action) $("continue").textContent = action;
  $("back").hidden = !back;
}
function cabinet(live) {
  $("title-screen").hidden = live;
  canvas.hidden = !live;
  $("stage").classList.toggle("playing", live);
  $("stage").querySelector(".screen-id").hidden = live;
  $("stage").querySelector(".stage-corners").hidden = live;
}
function play() {
  clearKeys();
  mode = "game";
  paused = false;
  flash = "";
  hitTick = -100;
  sim.play();
  cabinet(true);
  update();
  canvas.focus({ preventScroll: true });
}
function port() {
  mode = "port";
  paused = false;
  clearKeys();
  if (sim.p.run || sim.p.queued) sim.leave();
  cabinet(false);
  $("veil").hidden = true;
  $("pause").hidden = true;
  $("touch").hidden = true;
  $("in-game").hidden = true;
  stateLabel("À QUAI");
  $("live-lamp").style.background = "";
  setChart(0);
  updateBook();
  $("play").focus({ preventScroll: true });
}
function pause() {
  if (mode !== "game" || dialogOpen()) return;
  paused = !paused;
  clearKeys();
  update();
  if (!paused) canvas.focus({ preventScroll: true });
  else $("continue").focus({ preventScroll: true });
}
function anchor() {
  if (!paused && mode === "game" && !dialogOpen()) {
    if (sim.p.run && !sim.p.book.data.gear.includes("ancre")) {
      flash = "Ancre à débloquer à l’échoppe";
      flashTick = sim.race.now;
    } else sim.anchor();
  }
}
function update() {
  updateWallet();
  if (mode === "port") return;
  const { race, p } = sim,
    r = p.run;
  if (mode === "game" && !r && !p.queued) {
    mode = "result";
    clearKeys();
    updateBook();
  }
  $("pause").hidden = mode !== "game";
  $("in-game").hidden = !r || paused;
  $("touch").hidden = !r || paused;
  $("pause").setAttribute("aria-label", paused ? "Reprendre la course" : "Mettre en pause");
  $("live-lamp").style.background = r && !paused ? "var(--sea)" : "var(--gold)";
  if (mode === "result") {
    const row = race.results[0],
      lost = !!row?.cause;
    stateLabel("AU PORT");
    setChart(row?.distance || 0);
    veil(
      "JOURNAL DE TRAVERSÉE",
      lost ? "Repêché !" : "Phare atteint !",
      lost
        ? `Fin de la traversée : ${row.cause}. Récolte conservée : +${row.earned} d’argent.`
        : `Chrono ${time(row.ticks)} · Record ${time(p.book.data.best)} · Récolte +${row.earned}`,
      "Rejouer",
      true,
    );
    return;
  }
  if (paused) {
    stateLabel("EN PAUSE");
    veil("RADIO / EN ATTENTE", "En pause", "La marée reprendra avec toi.", "Reprendre", true);
    return;
  }
  if (!r) {
    const n = Math.max(1, Math.ceil((race.until - race.now) / HZ));
    stateLabel("EMBARQUEMENT");
    veil(
      race.phase === "podium" ? "PROCHAINE MARÉE" : "DÉPART IMMINENT",
      String(n),
      "Flèche ↑ pour avancer. Les rochers et les berges te protègent.",
      null,
      true,
    );
  } else {
    $("veil").hidden = true;
    stateLabel("EN MER");
    setChart(r.pos.s, r.pos.u, r.collected);
    const dist = Math.max(0, Math.ceil(COURSE.length - r.pos.s));
    $("live-goal").textContent = `↑ Phare · ${dist} m`;
    $("live-time").textContent = time(Math.max(0, race.until - race.now)).split(".")[0];
    $("live-hp").textContent = `♥ ${sim.hp} · ◇ ${r.rescues}`;
    const f = race.surf.nearest(r.pos.s),
      pending = race.surf.pending,
      cool = Math.ceil((r.anchorAt - race.now) / HZ);
    let msg =
      race.now - flashTick < 34 && flash
        ? flash
        : f
          ? `${f.plan.type.label} à ${Math.max(0, Math.round(f.s - r.pos.s))} m · ${f.plan.cue}`
          : pending
            ? pending.cue
            : `Récolte +${r.earned} · ${p.book.data.gear.includes("ancre") ? (cool > 0 ? "Ancre dans " + cool + " s" : "Ancre prête") : "Cap sur le phare"}`;
    if (r.shelter && race.now - flashTick >= 34)
      msg = r.shelter + (f ? ` · ${f.plan.type.label} à ${Math.max(0, Math.round(f.s - r.pos.s))} m` : "");
    if (r.anchorUntil > race.now) msg = "⚓ Ancre prise";
    if (race.now - hitTick < 14) msg = "Choc de la vague !";
    if ($("signal").textContent !== msg) $("signal").textContent = msg;
    $("touch-anchor").disabled = cool > 0 || !p.book.data.gear.includes("ancre");
    $("touch-anchor").title = !p.book.data.gear.includes("ancre")
      ? "Disponible à l’échoppe"
      : cool > 0
        ? `Ancre dans ${cool} s`
        : "Jeter l’ancre";
  }
  paint(
    sim,
    held("up") !== held("down") || held("left") !== held("right"),
    Math.max(0, 1 - (race.now - hitTick) / 8),
  );
}
$("play").onclick = play;
$("pause").onclick = pause;
$("continue").onclick = () => (mode === "result" ? play() : pause());
$("back").onclick = port;
$("touch-anchor").onclick = anchor;
for (const button of document.querySelectorAll("[data-dir]")) {
  button.onpointerdown = (e) => {
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    touch.add(button.dataset.dir);
  };
  button.onpointerup =
    button.onpointercancel =
    button.onlostpointercapture =
      () => touch.delete(button.dataset.dir);
}
window.addEventListener("keydown", (e) => {
  if (dialogOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (
    mode === "port" &&
    k === "enter" &&
    !e.repeat &&
    (e.target === document.body || e.target === $("play"))
  ) {
    e.preventDefault();
    play();
    return;
  }
  if (mode !== "game") return;
  if (k === "escape" && !e.repeat) {
    e.preventDefault();
    pause();
    return;
  }
  if (paused) return;
  if (k === " " || k === "e") {
    e.preventDefault();
    if (!e.repeat) anchor();
  }
  if (Object.values(directions).some((dir) => dir.includes(k))) {
    e.preventDefault();
    keys.add(k);
  }
});
window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener("blur", clearKeys);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    clearKeys();
    if (mode === "game" && !paused && !dialogOpen()) pause();
  }
});
for (const b of document.querySelectorAll("[data-guide]"))
  b.onclick = () => {
    clearKeys();
    manual.showModal();
  };
$("close-manual").onclick = $("understood").onclick = () => manual.close();
manual.onclick = (e) => {
  if (
    e.target === manual &&
    !(
      e.clientX >= manual.getBoundingClientRect().left &&
      e.clientX <= manual.getBoundingClientRect().right &&
      e.clientY >= manual.getBoundingClientRect().top &&
      e.clientY <= manual.getBoundingClientRect().bottom
    )
  )
    manual.close();
};
$("audio").onclick = async () => {
  try {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") await audio.resume();
    audible = !audible;
    if (audible) sound("doorbell");
  } catch {
    audible = false;
  }
  const title = audible ? "Couper le son" : "Activer le son";
  $("audio").title = title;
  $("audio").setAttribute("aria-label", title);
  $("audio").setAttribute("aria-pressed", String(audible));
  $("audio")
    .querySelector("use")
    .setAttribute("href", audible ? "#sound-on" : "#sound-off");
};
const cabinetEl = $("console");
function scaleLabel() {
  const big = !!document.fullscreenElement || cabinetEl.classList.contains("immersive"),
    b = $("expand-button");
  b.setAttribute("aria-pressed", String(big));
  b.title = big ? "Réduire la borne" : "Agrandir la borne";
  b.setAttribute("aria-label", b.title);
  update();
}
$("expand-button").onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen();
  else if (cabinetEl.classList.contains("immersive")) cabinetEl.classList.remove("immersive");
  else {
    try {
      await cabinetEl.requestFullscreen();
    } catch {
      cabinetEl.classList.add("immersive");
    }
  }
  scaleLabel();
};
document.addEventListener("fullscreenchange", scaleLabel);
window.addEventListener("resize", update);
let last = 0,
  acc = 0;
function frame(ts) {
  const dt = last ? Math.min(150, ts - last) : 0;
  last = ts;
  if (!paused && !dialogOpen() && (mode === "game" || sim.race.phase === "podium")) {
    acc += dt;
    let changed = false;
    while (acc >= 1000 / HZ) {
      sim.step(held("right") - held("left"), held("up") - held("down"));
      acc -= 1000 / HZ;
      changed = true;
    }
    if (changed) update();
  } else acc = 0;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
