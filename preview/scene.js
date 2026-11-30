import { COURSE, waveTop } from "./demo/core/course.js";
import { MAP } from "./demo/config.js";

/* Projection « borne d'arcade » en basse résolution. Les vagues dessinées sont
 * les mêmes segments de PNJ que ceux que Surf a armés, jamais des obstacles RNG locaux. */
function pixel(rows, palette) {
  const c = document.createElement("canvas");
  c.width = Math.max(...rows.map((r) => r.length));
  c.height = rows.length;
  const g = c.getContext("2d");
  rows.forEach((r, y) =>
    [...r].forEach((v, x) => {
      if (palette[v]) {
        g.fillStyle = palette[v];
        g.fillRect(x, y, 1, 1);
      }
    }),
  );
  return c;
}
const keeper = pixel(
  [
    "     hhhh     ",
    "    hhhhhw    ",
    "   hhwwwwhh   ",
    "  hhhhhhhhhh  ",
    "    bbbbbs    ",
    "    bbbbsb    ",
    "   rrrrrrrr   ",
    "  xjjjjjjjjx  ",
    "  xjyyyyyyjx  ",
    "  xjyyjyyyjx  ",
    "  sxyjjjjjxs  ",
    "   jjjjjjjj   ",
    "    bbbbbb    ",
    "    bbbbbb    ",
    "    nn  nn    ",
    "   nnn  nnn   ",
  ],
  {
    h: "#f5c258",
    w: "#ffed99",
    b: "#473743",
    s: "#e4a077",
    r: "#e26f56",
    j: "#e49c40",
    y: "#ffdd71",
    x: "#b77738",
    n: "#253346",
  },
);
const tower = pixel(
  [
    "       r       ",
    "      rrr      ",
    "     rrrrr     ",
    "    ddddddd    ",
    "     dywdd     ",
    "     dwyyd     ",
    "     dyywd     ",
    "    ddddddd    ",
    "     wwwee     ",
    "     wwwee     ",
    "     rrrrb     ",
    "     rrrrb     ",
    "     wwwee     ",
    "    wwwweee    ",
    "    wwdweee    ",
    "    rrrrrbb    ",
    "    rrrrrbb    ",
    "    wwwweee    ",
    "    wwwweee    ",
    "   wwwwwweee   ",
    "   rrrddrrbb   ",
    "   rrrddrrbb   ",
    "  ddddddddddd  ",
  ],
  { d: "#293443", r: "#cf6052", b: "#a24944", w: "#f6e2ba", e: "#cab7a0", y: "#ffca67" },
);
const sloop = pixel(
  [
    "         a         ",
    "        rr         ",
    "         a         ",
    "        wa         ",
    "       wwae        ",
    "      wwwaee       ",
    "     wwweaeee      ",
    "    wwweeaeeee     ",
    "   wwwweeaeeeee    ",
    "  wwwweeeaeeeeee   ",
    "         a         ",
    " bbbbbbbbbbbbbbbbb ",
    "  rrrrrrrrrrrrrrr  ",
    "   bbbbbbbbbbbbb   ",
    "    nnnnnnnnnnn    ",
  ],
  { a: "#5d4947", r: "#c9715b", w: "#ffdfa5", e: "#eabb89", b: "#795b52", n: "#354c5b" },
);
const rocks = pixel(
  [
    "           g      ",
    "          ggg     ",
    "           n      ",
    "         bbnn     ",
    "        lllbd     ",
    "   bl  lllbbdd    ",
    "  bllbbllbbbddd   ",
    " ddllbbbddbddddd  ",
    "wwwwwwwwwwwwwwwww ",
  ],
  { g: "#5b816e", n: "#5b665a", b: "#61737c", l: "#8c9290", d: "#435c70", w: "#9bc8bf" },
);

export function renderer(canvas) {
  const g = canvas.getContext("2d", { alpha: false });
  function poly(points, color) {
    g.fillStyle = color;
    g.beginPath();
    points.forEach(([x, y], i) =>
      i ? g.lineTo(Math.round(x), Math.round(y)) : g.moveTo(Math.round(x), Math.round(y)),
    );
    g.closePath();
    g.fill();
  }
  function box(x, y, w, h, color) {
    g.fillStyle = color;
    g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  return function draw(sim, moving, hit) {
    const width = canvas.clientWidth,
      height = canvas.clientHeight;
    if (!width || !height) return;
    const w = Math.min(880, Math.max(260, Math.round(width / 1.65))),
      h = Math.round((height / width) * w);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    g.imageSmoothingEnabled = false;
    const r = sim.p.run,
      q = r ? COURSE.local(sim.position()) : { s: 0, u: 0, y: 1 };
    const now = sim.race.now,
      horizon = Math.round(h * 0.3),
      focal = Math.min(h * 0.96, w * 0.52),
      camera = q.s - 17;
    const eye = (h * 0.48 * 17) / focal + (q.y - MAP.start[1]) * 0.5;
    const project = (s, u, y = 0) => {
      const scale = focal / Math.max(0.8, s - camera);
      return [w / 2 + (u - q.u * 0.48) * scale, horizon + (eye - y) * scale, scale];
    };
    function deck(s1, s2, u1, u2, color, y = 0) {
      if (s2 < camera + 1) return;
      s1 = Math.max(s1, camera + 1);
      poly([project(s1, u1, y), project(s1, u2, y), project(s2, u2, y), project(s2, u1, y)], color);
    }
    function sprite(img, s, u, worldHeight, lift = 0) {
      if (s < camera + 1) return;
      const [x, y, k] = project(s, u, lift),
        hh = Math.max(2, worldHeight * k),
        ww = (hh * img.width) / img.height;
      g.drawImage(img, Math.round(x - ww / 2), Math.round(y - hh), Math.round(ww), Math.round(hh));
    }
    // Crépuscule en bandes, relief lointain et reflets sur l'eau.
    box(0, 0, w, h, "#245372");
    ["#747495", "#a6889e", "#d99d96", "#f4b68a", "#ffcf95"].forEach((c, i) =>
      box(0, (i * horizon) / 5, w, horizon / 5 + 1, c),
    );
    const sun = w * 0.77,
      sy = horizon * 0.58,
      rad = h * 0.083;
    for (let j = -5; j < 6; j++) {
      const len = Math.sqrt(1 - (j / 6) ** 2) * rad;
      box(sun - len, sy + (j * rad) / 6, len * 2, rad / 6 + 1, "#ffe4a3");
    }
    for (let i = 0; i < 7; i++) {
      const x = ((i * 0.197 + 0.07) % 1) * w - q.u * 0.12,
        y = (0.14 + (i % 3) * 0.18) * horizon;
      box(x, y, 13 + i * 2, 2, "#c29aaa");
      box(x + 5, y - 2, 9 + i, 2, "#c29aaa");
    }
    for (let layer = 0; layer < 2; layer++) {
      const pts = [[0, horizon + 1]];
      for (let x = 0; x <= w + 7; x += 6) {
        const t = x / w;
        pts.push([
          x,
          horizon -
            (0.9 + Math.sin(t * 19 + layer * 6) * 0.5 + Math.sin(t * 39 + layer * 9) * 0.6) *
              h *
              (layer ? 0.025 : 0.043),
        ]);
      }
      pts.push([w, horizon + 2]);
      poly(pts, layer ? "#426278" : "#8f8090");
    }
    for (let i = 0; i < 8; i++)
      box(0, horizon + (i / 8) ** 1.5 * (h - horizon), w, 1, ["#8ab6b1", "#629caa", "#548ca3"][i % 3]);
    for (let i = 0; i < 120; i++) {
      const z = (i * 7.73 - q.s * 0.07 + now * 0.014) % 120;
      const s = camera + 2 + ((z + 120) % 120);
      const u = (i % 2 ? 1 : -1) * (27 + ((i * 7.7) % 54));
      const [x, y, k] = project(s, u, -0.35);
      box(x, y, Math.max(2, k * 2), 1, i % 3 ? "#36859d" : "#6fbab6");
    }
    const start = -16,
      end = COURSE.length + 10;
    const hCanal = MAP.halfWidth,
      outer = hCanal + MAP.bankWidth;
    deck(start, end, -outer, outer, "#ba926d");
    deck(start, end, -hCanal, hCanal, "#347c8b");
    deck(start, end, -hCanal + 0.5, hCanal - 0.5, "#3f929d");
    for (let s = Math.max(start, Math.floor(camera)); s < Math.min(end, camera + 170); s++) {
      for (const u of [-outer, hCanal]) deck(s, s + 0.09, u, u + MAP.bankWidth, "#7f6859");
      if (s % 4 === 0) {
        const u = -17 + (((s + 20) * 7) % 32);
        deck(s + 0.3, s + 0.48, u, u + 2.8, "#83bdb8");
      }
      if (s % 8 === 0) {
        deck(s, s + 3, -hCanal, -hCanal + 0.35, "#d9dfc9");
        deck(s, s + 3, hCanal - 0.35, hCanal, "#d9dfc9");
      }
    }
    const objects = [];
    // Repères côtiers hors piste : silhouettes stables, vues de plus près
    // à chaque traversée ; elles ne sont pas des obstacles invisibles.
    for (let i = 0; i < 15; i++) {
      const s = 36 + i * 19,
        u = (i % 2 ? -1 : 1) * (34 + ((i * 7) % 23));
      const boat = i % 3 === 0;
      objects.push([
        s,
        () =>
          sprite(
            boat ? sloop : rocks,
            s,
            u,
            boat ? 7.2 : 4.6,
            -0.35 + (boat ? Math.sin(now / 23 + i) * 0.18 : 0),
          ),
      ]);
    }
    for (const rock of COURSE.rocks)
      for (const l of rock.layers) {
        objects.push([
          l.s0,
          () => {
            if (l.s1 <= camera + 1) return;
            const { s0, s1, u0, u1, level: y } = l,
              d = Math.max(s0, camera + 1);
            poly(
              [project(d, u0, y - 1), project(d, u1, y - 1), project(d, u1, y), project(d, u0, y)],
              y % 2 ? "#536779" : "#617583",
            );
            for (const edge of [u0, u1])
              poly(
                [
                  project(d, edge, y - 1),
                  project(s1, edge, y - 1),
                  project(s1, edge, y),
                  project(d, edge, y),
                ],
                "#465e6e",
              );
            deck(s0, s1, u0, u1, y === rock.height ? "#a2ae9e" : y % 2 ? "#9da7a6" : "#8e9c9d", y);
          },
        ]);
      }
    if (r)
      for (const coin of sim.race.coins.live.values()) {
        if (r.collected.has(coin.key) || coin.s <= camera + 1) continue;
        objects.push([
          coin.s - 0.03,
          () => {
            const lift = coin.pos[1] - MAP.start[1] + 0.85 + 0.12 * Math.sin(now / 6 + coin.key);
            const [x, y, k] = project(coin.s, coin.u, lift),
              size = Math.max(1.5, k * 0.74),
              spin = 0.4 + 0.6 * Math.abs(Math.cos(now / 9 + coin.key));
            g.fillStyle = "#71553e";
            g.beginPath();
            g.ellipse(x, y, size * spin + 0.8, size + 1, 0, 0, 2 * Math.PI);
            g.fill();
            g.fillStyle = coin.metal.color;
            g.beginPath();
            g.ellipse(x, y - 0.5, size * spin, size, 0, 0, 2 * Math.PI);
            g.fill();
            if (k > 4) {
              g.fillStyle = "#504632";
              g.font = `bold ${Math.round(size * 1.75)}px monospace`;
              g.textAlign = "center";
              g.fillText(String(coin.value), Math.round(x), Math.round(y + size * 0.55));
            }
          },
        ]);
      }
    // Même ligne d'arrivée que dans le kit, y compris sur les deux berges.
    for (let u = -outer; u < outer; u += 2)
      for (let i = 0; i < 2; i++) {
        deck(
          COURSE.length + i,
          COURSE.length + i + 1,
          u,
          Math.min(u + 2, outer),
          ((u + outer) / 2 + i) % 2 ? "#385968" : "#efe5cd",
        );
      }
    objects.push([COURSE.length + 7, () => sprite(tower, COURSE.length + 7, 0, 15)]);
    for (
      let s = Math.max(-10, Math.ceil((camera + 1) / 10) * 10);
      s <= Math.min(end, camera + 130);
      s += 10
    ) {
      for (const u of [-outer, outer])
        objects.push([
          s,
          () => {
            const [x, y, k] = project(s, u);
            box(x - k * 0.25, y - k * 1.4, k * 0.5, k * 1.4, "#64554e");
            box(x - k * 0.26, y - k * 1.4, k * 0.54, k * 0.3, "#e0c596");
          },
        ]);
    }
    for (const f of sim.race.surf.fronts)
      for (const seg of f.segments) {
        if (!sim.actors.all.get(seg.id)?.ready || f.s < camera + 1) continue;
        objects.push([
          f.s,
          () => {
            const type = f.plan.type,
              ht = waveTop(type) - MAP.start[1];
            const a = seg.lane - MAP.laneWidth / 2,
              b = seg.lane + MAP.laneWidth / 2;
            deck(f.s - 1.3, f.s + 3, a, b, "#7fcfc0");
            for (const [factor, col] of [
              [1, "#d4ffed"],
              [0.82, "#62d9ca"],
              [0.63, "#29adaf"],
              [0.32, "#1d89a0"],
            ]) {
              const pts = [project(f.s, a, 0)];
              for (let j = 0; j <= 18; j++)
                pts.push(
                  project(
                    f.s,
                    a + ((b - a) * j) / 18,
                    (ht + 0.34 * Math.sin(j * 0.83 + now * 0.17)) * factor,
                  ),
                );
              pts.push(project(f.s, b, 0));
              poly(pts, col);
            }
          },
        ]);
      }
    objects.push([
      q.s,
      () => {
        const high = q.y - MAP.start[1],
          [x, y, k] = project(q.s, q.u, high);
        g.fillStyle = now < (r?.anchorUntil || 0) ? "#95ffdf" : "#594c4880";
        g.beginPath();
        g.ellipse(x, y, k * (now < (r?.anchorUntil || 0) ? 1.8 : 0.85), k * 0.24, 0, 0, Math.PI * 2);
        g.fill();
        if (r?.boardOn) {
          poly(
            [
              [x - k * 1.1, y],
              [x + k * 0.4, y - k * 0.42],
              [x + k * 1.25, y],
              [x + k * 0.35, y + k * 0.45],
              [x - k * 0.9, y + k * 0.33],
            ],
            "#ffbf75",
          );
          box(x - k * 0.65, y, k * 1.35, Math.max(1, k * 0.1), "#e58658");
        }
        sprite(keeper, q.s, q.u, 2.65, high + (moving ? Math.abs(Math.sin(now * 0.68)) * 0.11 : 0));
        if (r?.buoyReady) {
          box(x - 0.86 * k, y - k * 1.25, 1.72 * k, 0.33 * k, "#e78251");
          box(x - 0.4 * k, y - k * 1.25, 0.32 * k, 0.33 * k, "#fff2c2");
        }
      },
    ]);
    objects.sort((a, b) => b[0] - a[0]);
    for (const [, paint] of objects) paint();
    if (hit > 0) {
      g.fillStyle = `rgba(220,93,76,${0.18 * hit})`;
      g.fillRect(0, 0, w, h);
    }
  };
}
