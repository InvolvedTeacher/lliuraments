import test from "node:test";
import assert from "node:assert/strict";

import { cellState, formatDate } from "../webs/lliuraments.js";

const practice = { id: 1, title: "Calculator", dueDate: "2026-03-15" };

test("cellState: no delivery → pendent", () => {
  assert.equal(cellState(null, practice), "pendent");
});

test("cellState: date < dueDate → lliurat", () => {
  const delivery = { studentId: 1, practiceId: 1, date: "2026-03-12" };
  assert.equal(cellState(delivery, practice), "lliurat");
});

test("cellState: date === dueDate → lliurat", () => {
  const delivery = { studentId: 1, practiceId: 1, date: "2026-03-15" };
  assert.equal(cellState(delivery, practice), "lliurat");
});

test("cellState: date > dueDate → tard", () => {
  const delivery = { studentId: 1, practiceId: 1, date: "2026-03-16" };
  assert.equal(cellState(delivery, practice), "tard");
});

test("formatDate: 2026-03-05 → 05/03/2026", () => {
  assert.equal(formatDate("2026-03-05"), "05/03/2026");
});
