import { build } from "esbuild";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const out = new URL("../world-code/worldCode.js", import.meta.url);
const result = await build({
  absWorkingDir: root,
  entryPoints: ["src/worldCode.js"],
  bundle: true,
  metafile: true,
  format: "iife",
  platform: "neutral",
  target: "es2020",
  minify: true,
  charset: "utf8",
  write: false,
  legalComments: "none",
  banner: { js: "/* Tsunami Game — World Code ; les Code Blocks de la carte pilotent les spawns. */" },
});
const outside = Object.keys(result.metafile.inputs).filter((file) => !file.startsWith("src/"));
if (outside.length)
  throw new Error("Source étrangère au F8 (la démo doit rester séparée) : " + outside.join(", "));
const code = result.outputFiles[0].text;
if (code.length > 512_000) throw new Error("World Code trop long pour F8");
if (/\b(?:import\s|export\s|setTimeout\(|setInterval\(|require\()/.test(code))
  throw new Error("Dépendance externe dans le World Code");
if (process.argv.includes("--check")) {
  if ((await readFile(out, "utf8")) !== code) throw new Error("Bundle périmé : lancer npm run build");
} else {
  await mkdir(new URL("../world-code/", import.meta.url), { recursive: true });
  await writeFile(out, code);
}
console.log(
  `World Code ${process.argv.includes("--check") ? "vérifié" : "généré"} · ${code.length} / 512 000 caractères`,
);
