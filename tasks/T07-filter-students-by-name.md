# T07 · Filter the students table by name

Depends on: T01

## Goal

The teacher can filter the students grid by name: a text field shows only the rows whose student name contains the typed text (case- and accent-insensitive), and clearing the field restores the full list.

## Context

GitHub issue #1 ("Filtrar la taula d'alumnes pel nom") in `InvolvedTeacher/lliuraments`. T01 created the read-only grid: `webs/index.html` with the student × practice table and `webs/main.js` rendering it from `GET /api/data`. This task adds a display-only name filter to that grid. The matching logic is a pure function in `webs/lliuraments.js` so it is verified by `npm test`; the page wiring in `webs/main.js` uses it. The filter never contacts the server and never modifies `data/lliuraments.json`.

## Do not

- Do not add any dependency; the web is plain HTML/CSS/JS.
- Do not create any file outside `webs/index.html`, `webs/styles.css`, `webs/main.js`, `webs/lliuraments.js`, and `tests/lliuraments.test.mjs`.
- Do not add or change any server route or API behavior: the filter is display-only.
- Do not change the existing totals calculations or the rest of the grid.
- Do not modify `data/lliuraments.json` from the tests.

## Acceptance criteria

1. **Logic**: `webs/lliuraments.js` exports `filterStudents(students, query)`, which returns a new array with the students whose `name` contains `query` as a partial match, case-insensitively and accent-insensitively (normalize both sides with NFD and strip combining marks before comparing). An empty or whitespace-only `query` returns all students. The original order is preserved and the input array is never mutated.
2. **Page**: the grid card (`Lliuraments per alumne`) contains a text input with a visible label (e.g. `Cerca per nom`). Typing in it filters the rows with `filterStudents` without reloading the page. When no student matches, the card shows the exact message `Cap alumne coincideix amb la cerca` instead of an empty table body. Clearing the input shows all students again. The filter stays active after data changes (adding a student, marking a delivery). The per-practice totals row keeps the same values as before filtering.
3. **Tests**: `npm test` passes. `tests/lliuraments.test.mjs` tests `filterStudents`: empty query → all students; whitespace-only query → all students; partial match; case-insensitive match; accent-insensitive match (`nuria` matches `Núria Vidal`); no match → empty array; original order preserved; input array not mutated.

## Tests

- `tests/lliuraments.test.mjs` (node:test + node:assert): `filterStudents` with an empty query, a whitespace-only query, a partial match, a case-insensitive query, an accent-insensitive query, a query with no match, order preservation, and non-mutation of the input array. No test modifies `data/lliuraments.json`.