# T03 · Per-practice totals

Depends on: T01

## Goal

The teacher can see, in each practice's column of the table, the delivery percentage and the days remaining until its due date, with an "overdue" state once the date has passed.

## Context

T01 created the read-only grid: `server.js` with `GET /api/data`, `webs/lliuraments.js` with the pure logic, and `webs/index.html` with the student × practice table. This task adds a totals row under the practice headers. The values are derived from the deliveries and the due dates, never stored. The page follows the `project-design` skill.

## Do not

- Do not add any dependency.
- Do not modify `server.js` or any API route: the totals are derived on the page from the data `GET /api/data` already returns.
- Do not implement per-student totals: they belong to T02.
- Do not make any cell editable or add any form: editing belongs to later tasks.
- Do not modify `data/lliuraments.json` from the tests.

## Acceptance criteria

1. **Server**: no change. `GET /api/data` (no request body) still responds with 200 and the JSON body `{ "practices": [...], "students": [...], "deliveries": [...] }`; an unknown `/api` route still responds with 404 and the body `{ "error": "message" }`.
2. **Logic**: `webs/lliuraments.js` exports `practiceTotals(deliveries, practiceId, studentCount)`, which takes the deliveries array, the practice id, and the total number of students, and returns an object `{ delivered, percentage }` where `delivered` is the integer count of deliveries for that practice and `percentage` is `Math.round(delivered / studentCount * 100)` (0 when `studentCount` is 0). It also exports `daysUntil(dueDate, today)`, which takes a `"YYYY-MM-DD"` due date and a `"YYYY-MM-DD"` reference date, and returns the integer number of days from `today` to `dueDate` (negative when `dueDate` is before `today`).
3. **Page**: under each practice column header, a row shows the delivery percentage with the exact text format `X% lliurat` (for example, `67% lliurat`) and the days remaining with the exact text `Queden X dies` when the due date is today or in the future, and `Endarrerida` when the due date has passed. The rest of the page is unchanged from T01: the same `h1` `Lliuraments`, the same `h2` `Lliuraments per alumne`, the same state texts `Lliurat`, `Tard`, `Pendent` in the cells, and the same loading and error messages `Carregant dades...` and `No s'han pogut carregar les dades.`. All text that comes from data is inserted with `textContent`.
4. **Tests**: `npm test` passes. `tests/lliuraments.test.mjs` tests `practiceTotals` (a practice with some deliveries and one with none; `studentCount` 0 → percentage 0) and `daysUntil` (future date → positive, `dueDate === today` → 0, past date → negative). `tests/api.test.mjs` keeps the T01 tests passing: `GET /api/data` → 200 with the three keys, unknown `/api` route → 404 with an `error` body.

## Tests

- `tests/lliuraments.test.mjs`: `practiceTotals` with deliveries, without deliveries, and with `studentCount` 0; `daysUntil` with a future date, the same day (0), and a past date (negative).
- `tests/api.test.mjs`: the T01 API tests still pass unchanged (`GET /api/data` → 200, unknown route → 404). No test modifies `data/lliuraments.json`.