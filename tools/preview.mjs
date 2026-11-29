/* Serveur de l'essai solo. Ne publie pas le checkout (.git, tests, etc.). */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
const root = new URL("../", import.meta.url);
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".ttf": "font/ttf",
  ".txt": "text/plain",
};
const port = Number(process.env.PORT || 5173);
createServer(async (req, res) => {
  try {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { Allow: "GET, HEAD" }).end();
      return;
    }
    const path = new URL(req.url, "http://preview.invalid").pathname;
    const file = path === "/" ? "preview/index.html" : path.slice(1);
    if (
      !/^(?:(?:preview|src)\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.[a-z0-9]+|world-code\/worldCode\.js)$/.test(
        file,
      )
    ) {
      res.writeHead(404).end();
      return;
    }
    const data = await readFile(new URL(file, root));
    res.writeHead(200, { "Content-Type": mime[extname(file)], "X-Content-Type-Options": "nosniff" });
    res.end(req.method === "HEAD" ? undefined : data);
  } catch {
    res.writeHead(404).end();
  }
}).listen(port, "0.0.0.0", () => console.log(`Borne de jeu prête · port ${port}`));
