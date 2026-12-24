import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { createServer } from "../server.js";

const REAL_DATA_FILE = fileURLToPath(new URL("../data/lliuraments.json", import.meta.url));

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
