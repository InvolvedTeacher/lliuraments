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

// Sends a JSON request to the given URL with the given method.
function sendJsonRequest(base, method, url, body) {
  return fetch(`${base}${url}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

// Asserts that a response body is the full data snapshot shape.
function assertSnapshot(data) {
  assert.ok(Array.isArray(data.practices), "practices must be an array");
  assert.ok(Array.isArray(data.students), "students must be an array");
  assert.ok(Array.isArray(data.deliveries), "deliveries must be an array");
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

// T06: management of students and practices.

test("POST /api/students: valid data → 200 with the new student and the next id, persisted", async (t) => {
  const { base, dataFile } = await startTestServer(t, structuredClone(FIXTURE));

  const response = await sendJsonRequest(base, "POST", "/api/students", {
    name: "Joan P.",
    group: "2DAW",
  });
  assert.equal(response.status, 200);
  const data = await response.json();
  assertSnapshot(data);
  assert.deepEqual(data.students[data.students.length - 1], {
    id: 3,
    name: "Joan P.",
    group: "2DAW",
  });

  // The new student is persisted in the temporary data file.
  const persisted = JSON.parse(await readFile(dataFile, "utf8"));
  assert.deepEqual(persisted.students[persisted.students.length - 1], {
    id: 3,
    name: "Joan P.",
    group: "2DAW",
  });
});

test("POST /api/practices: valid data → 200 with the new practice and the next id, persisted", async (t) => {
  const { base, dataFile } = await startTestServer(t, structuredClone(FIXTURE));

  const response = await sendJsonRequest(base, "POST", "/api/practices", {
    title: "Xat",
    dueDate: "2026-04-01",
  });
  assert.equal(response.status, 200);
  const data = await response.json();
  assertSnapshot(data);
  assert.deepEqual(data.practices[data.practices.length - 1], {
    id: 3,
    title: "Xat",
    dueDate: "2026-04-01",
  });

  // The new practice is persisted in the temporary data file.
  const persisted = JSON.parse(await readFile(dataFile, "utf8"));
  assert.deepEqual(persisted.practices[persisted.practices.length - 1], {
    id: 3,
    title: "Xat",
    dueDate: "2026-04-01",
  });
});

test("PUT /api/students/:id: valid data → 200 with the edited student, persisted", async (t) => {
  const { base, dataFile } = await startTestServer(t, structuredClone(FIXTURE));

  const response = await sendJsonRequest(base, "PUT", "/api/students/1", {
    name: "Maria López",
    group: "2DAW-B",
  });
  assert.equal(response.status, 200);
  const data = await response.json();
  assertSnapshot(data);
  assert.deepEqual(data.students.find((s) => s.id === 1), {
    id: 1,
    name: "Maria López",
    group: "2DAW-B",
  });

  const persisted = JSON.parse(await readFile(dataFile, "utf8"));
  assert.deepEqual(persisted.students.find((s) => s.id === 1), {
    id: 1,
    name: "Maria López",
    group: "2DAW-B",
  });
});

test("PUT /api/practices/:id: valid data → 200 with the edited practice, persisted", async (t) => {
  const { base, dataFile } = await startTestServer(t, structuredClone(FIXTURE));

  const response = await sendJsonRequest(base, "PUT", "/api/practices/1", {
    title: "Calculadora",
    dueDate: "2026-03-16",
  });
  assert.equal(response.status, 200);
  const data = await response.json();
  assertSnapshot(data);
  assert.deepEqual(data.practices.find((p) => p.id === 1), {
    id: 1,
    title: "Calculadora",
    dueDate: "2026-03-16",
  });

  const persisted = JSON.parse(await readFile(dataFile, "utf8"));
  assert.deepEqual(persisted.practices.find((p) => p.id === 1), {
    id: 1,
    title: "Calculadora",
    dueDate: "2026-03-16",
  });
});

test("DELETE /api/students/:id: → 200 with the student and its deliveries removed, persisted", async (t) => {
  const { base, dataFile } = await startTestServer(t, structuredClone(FIXTURE));

  // Mark deliveries for both students so the cascade can be checked.
  const first = await postDelivery(base, {
    studentId: 1,
    practiceId: 1,
    date: "2026-03-12",
  });
  assert.equal(first.status, 200);
  const second = await postDelivery(base, {
    studentId: 2,
    practiceId: 1,
    date: "2026-03-13",
  });
  assert.equal(second.status, 200);

  const response = await fetch(`${base}/api/students/1`, { method: "DELETE" });
  assert.equal(response.status, 200);
  const data = await response.json();
  assertSnapshot(data);
  assert.equal(
    data.students.some((s) => s.id === 1),
    false,
    "the student must be removed"
  );
  assert.deepEqual(
    data.deliveries,
    [{ studentId: 2, practiceId: 1, date: "2026-03-13" }],
    "only the deliveries of the deleted student must be removed"
  );

  const persisted = JSON.parse(await readFile(dataFile, "utf8"));
  assert.equal(
    persisted.students.some((s) => s.id === 1),
    false
  );
  assert.deepEqual(persisted.deliveries, [
    { studentId: 2, practiceId: 1, date: "2026-03-13" },
  ]);
});

test("DELETE /api/practices/:id: → 200 with the practice and its deliveries removed, persisted", async (t) => {
  const { base, dataFile } = await startTestServer(t, structuredClone(FIXTURE));

  // Mark deliveries for both practices so the cascade can be checked.
  const first = await postDelivery(base, {
    studentId: 1,
    practiceId: 1,
    date: "2026-03-12",
  });
  assert.equal(first.status, 200);
  const second = await postDelivery(base, {
    studentId: 1,
    practiceId: 2,
    date: "2026-03-18",
  });
  assert.equal(second.status, 200);

  const response = await fetch(`${base}/api/practices/1`, { method: "DELETE" });
  assert.equal(response.status, 200);
  const data = await response.json();
  assertSnapshot(data);
  assert.equal(
    data.practices.some((p) => p.id === 1),
    false,
    "the practice must be removed"
  );
  assert.deepEqual(
    data.deliveries,
    [{ studentId: 1, practiceId: 2, date: "2026-03-18" }],
    "only the deliveries of the deleted practice must be removed"
  );

  const persisted = JSON.parse(await readFile(dataFile, "utf8"));
  assert.equal(
    persisted.practices.some((p) => p.id === 1),
    false
  );
  assert.deepEqual(persisted.deliveries, [
    { studentId: 1, practiceId: 2, date: "2026-03-18" },
  ]);
});

test("POST/PUT students and practices: invalid data → 400 with an error body", async (t) => {
  const { base, dataFile } = await startTestServer(t, structuredClone(FIXTURE));

  const invalidStudentBodies = [
    {}, // missing name
    { name: "", group: "2DAW" }, // empty name
    { name: "   ", group: "2DAW" }, // whitespace-only name
    { name: 42, group: "2DAW" }, // non-string name
    { group: "2DAW" }, // missing name
  ];

  for (const body of invalidStudentBodies) {
    const response = await sendJsonRequest(base, "POST", "/api/students", body);
    assert.equal(response.status, 400, `expected 400 for ${JSON.stringify(body)}`);
    const errorBody = await response.json();
    assert.equal(typeof errorBody.error, "string");
    assert.ok(errorBody.error.length > 0);
  }

  const invalidPracticeBodies = [
    {}, // missing title and dueDate
    { title: "", dueDate: "2026-04-01" }, // empty title
    { title: "Xat", dueDate: "2026-02-30" }, // impossible date
    { title: "Xat", dueDate: "05/04/2026" }, // wrong format
    { title: "Xat" }, // missing dueDate
    { title: "Xat", dueDate: "2026-4-1" }, // wrong format
  ];

  for (const body of invalidPracticeBodies) {
    const response = await sendJsonRequest(base, "POST", "/api/practices", body);
    assert.equal(response.status, 400, `expected 400 for ${JSON.stringify(body)}`);
    const errorBody = await response.json();
    assert.equal(typeof errorBody.error, "string");
    assert.ok(errorBody.error.length > 0);
  }

  // Malformed JSON and oversized bodies.
  const malformed = await sendJsonRequest(base, "POST", "/api/students", "{ not valid json");
  assert.equal(malformed.status, 400);
  const malformedBody = await malformed.json();
  assert.equal(typeof malformedBody.error, "string");

  const bigBody = JSON.stringify({
    name: "Joan P.",
    group: "2DAW",
    padding: "x".repeat(100 * 1024),
  });
  const tooLarge = await sendJsonRequest(base, "POST", "/api/students", bigBody);
  assert.equal(tooLarge.status, 400);
  const tooLargeBody = await tooLarge.json();
  assert.equal(typeof tooLargeBody.error, "string");

  // Invalid PUT bodies.
  const invalidPut = await sendJsonRequest(base, "PUT", "/api/students/1", {
    name: "",
  });
  assert.equal(invalidPut.status, 400);
  const invalidPutBody = await invalidPut.json();
  assert.equal(typeof invalidPutBody.error, "string");

  const invalidPutPractice = await sendJsonRequest(base, "PUT", "/api/practices/1", {
    title: "Xat",
    dueDate: "2026-02-30",
  });
  assert.equal(invalidPutPractice.status, 400);
  const invalidPutPracticeBody = await invalidPutPractice.json();
  assert.equal(typeof invalidPutPracticeBody.error, "string");

  // Nothing changed.
  const persisted = JSON.parse(await readFile(dataFile, "utf8"));
  assert.deepEqual(persisted.students, FIXTURE.students);
  assert.deepEqual(persisted.practices, FIXTURE.practices);
});

test("PUT/DELETE students and practices: unknown id → 404 with an error body", async (t) => {
  const { base, dataFile } = await startTestServer(t, structuredClone(FIXTURE));

  const unknownStudentPut = await sendJsonRequest(base, "PUT", "/api/students/999", {
    name: "Joan P.",
    group: "2DAW",
  });
  assert.equal(unknownStudentPut.status, 404);
  const studentPutError = await unknownStudentPut.json();
  assert.equal(typeof studentPutError.error, "string");
  assert.ok(studentPutError.error.length > 0);

  const unknownStudentDelete = await fetch(`${base}/api/students/999`, {
    method: "DELETE",
  });
  assert.equal(unknownStudentDelete.status, 404);
  const studentDeleteError = await unknownStudentDelete.json();
  assert.equal(typeof studentDeleteError.error, "string");
  assert.ok(studentDeleteError.error.length > 0);

  const unknownPracticePut = await sendJsonRequest(base, "PUT", "/api/practices/999", {
    title: "Xat",
    dueDate: "2026-04-01",
  });
  assert.equal(unknownPracticePut.status, 404);
  const practicePutError = await unknownPracticePut.json();
  assert.equal(typeof practicePutError.error, "string");
  assert.ok(practicePutError.error.length > 0);

  const unknownPracticeDelete = await fetch(`${base}/api/practices/999`, {
    method: "DELETE",
  });
  assert.equal(unknownPracticeDelete.status, 404);
  const practiceDeleteError = await unknownPracticeDelete.json();
  assert.equal(typeof practiceDeleteError.error, "string");
  assert.ok(practiceDeleteError.error.length > 0);

  // Non-integer ids → 400.
  const nonIntegerPut = await sendJsonRequest(base, "PUT", "/api/students/abc", {
    name: "Joan P.",
    group: "2DAW",
  });
  assert.equal(nonIntegerPut.status, 400);
  const nonIntegerDelete = await fetch(`${base}/api/practices/1.5`, {
    method: "DELETE",
  });
  assert.equal(nonIntegerDelete.status, 400);

  // Nothing changed.
  const persisted = JSON.parse(await readFile(dataFile, "utf8"));
  assert.deepEqual(persisted.students, FIXTURE.students);
  assert.deepEqual(persisted.practices, FIXTURE.practices);
});
