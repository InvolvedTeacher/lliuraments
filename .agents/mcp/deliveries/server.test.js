// Tests for the pure logic of the deliveries MCP server.
// They use sample data defined here and never read or modify
// data/lliuraments.json.

import test from "node:test";
import assert from "node:assert/strict";

import {
  listPending,
  isValidDate,
  validateNewDelivery,
  addDelivery,
  removeDelivery
} from "./server.js";

// Sample data with the same shape as data/lliuraments.json.
function sampleData() {
  return {
    practices: [
      { id: 1, title: "Calculator en JavaScript", dueDate: "2026-09-15" },
      { id: 2, title: "Portafoli web", dueDate: "2026-10-20" },
      { id: 3, title: "API REST amb Node", dueDate: "2026-12-15" }
    ],
    students: [
      { id: 1, name: "Marta Puig", group: "2DAW-A" },
      { id: 2, name: "Biel Ferrer", group: "2DAW-A" },
      { id: 3, name: "Laia Serrat", group: "2DAW-B" }
    ],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-09-12" },
      { studentId: 2, practiceId: 1, date: "2026-09-15" }
    ]
  };
}

test("listPending returns the missing practices of every student", () => {
  const pending = listPending(sampleData());
  assert.equal(pending.length, 3);
  assert.deepEqual(pending[0], {
    studentId: 1,
    name: "Marta Puig",
    group: "2DAW-A",
    pending: [
      { practiceId: 2, title: "Portafoli web", dueDate: "2026-10-20" },
      { practiceId: 3, title: "API REST amb Node", dueDate: "2026-12-15" }
    ]
  });
  assert.deepEqual(pending[2].pending.map((p) => p.practiceId), [1, 2, 3]);
});

test("listPending filters students by group", () => {
  const pending = listPending(sampleData(), "2DAW-B");
  assert.equal(pending.length, 1);
  assert.equal(pending[0].name, "Laia Serrat");
});

test("listPending returns an empty list for an unknown group", () => {
  assert.deepEqual(listPending(sampleData(), "2DAM"), []);
});

test("isValidDate accepts real dates in YYYY-MM-DD format", () => {
  assert.equal(isValidDate("2026-09-15"), true);
  assert.equal(isValidDate("2024-02-29"), true); // leap year
});

test("isValidDate rejects wrong formats", () => {
  assert.equal(isValidDate("2026-9-5"), false);
  assert.equal(isValidDate("15-09-2026"), false);
  assert.equal(isValidDate("2026-09-15 "), false);
  assert.equal(isValidDate(""), false);
  assert.equal(isValidDate(20260915), false);
});

test("isValidDate rejects dates that do not exist", () => {
  assert.equal(isValidDate("2026-02-30"), false);
  assert.equal(isValidDate("2025-02-29"), false); // not a leap year
  assert.equal(isValidDate("2026-13-01"), false);
  assert.equal(isValidDate("2026-00-10"), false);
  assert.equal(isValidDate("2026-04-31"), false);
});

test("validateNewDelivery accepts a valid delivery", () => {
  assert.equal(
    validateNewDelivery(sampleData(), {
      studentId: 3,
      practiceId: 2,
      date: "2026-10-25"
    }),
    null
  );
});

test("validateNewDelivery reports an unknown student", () => {
  const error = validateNewDelivery(sampleData(), {
    studentId: 99,
    practiceId: 1,
    date: "2026-10-25"
  });
  assert.match(error, /Student 99 does not exist/);
});

test("validateNewDelivery reports an unknown practice", () => {
  const error = validateNewDelivery(sampleData(), {
    studentId: 1,
    practiceId: 99,
    date: "2026-10-25"
  });
  assert.match(error, /Practice 99 does not exist/);
});

test("validateNewDelivery reports an invalid date", () => {
  const error = validateNewDelivery(sampleData(), {
    studentId: 1,
    practiceId: 3,
    date: "2026-02-30"
  });
  assert.match(error, /not a real date in YYYY-MM-DD format/);
});

test("validateNewDelivery reports an already delivered practice", () => {
  const error = validateNewDelivery(sampleData(), {
    studentId: 1,
    practiceId: 1,
    date: "2026-10-25"
  });
  assert.match(error, /already delivered practice 1/);
});

test("addDelivery appends the delivery to the data", () => {
  const data = sampleData();
  const result = addDelivery(data, {
    studentId: 3,
    practiceId: 2,
    date: "2026-10-25"
  });
  assert.deepEqual(result.delivery, {
    studentId: 3,
    practiceId: 2,
    date: "2026-10-25"
  });
  assert.deepEqual(data.deliveries.at(-1), result.delivery);
  assert.equal(data.deliveries.length, 3);
});

test("addDelivery does not modify the data when validation fails", () => {
  const data = sampleData();
  const before = structuredClone(data);
  const result = addDelivery(data, {
    studentId: 99,
    practiceId: 1,
    date: "2026-10-25"
  });
  assert.ok(result.error);
  assert.deepEqual(data, before);
});

test("removeDelivery removes an existing delivery", () => {
  const data = sampleData();
  const result = removeDelivery(data, { studentId: 1, practiceId: 1 });
  assert.deepEqual(result.removed, {
    studentId: 1,
    practiceId: 1,
    date: "2026-09-12"
  });
  assert.equal(data.deliveries.length, 1);
});

test("removeDelivery reports a missing delivery and keeps the data", () => {
  const data = sampleData();
  const before = structuredClone(data);
  const result = removeDelivery(data, { studentId: 3, practiceId: 2 });
  assert.match(result.error, /Delivery not found/);
  assert.deepEqual(data, before);
});