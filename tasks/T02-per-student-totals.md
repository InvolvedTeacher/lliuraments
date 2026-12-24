# T02 · Per-student totals

Depends on: T01

## Goal

The teacher can see, in each student's row of the table, how many practices that student has delivered on time, delivered late, and still has pending.

## Context

T01 created the read-only grid: `server.js` with `GET /api/data`, `webs/lliuraments.js` with the pure logic, and `webs/index.html` with the student × practice table. This task adds a totals column to each student's row. The counts are derived from the deliveries, never stored. The page follows the `project-design` skill.

## Do not

- Do not add any dependency.
- Do not modify `server.js` or any API route: the totals are derived on the page from the data `GET /api/data` already returns.
- Do not implement per-practice totals: they belong to T03.
- Do not make any cell editable or add any form: editing belongs to later tasks.
- Do not modify `data/lliuraments.json` from the tests.

## Acceptance criteria

1. **Server**: no change. `GET /api/data` (no request body) still responds with 200 and the JSON body `{ "practices": [...], "students": [...], "deliveries": [...] }`; an unknown `/api` route still responds with 404 and the body `{ "error": "message" }`.
2. **Logic**: `webs/lliuraments.js` exports `studentTotals(deliveries, studentId, practiceCount)`, which takes the deliveries array, the student id, and the total number of practices, and returns an object `{ done, late, pending }` with integer counts: `done` = deliveries of that student with `date <= dueDate` of the practice, `late` = deliveries with `date > dueDate`, `pending` = `practiceCount - done - late`.
3. **Page**: each student's row shows, after the practice columns, three cells with the exact headers `Lliurat`, `Tard`, `Pendent` and the integer counts for that student. The rest of the page is unchanged from T01: the same `h1` `Lliuraments`, the same `h2` `Lliuraments per alumne`, the same state texts `Lliurat`, `Tard`, `Pendent` in the cells, and the same loading and error messages `Carregant dades...` and `No s'han pogut carregar les dades.`. All text that comes from data is inserted with `textContent`.
4. **Tests**: `npm test` passes. `tests/lliuraments.test.mjs` tests `studentTotals` (a student with one on-time delivery, one late delivery, and the rest pending; a student with no deliveries at all). `tests/api.test.mjs` keeps the T01 tests passing: `GET /api/data` → 200 with the three keys, unknown `/api` route → 404 with an `error` body.

## Tests

- `tests/lliuraments.test.mjs`: `studentTotals` with a mixed student (done + late + pending) and with a student without deliveries; counts are integers and `done + late + pending === practiceCount`.
- `tests/api.test.mjs`: the T01 API tests still pass unchanged (`GET /api/data` → 200, unknown route → 404). No test modifies `data/lliuraments.json`.