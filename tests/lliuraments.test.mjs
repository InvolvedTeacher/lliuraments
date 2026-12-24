import test from "node:test";
import assert from "node:assert/strict";

import {
  cellState,
  daysUntil,
  filterStudents,
  formatDate,
  isValidIsoDate,
  nextId,
  practiceTotals,
  studentTotals,
} from "../webs/lliuraments.js";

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

// studentTotals tests
const practices = [
  { id: 1, title: "Calculator", dueDate: "2026-03-15" },
  { id: 2, title: "Portafoli", dueDate: "2026-03-20" },
  { id: 3, title: "API REST", dueDate: "2026-03-25" },
];

const deliveries = [
  { studentId: 1, practiceId: 1, date: "2026-03-12", dueDate: "2026-03-15" }, // on time
  { studentId: 1, practiceId: 2, date: "2026-03-22", dueDate: "2026-03-20" }, // late
  // practiceId 3: no delivery → pending
];

test("studentTotals: mixed student (done + late + pending)", () => {
  const totals = studentTotals(deliveries, 1, 3);
  assert.equal(totals.done, 1);
  assert.equal(totals.late, 1);
  assert.equal(totals.pending, 1);
  assert.equal(totals.done + totals.late + totals.pending, 3);
});

test("studentTotals: student with no deliveries", () => {
  const totals = studentTotals(deliveries, 999, 3);
  assert.equal(totals.done, 0);
  assert.equal(totals.late, 0);
  assert.equal(totals.pending, 3);
  assert.equal(totals.done + totals.late + totals.pending, 3);
});

test("studentTotals: counts are integers", () => {
  const totals = studentTotals(deliveries, 1, 3);
  assert.ok(Number.isInteger(totals.done));
  assert.ok(Number.isInteger(totals.late));
  assert.ok(Number.isInteger(totals.pending));
});

// practiceTotals tests
const practiceDeliveries = [
  { studentId: 1, practiceId: 1, date: "2026-03-12" },
  { studentId: 2, practiceId: 1, date: "2026-03-13" },
  { studentId: 3, practiceId: 1, date: "2026-03-14" },
  { studentId: 1, practiceId: 2, date: "2026-03-18" },
  // practiceId 3: no deliveries
];

test("practiceTotals: practice with some deliveries", () => {
  const totals = practiceTotals(practiceDeliveries, 1, 5);
  assert.equal(totals.delivered, 3);
  assert.equal(totals.percentage, 60);
  assert.ok(Number.isInteger(totals.delivered));
  assert.ok(Number.isInteger(totals.percentage));
});

test("practiceTotals: practice with no deliveries", () => {
  const totals = practiceTotals(practiceDeliveries, 3, 5);
  assert.equal(totals.delivered, 0);
  assert.equal(totals.percentage, 0);
});

test("practiceTotals: studentCount 0 → percentage 0", () => {
  const totals = practiceTotals(practiceDeliveries, 1, 0);
  assert.equal(totals.delivered, 3);
  assert.equal(totals.percentage, 0);
});

// daysUntil tests
test("daysUntil: future date → positive", () => {
  assert.equal(daysUntil("2026-03-20", "2026-03-15"), 5);
});

test("daysUntil: dueDate === today → 0", () => {
  assert.equal(daysUntil("2026-03-15", "2026-03-15"), 0);
});

test("daysUntil: past date → negative", () => {
  assert.equal(daysUntil("2026-03-10", "2026-03-15"), -5);
});

// isValidIsoDate tests
test("isValidIsoDate: valid date → true", () => {
  assert.equal(isValidIsoDate("2026-03-05"), true);
  assert.equal(isValidIsoDate("2024-02-29"), true); // leap year
  assert.equal(isValidIsoDate("2026-12-31"), true);
});

test("isValidIsoDate: wrong format → false", () => {
  assert.equal(isValidIsoDate("05/03/2026"), false);
  assert.equal(isValidIsoDate("2026-3-5"), false);
  assert.equal(isValidIsoDate("26-03-05"), false);
  assert.equal(isValidIsoDate("2026-03-05 "), false);
  assert.equal(isValidIsoDate(""), false);
});

test("isValidIsoDate: non-string → false", () => {
  assert.equal(isValidIsoDate(null), false);
  assert.equal(isValidIsoDate(42), false);
  assert.equal(isValidIsoDate(undefined), false);
  assert.equal(isValidIsoDate({}), false);
});

test("isValidIsoDate: impossible calendar date → false", () => {
  assert.equal(isValidIsoDate("2026-02-30"), false);
  assert.equal(isValidIsoDate("2026-02-29"), false); // not a leap year
  assert.equal(isValidIsoDate("2026-13-01"), false);
  assert.equal(isValidIsoDate("2026-00-10"), false);
  assert.equal(isValidIsoDate("2026-04-31"), false);
  assert.equal(isValidIsoDate("2026-01-00"), false);
});

// nextId tests
test("nextId: empty array → 1", () => {
  assert.equal(nextId([]), 1);
});

test("nextId: non-contiguous ids → max + 1", () => {
  const items = [{ id: 3 }, { id: 7 }, { id: 2 }];
  assert.equal(nextId(items), 8);
});

test("nextId: single item → id + 1", () => {
  assert.equal(nextId([{ id: 5 }]), 6);
});

// filterStudents tests
const students = [
  { id: 1, name: "Núria Vidal" },
  { id: 2, name: "Marc Puig" },
  { id: 3, name: "Laia Bosch" },
  { id: 4, name: "Jordi Soler" },
];

test("filterStudents: empty query → all students", () => {
  assert.deepEqual(filterStudents(students, ""), students);
});

test("filterStudents: whitespace-only query → all students", () => {
  assert.deepEqual(filterStudents(students, "   "), students);
});

test("filterStudents: partial match", () => {
  const result = filterStudents(students, "ia");
  assert.deepEqual(result.map((s) => s.name), ["Núria Vidal", "Laia Bosch"]);
});

test("filterStudents: case-insensitive match", () => {
  const result = filterStudents(students, "MARC");
  assert.deepEqual(result.map((s) => s.name), ["Marc Puig"]);
});

test("filterStudents: accent-insensitive match (nuria matches Núria Vidal)", () => {
  const result = filterStudents(students, "nuria");
  assert.deepEqual(result.map((s) => s.name), ["Núria Vidal"]);
});

test("filterStudents: no match → empty array", () => {
  assert.deepEqual(filterStudents(students, "zzz"), []);
});

test("filterStudents: original order preserved", () => {
  // "r" matches ids 1, 2 and 4 (non-contiguous), in their original order.
  const result = filterStudents(students, "r");
  assert.deepEqual(result.map((s) => s.id), [1, 2, 4]);
});

test("filterStudents: input array not mutated", () => {
  const input = students.map((s) => ({ ...s }));
  const snapshot = input.map((s) => ({ ...s }));
  filterStudents(input, "nuria");
  assert.deepEqual(input, snapshot);
  assert.equal(input.length, 4);
});
