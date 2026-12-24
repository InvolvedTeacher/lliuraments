// HTTP server for the Lliuraments app: static files from webs/ and a JSON API.
// Uses only Node modules. Exports createServer(dataFile) without listening;
// it listens only when run directly (node server.js).
import { createServer as createHttpServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(import.meta.url), "..");
const WEB_DIR = join(ROOT, "webs");
const DEFAULT_DATA_FILE = join(ROOT, "data", "lliuraments.json");

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
};

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
    "Cache-Control": "no-store",
  });
  res.end(payload);
}

function sendError(res, status, message) {
  sendJson(res, status, { error: message });
}

// Reads the data file on every request. A missing or empty file yields empty
// arrays; malformed JSON yields a 400 error.
async function readDataFile(dataFile) {
  if (!existsSync(dataFile)) {
    return { practices: [], students: [], deliveries: [] };
  }
  let text;
  try {
    text = await readFile(dataFile, "utf8");
  } catch {
    return { practices: [], students: [], deliveries: [] };
  }
  if (text.trim() === "") {
    return { practices: [], students: [], deliveries: [] };
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("The data file is not valid JSON.");
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("The data file must contain a JSON object.");
  }
  return {
    practices: Array.isArray(parsed.practices) ? parsed.practices : [],
    students: Array.isArray(parsed.students) ? parsed.students : [],
    deliveries: Array.isArray(parsed.deliveries) ? parsed.deliveries : [],
  };
}

// Resolves a URL pathname to a file inside webs/. Returns null when the path
// points outside webs/ (path traversal) or to a missing file.
function resolveStaticFile(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const relative = normalize(decoded).replace(/^(\.\.[/\\])+/, "");
  const filePath = resolve(WEB_DIR, "." + sep + relative);
  if (filePath !== WEB_DIR && !filePath.startsWith(WEB_DIR + sep)) {
    return null;
  }
  if (!existsSync(filePath)) {
    return null;
  }
  return filePath;
}

async function serveStaticFile(res, pathname) {
  let filePath = resolveStaticFile(pathname);
  if (filePath !== null && statSync(filePath).isDirectory()) {
    const indexFile = join(filePath, "index.html");
    filePath = existsSync(indexFile) ? indexFile : null;
  }
  if (filePath === null) {
    sendError(res, 404, "File not found.");
    return;
  }
  let body;
  try {
    body = await readFile(filePath);
  } catch {
    sendError(res, 404, "File not found.");
    return;
  }
  const type = CONTENT_TYPES[extname(filePath).toLowerCase()] ?? "application/octet-stream";
  res.writeHead(200, {
    "Content-Type": type,
    "Content-Length": body.length,
    "Cache-Control": "no-store",
  });
  res.end(body);
}

export function createServer(dataFile = DEFAULT_DATA_FILE) {
  return createHttpServer(async (req, res) => {
    let pathname;
    try {
      pathname = new URL(req.url, "http://localhost").pathname;
    } catch {
      sendError(res, 400, "Invalid request URL.");
      return;
    }

    if (pathname === "/api" || pathname.startsWith("/api/")) {
      if (req.method === "GET" && pathname === "/api/data") {
        try {
          const data = await readDataFile(dataFile);
          sendJson(res, 200, data);
        } catch (error) {
          sendError(res, 400, error.message);
        }
        return;
      }
      // No write endpoints in this task; any other /api route is unknown.
      sendError(res, 404, "Unknown API route.");
      return;
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      sendError(res, 404, "Unknown route.");
      return;
    }

    await serveStaticFile(res, pathname);
  });
}

// Listen only when this file is run directly (node server.js).
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3000;
  createServer(DEFAULT_DATA_FILE).listen(port, () => {
    console.log(`Lliuraments server listening at http://localhost:${port}`);
  });
}
