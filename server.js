// HTTP server for the Lliuraments app: static files from webs/ and a JSON API.
// Uses only Node modules. Exports createServer(dataFile) without listening;
// it listens only when run directly (node server.js).
import { createServer as createHttpServer } from "node:http";
import { readFile, rename, writeFile } from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { isValidIsoDate, nextId } from "./webs/lliuraments.js";

const ROOT = resolve(fileURLToPath(import.meta.url), "..");
const WEB_DIR = join(ROOT, "webs");
const DEFAULT_DATA_FILE = join(ROOT, "data", "lliuraments.json");
const MAX_BODY_BYTES = 100 * 1024; // Never accept bodies larger than 100 kB.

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

// Reads the request body as text, rejecting bodies larger than 100 kB.
// The stream is always consumed fully; chunks beyond the limit are dropped.
// Returns null when the body is too large (the caller answers 400).
async function readRequestBody(req) {
  const chunks = [];
  let size = 0;
  let tooLarge = false;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      tooLarge = true;
      chunks.length = 0;
    } else if (!tooLarge) {
      chunks.push(chunk);
    }
  }
  if (tooLarge) {
    return null;
  }
  return Buffer.concat(chunks).toString("utf8");
}

// Saves the data atomically: first to a temporary file in the same directory,
// then renames it over the data file. The data is never kept in memory.
async function saveDataFile(dataFile, data) {
  const tempFile = join(
    resolve(dataFile, ".."),
    `.lliuraments-${randomUUID()}.tmp`
  );
  await writeFile(tempFile, JSON.stringify(data, null, 2) + "\n", "utf8");
  await rename(tempFile, dataFile);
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

// POST /api/deliveries: marks a delivery. Reads the data file on every
// request, validates the body, saves atomically on success, and responds
// with the full updated data. Errors change nothing.
async function handleCreateDelivery(req, res, dataFile) {
  const body = await parseJsonBody(req, res);
  if (body === null) {
    return;
  }

  const { studentId, practiceId, date } = body;
  if (!Number.isInteger(studentId) || !Number.isInteger(practiceId)) {
    sendError(res, 400, "studentId and practiceId must be integers.");
    return;
  }
  if (!isValidIsoDate(date)) {
    sendError(res, 400, "date must be a valid YYYY-MM-DD calendar date.");
    return;
  }

  let data;
  try {
    data = await readDataFile(dataFile);
  } catch (error) {
    sendError(res, 400, error.message);
    return;
  }

  const studentExists = data.students.some((s) => s.id === studentId);
  const practiceExists = data.practices.some((p) => p.id === practiceId);
  if (!studentExists || !practiceExists) {
    sendError(res, 404, "Unknown studentId or practiceId.");
    return;
  }

  const alreadyDelivered = data.deliveries.some(
    (d) => d.studentId === studentId && d.practiceId === practiceId
  );
  if (alreadyDelivered) {
    sendError(res, 409, "A delivery already exists for this pair.");
    return;
  }

  const updated = {
    ...data,
    deliveries: [...data.deliveries, { studentId, practiceId, date }],
  };
  try {
    await saveDataFile(dataFile, updated);
  } catch {
    sendError(res, 500, "The data file could not be saved.");
    return;
  }
  sendJson(res, 200, updated);
}

// Returns true only when the value is a plain positive integer string,
// e.g. "1" is valid, "1.5", "abc", "1e3" and "" are not.
function isIntegerSegment(value) {
  return /^\d+$/.test(value);
}

// DELETE /api/deliveries/:studentId/:practiceId: undoes a delivery. Reads
// the data file on every request, saves atomically on success, and responds
// with the full updated data. Errors change nothing.
async function handleDeleteDelivery(req, res, dataFile, studentIdRaw, practiceIdRaw) {
  // Keep the body guard consistent with POST even though DELETE has no body.
  const rawBody = await readRequestBody(req);
  if (rawBody === null) {
    sendError(res, 400, "Request body is too large.");
    return;
  }

  if (!isIntegerSegment(studentIdRaw) || !isIntegerSegment(practiceIdRaw)) {
    sendError(res, 400, "studentId and practiceId must be integers.");
    return;
  }
  const studentId = Number(studentIdRaw);
  const practiceId = Number(practiceIdRaw);

  let data;
  try {
    data = await readDataFile(dataFile);
  } catch (error) {
    sendError(res, 400, error.message);
    return;
  }

  const index = data.deliveries.findIndex(
    (d) => d.studentId === studentId && d.practiceId === practiceId
  );
  if (index === -1) {
    sendError(res, 404, "No delivery exists for this pair.");
    return;
  }

  const updated = {
    ...data,
    deliveries: data.deliveries.filter(
      (d) => !(d.studentId === studentId && d.practiceId === practiceId)
    ),
  };
  try {
    await saveDataFile(dataFile, updated);
  } catch {
    sendError(res, 500, "The data file could not be saved.");
    return;
  }
  sendJson(res, 200, updated);
}

// Reads and parses a JSON request body, rejecting bodies larger than 100 kB
// and malformed JSON. Returns the parsed object, or null when the response
// has already been sent with a 400 error.
async function parseJsonBody(req, res) {
  const rawBody = await readRequestBody(req);
  if (rawBody === null) {
    sendError(res, 400, "Request body is too large.");
    return null;
  }

  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    sendError(res, 400, "Request body is not valid JSON.");
    return null;
  }
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    sendError(res, 400, "Request body must be a JSON object.");
    return null;
  }
  return body;
}

// Validates a student body: name is required and non-empty; group is
// optional and must be a string when present. Returns the normalized
// student fields, or an error message.
function validateStudentBody(body) {
  const { name, group } = body;
  if (typeof name !== "string" || name.trim() === "") {
    return { error: "name must be a non-empty string." };
  }
  if (group !== undefined && typeof group !== "string") {
    return { error: "group must be a string." };
  }
  return {
    student: {
      name: name.trim(),
      group: typeof group === "string" ? group.trim() : "",
    },
  };
}

// Validates a practice body: title is required and non-empty; dueDate must
// be a valid YYYY-MM-DD calendar date. Returns the normalized practice
// fields, or an error message.
function validatePracticeBody(body) {
  const { title, dueDate } = body;
  if (typeof title !== "string" || title.trim() === "") {
    return { error: "title must be a non-empty string." };
  }
  if (!isValidIsoDate(dueDate)) {
    return { error: "dueDate must be a valid YYYY-MM-DD calendar date." };
  }
  return {
    practice: { title: title.trim(), dueDate },
  };
}

// POST /api/students: creates a student with the next integer id. Reads the
// data file on every request, saves atomically on success, and responds with
// the full updated data. Errors change nothing.
async function handleCreateStudent(req, res, dataFile) {
  const body = await parseJsonBody(req, res);
  if (body === null) {
    return;
  }

  const { student, error } = validateStudentBody(body);
  if (error) {
    sendError(res, 400, error);
    return;
  }

  let data;
  try {
    data = await readDataFile(dataFile);
  } catch (readError) {
    sendError(res, 400, readError.message);
    return;
  }

  const updated = {
    ...data,
    students: [...data.students, { id: nextId(data.students), ...student }],
  };
  try {
    await saveDataFile(dataFile, updated);
  } catch {
    sendError(res, 500, "The data file could not be saved.");
    return;
  }
  sendJson(res, 200, updated);
}

// PUT /api/students/:id: edits a student. Unknown id → 404. Reads the data
// file on every request, saves atomically on success, and responds with the
// full updated data. Errors change nothing.
async function handleUpdateStudent(req, res, dataFile, idRaw) {
  const body = await parseJsonBody(req, res);
  if (body === null) {
    return;
  }

  if (!isIntegerSegment(idRaw)) {
    sendError(res, 400, "The student id must be an integer.");
    return;
  }
  const id = Number(idRaw);

  const { student, error } = validateStudentBody(body);
  if (error) {
    sendError(res, 400, error);
    return;
  }

  let data;
  try {
    data = await readDataFile(dataFile);
  } catch (readError) {
    sendError(res, 400, readError.message);
    return;
  }

  const index = data.students.findIndex((s) => s.id === id);
  if (index === -1) {
    sendError(res, 404, "Unknown student id.");
    return;
  }

  const students = data.students.map((s, i) =>
    i === index ? { ...s, ...student } : s
  );
  const updated = { ...data, students };
  try {
    await saveDataFile(dataFile, updated);
  } catch {
    sendError(res, 500, "The data file could not be saved.");
    return;
  }
  sendJson(res, 200, updated);
}

// DELETE /api/students/:id: deletes a student and its deliveries (cascade).
// Unknown id → 404. Reads the data file on every request, saves atomically
// on success, and responds with the full updated data. Errors change nothing.
async function handleDeleteStudent(req, res, dataFile, idRaw) {
  // Keep the body guard consistent with POST even though DELETE has no body.
  const rawBody = await readRequestBody(req);
  if (rawBody === null) {
    sendError(res, 400, "Request body is too large.");
    return;
  }

  if (!isIntegerSegment(idRaw)) {
    sendError(res, 400, "The student id must be an integer.");
    return;
  }
  const id = Number(idRaw);

  let data;
  try {
    data = await readDataFile(dataFile);
  } catch (readError) {
    sendError(res, 400, readError.message);
    return;
  }

  const exists = data.students.some((s) => s.id === id);
  if (!exists) {
    sendError(res, 404, "Unknown student id.");
    return;
  }

  const updated = {
    ...data,
    students: data.students.filter((s) => s.id !== id),
    deliveries: data.deliveries.filter((d) => d.studentId !== id),
  };
  try {
    await saveDataFile(dataFile, updated);
  } catch {
    sendError(res, 500, "The data file could not be saved.");
    return;
  }
  sendJson(res, 200, updated);
}

// POST /api/practices: creates a practice with the next integer id. Reads
// the data file on every request, saves atomically on success, and responds
// with the full updated data. Errors change nothing.
async function handleCreatePractice(req, res, dataFile) {
  const body = await parseJsonBody(req, res);
  if (body === null) {
    return;
  }

  const { practice, error } = validatePracticeBody(body);
  if (error) {
    sendError(res, 400, error);
    return;
  }

  let data;
  try {
    data = await readDataFile(dataFile);
  } catch (readError) {
    sendError(res, 400, readError.message);
    return;
  }

  const updated = {
    ...data,
    practices: [...data.practices, { id: nextId(data.practices), ...practice }],
  };
  try {
    await saveDataFile(dataFile, updated);
  } catch {
    sendError(res, 500, "The data file could not be saved.");
    return;
  }
  sendJson(res, 200, updated);
}

// PUT /api/practices/:id: edits a practice. Unknown id → 404. Reads the data
// file on every request, saves atomically on success, and responds with the
// full updated data. Errors change nothing.
async function handleUpdatePractice(req, res, dataFile, idRaw) {
  const body = await parseJsonBody(req, res);
  if (body === null) {
    return;
  }

  if (!isIntegerSegment(idRaw)) {
    sendError(res, 400, "The practice id must be an integer.");
    return;
  }
  const id = Number(idRaw);

  const { practice, error } = validatePracticeBody(body);
  if (error) {
    sendError(res, 400, error);
    return;
  }

  let data;
  try {
    data = await readDataFile(dataFile);
  } catch (readError) {
    sendError(res, 400, readError.message);
    return;
  }

  const index = data.practices.findIndex((p) => p.id === id);
  if (index === -1) {
    sendError(res, 404, "Unknown practice id.");
    return;
  }

  const practices = data.practices.map((p, i) =>
    i === index ? { ...p, ...practice } : p
  );
  const updated = { ...data, practices };
  try {
    await saveDataFile(dataFile, updated);
  } catch {
    sendError(res, 500, "The data file could not be saved.");
    return;
  }
  sendJson(res, 200, updated);
}

// DELETE /api/practices/:id: deletes a practice and its deliveries (cascade).
// Unknown id → 404. Reads the data file on every request, saves atomically
// on success, and responds with the full updated data. Errors change nothing.
async function handleDeletePractice(req, res, dataFile, idRaw) {
  // Keep the body guard consistent with POST even though DELETE has no body.
  const rawBody = await readRequestBody(req);
  if (rawBody === null) {
    sendError(res, 400, "Request body is too large.");
    return;
  }

  if (!isIntegerSegment(idRaw)) {
    sendError(res, 400, "The practice id must be an integer.");
    return;
  }
  const id = Number(idRaw);

  let data;
  try {
    data = await readDataFile(dataFile);
  } catch (readError) {
    sendError(res, 400, readError.message);
    return;
  }

  const exists = data.practices.some((p) => p.id === id);
  if (!exists) {
    sendError(res, 404, "Unknown practice id.");
    return;
  }

  const updated = {
    ...data,
    practices: data.practices.filter((p) => p.id !== id),
    deliveries: data.deliveries.filter((d) => d.practiceId !== id),
  };
  try {
    await saveDataFile(dataFile, updated);
  } catch {
    sendError(res, 500, "The data file could not be saved.");
    return;
  }
  sendJson(res, 200, updated);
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
      if (req.method === "POST" && pathname === "/api/deliveries") {
        await handleCreateDelivery(req, res, dataFile);
        return;
      }
      if (req.method === "POST" && pathname === "/api/students") {
        await handleCreateStudent(req, res, dataFile);
        return;
      }
      if (req.method === "POST" && pathname === "/api/practices") {
        await handleCreatePractice(req, res, dataFile);
        return;
      }
      if (req.method === "PUT") {
        const studentMatch = /^\/api\/students\/([^/]*)$/.exec(pathname);
        if (studentMatch) {
          await handleUpdateStudent(req, res, dataFile, studentMatch[1]);
          return;
        }
        const practiceMatch = /^\/api\/practices\/([^/]*)$/.exec(pathname);
        if (practiceMatch) {
          await handleUpdatePractice(req, res, dataFile, practiceMatch[1]);
          return;
        }
      }
      if (req.method === "DELETE") {
        const match = /^\/api\/deliveries\/([^/]*)\/([^/]*)$/.exec(pathname);
        if (match) {
          await handleDeleteDelivery(req, res, dataFile, match[1], match[2]);
          return;
        }
        const studentMatch = /^\/api\/students\/([^/]*)$/.exec(pathname);
        if (studentMatch) {
          await handleDeleteStudent(req, res, dataFile, studentMatch[1]);
          return;
        }
        const practiceMatch = /^\/api\/practices\/([^/]*)$/.exec(pathname);
        if (practiceMatch) {
          await handleDeletePractice(req, res, dataFile, practiceMatch[1]);
          return;
        }
      }
      // Any other /api route is unknown.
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
