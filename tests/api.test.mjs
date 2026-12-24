import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { createServer } from "../server.js";

const REAL_DATA_FILE = fileURLToPath(new URL("../data/lliuraments.json", import.meta.url));

// Deterministic fixture used by the POST tests; the real data file is never
// modified.
const FIXTURE = {
  practices: [
    { id: 1, title: "Calculator", dueDate: "2026-03-15" },
    { id: 2, title: "Portafoli", dueDate: "2026-03-20" },
  ],
  students: [
    { id: 1, name: "Maria G.", group: "2DAW" },
    { id: 2, name: "Pau S.", group: "2DAW" },
  ],
  deliveries: [],
};

// Creates a temporary copy of the given data, starts the server on port 0
// and registers cleanup. Returns the base URL and the temporary data file.
async function startTestServer(t, initialData) {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-api-"));
  const dataFile = join(dir, "lliuraments.json");
  await writeFile(dataFile, JSON.stringify(initialData));

  const server = createServer(dataFile);
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await rm(dir, { recursive: true, force: true });
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  return { base: `http://127.0.0.1:${port}`, dataFile };
}

function postDelivery(base, body) {
  return fetch(`${base}/api/deliveries`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function deleteDelivery(base, studentId, practiceId) {
  return fetch(`${base}/api/deliveries/${studentId}/${practiceId}`, {
    method: "DELETE",
  });
}

test("GET /api/data returns the snapshot; unknown /api route returns 404", async (t) => {
  // Temporary copy of the data; the real data file is never modified.
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-api-"));
  const dataFile = join(dir, "lliuraments.json");
  if (existsSync(REAL_DATA_FILE)) {
    const content = await readFile(REAL_DATA_FILE, "utf8");
    await writeFile(dataFile, content);
  } else {
    await writeFile(
      dataFile,
      JSON.stringify({ practices: [], students: [], deliveries: [] })
    );
  }

  const server = createServer(dataFile);
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await rm(dir, { recursive: true, force: true });
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  const response = await fetch(`${base}/api/data`, { cache: "no-store" });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.ok(Array.isArray(data.practices), "practices must be an array");
  assert.ok(Array.isArray(data.students), "students must be an array");
  assert.ok(Array.isArray(data.deliveries), "deliveries must be an array");

  const notFound = await fetch(`${base}/api/unknown`);
  assert.equal(notFound.status, 404);
  const errorBody = await notFound.json();
  assert.equal(typeof errorBody.error, "string");
  assert.ok(errorBody.error.length > 0);
});

test("POST /api/deliveries: valid data → 200 with the full updated data, persisted", async (t) => {
  const { base, dataFile } = await startTestServer(t, structuredClone(FIXTURE));

  const response = await postDelivery(base, {
    studentId: 1,
    practiceId: 1,
    date: "2026-03-12",
  });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.ok(Array.isArray(data.practices), "practices must be an array");
  assert.ok(Array.isArray(data.students), "students must be an array");
  assert.ok(Array.isArray(data.deliveries), "deliveries must be an array");
  assert.deepEqual(data.deliveries, [
    { studentId: 1, practiceId: 1, date: "2026-03-12" },
  ]);

  // The delivery is persisted in the temporary data file.
  const persisted = JSON.parse(await readFile(dataFile, "utf8"));
  assert.deepEqual(persisted.deliveries, [
    { studentId: 1, practiceId: 1, date: "2026-03-12" },
  ]);
});

test("POST /api/deliveries: invalid data → 400 with an error body", async (t) => {
  const { base, dataFile } = await startTestServer(t, structuredClone(FIXTURE));

  const invalidBodies = [
    { studentId: 1, practiceId: 1, date: "2026-02-30" }, // impossible date
    { studentId: 1, practiceId: 1, date: "05/03/2026" }, // wrong format
    { studentId: 1, practiceId: 1 }, // missing date
    { practiceId: 1, date: "2026-03-12" }, // missing studentId
    { studentId: 1, date: "2026-03-12" }, // missing practiceId
    { studentId: "1", practiceId: 1, date: "2026-03-12" }, // non-integer id
    { studentId: 1, practiceId: 1.5, date: "2026-03-12" }, // non-integer id
    "{ not valid json", // malformed JSON
  ];

  for (const body of invalidBodies) {
    const response = await postDelivery(base, body);
    assert.equal(response.status, 400, `expected 400 for ${JSON.stringify(body)}`);
    const errorBody = await response.json();
    assert.equal(typeof errorBody.error, "string");
    assert.ok(errorBody.error.length > 0);
  }

  // Nothing changed.
  const persisted = JSON.parse(await readFile(dataFile, "utf8"));
  assert.deepEqual(persisted.deliveries, []);
});

test("POST /api/deliveries: body larger than 100 kB → 400", async (t) => {
  const { base, dataFile } = await startTestServer(t, structuredClone(FIXTURE));

  const bigBody = JSON.stringify({
    studentId: 1,
    practiceId: 1,
    date: "2026-03-12",
    padding: "x".repeat(100 * 1024),
  });
  const response = await postDelivery(base, bigBody);
  assert.equal(response.status, 400);
  const errorBody = await response.json();
  assert.equal(typeof errorBody.error, "string");
  assert.ok(errorBody.error.length > 0);

  const persisted = JSON.parse(await readFile(dataFile, "utf8"));
  assert.deepEqual(persisted.deliveries, []);
});

test("POST /api/deliveries: unknown studentId or practiceId → 404", async (t) => {
  const { base, dataFile } = await startTestServer(t, structuredClone(FIXTURE));

  const unknownStudent = await postDelivery(base, {
    studentId: 999,
    practiceId: 1,
    date: "2026-03-12",
  });
  assert.equal(unknownStudent.status, 404);
  const studentError = await unknownStudent.json();
  assert.equal(typeof studentError.error, "string");
  assert.ok(studentError.error.length > 0);

  const unknownPractice = await postDelivery(base, {
    studentId: 1,
    practiceId: 999,
    date: "2026-03-12",
  });
  assert.equal(unknownPractice.status, 404);
  const practiceError = await unknownPractice.json();
  assert.equal(typeof practiceError.error, "string");
  assert.ok(practiceError.error.length > 0);

  const persisted = JSON.parse(await readFile(dataFile, "utf8"));
  assert.deepEqual(persisted.deliveries, []);
});

test("POST /api/deliveries: second mark of the same pair → 409, data unchanged", async (t) => {
  const { base, dataFile } = await startTestServer(t, structuredClone(FIXTURE));

  const first = await postDelivery(base, {
    studentId: 1,
    practiceId: 1,
    date: "2026-03-12",
  });
  assert.equal(first.status, 200);

  const second = await postDelivery(base, {
    studentId: 1,
    practiceId: 1,
    date: "2026-03-13",
  });
  assert.equal(second.status, 409);
  const errorBody = await second.json();
  assert.equal(typeof errorBody.error, "string");
  assert.ok(errorBody.error.length > 0);

  // The data is unchanged: still the first delivery.
  const persisted = JSON.parse(await readFile(dataFile, "utf8"));
  assert.deepEqual(persisted.deliveries, [
    { studentId: 1, practiceId: 1, date: "2026-03-12" },
  ]);
});

test("DELETE /api/deliveries/:studentId/:practiceId: existing pair → 200 with the full updated data, persisted", async (t) => {
  const { base, dataFile } = await startTestServer(t, structuredClone(FIXTURE));

  // Mark a delivery first so the pair exists.
  const marked = await postDelivery(base, {
    studentId: 1,
    practiceId: 1,
    date: "2026-03-12",
  });
  assert.equal(marked.status, 200);

  const response = await deleteDelivery(base, 1, 1);
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.ok(Array.isArray(data.practices), "practices must be an array");
  assert.ok(Array.isArray(data.students), "students must be an array");
  assert.ok(Array.isArray(data.deliveries), "deliveries must be an array");
  assert.deepEqual(data.deliveries, [], "the delivery must be removed");

  // The removal is persisted in the temporary data file.
  const persisted = JSON.parse(await readFile(dataFile, "utf8"));
  assert.deepEqual(persisted.deliveries, []);
});

test("DELETE /api/deliveries/:studentId/:practiceId: unknown pair → 404 with an error body", async (t) => {
  const { base, dataFile } = await startTestServer(t, structuredClone(FIXTURE));

  const response = await deleteDelivery(base, 999, 999);
  assert.equal(response.status, 404);
  const errorBody = await response.json();
  assert.equal(typeof errorBody.error, "string");
  assert.ok(errorBody.error.length > 0);

  // Nothing changed.
  const persisted = JSON.parse(await readFile(dataFile, "utf8"));
  assert.deepEqual(persisted.deliveries, []);
});

test("DELETE /api/deliveries/:studentId/:practiceId: non-integer id → 400 with an error body", async (t) => {
  const { base, dataFile } = await startTestServer(t, structuredClone(FIXTURE));

  const invalidPaths = [
    ["abc", "1"],
    ["1", "abc"],
    ["1.5", "1"],
    ["1", "2.5"],
    ["", "1"],
    ["1", ""],
  ];

  for (const [studentId, practiceId] of invalidPaths) {
    const response = await deleteDelivery(base, studentId, practiceId);
    assert.equal(
      response.status,
      400,
      `expected 400 for /api/deliveries/${studentId}/${practiceId}`
    );
    const errorBody = await response.json();
    assert.equal(typeof errorBody.error, "string");
    assert.ok(errorBody.error.length > 0);
  }

  // Nothing changed.
  const persisted = JSON.parse(await readFile(dataFile, "utf8"));
  assert.deepEqual(persisted.deliveries, []);
});
