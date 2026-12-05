import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const directory = dirname(fileURLToPath(import.meta.url));
const files = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/index.html", ["index.html", "text/html; charset=utf-8"]],
  ["/styles.css", ["styles.css", "text/css; charset=utf-8"]],
  ["/app.js", ["app.js", "text/javascript; charset=utf-8"]],
  ["/patterns.js", ["patterns.js", "text/javascript; charset=utf-8"]],
]);

createServer(async (request, response) => {
  const file = files.get(new URL(request.url, "http://localhost").pathname);
  if (!file) {
    response.writeHead(404);
    response.end("Não encontrado");
    return;
  }
  try {
    const content = await readFile(join(directory, file[0]));
    response.writeHead(200, { "Content-Type": file[1] });
    response.end(content);
  } catch {
    response.writeHead(500);
    response.end("Erro ao ler arquivo");
  }
}).listen(8000, "127.0.0.1", () => {
  console.log("Game of Life em http://127.0.0.1:8000");
});
