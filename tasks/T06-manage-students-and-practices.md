# T06 · Manage students and practices

Depends on: T01

## Goal

The teacher can add, rename/edit and delete students and practices (deleting a student or practice removes its deliveries), with the table updating immediately.

## Context

T01 created the read-only grid: `server.js` with `GET /api/data`, `webs/lliuraments.js` with the pure logic, and `webs/index.html` with the student × practice table. This task adds the management endpoints and the page controls. The data model is in `PLAN.md` ("Data model"): ids are auto-incremented integers (max existing id + 1), and deleting a student or practice cascades — their deliveries are removed in the same operation. The server follows the rules of the `code-review` skill: it reads the data file on every request, saves on every change (first to a temporary file, then renames it), keeps no copy in memory, never accepts bodies larger than 100 kB, and every correct write responds with 200 and the full updated data. The page follows the `project-design` skill: the actions (`Edita`, `Esborra`) are small text-only buttons, the forms for adding elements come at the end of the page, and the table updates immediately after every change.

## Do not

- Do not add any dependency; the server uses only Node modules and the web is plain HTML/CSS/JS.
- Do not create any file outside `server.js`, `webs/index.html`, `webs/styles.css`, `webs/main.js`, `webs/lliuraments.js`, `tests/lliuraments.test.mjs`, and `tests/api.test.mjs`.
- Do not implement the marking or the undo of a delivery: they belong to T04 and T05.
- Do not modify `data/lliuraments.json` from the tests.

## Acceptance criteria

1. **Server**: six new routes, all saving the data file atomically (temporary file, then rename) and responding with 200 and the full updated data `{ "practices": [...], "students": [...], "deliveries": [...] }` on success: `POST /api/students` with `{ "name": "...", "group": "..." }` creates a student with the next integer id; `PUT /api/students/:id` with `{ "name": "...", "group": "..." }` edits that student; `DELETE /api/students/:id` deletes that student and its deliveries; `POST /api/practices` with `{ "title": "...", "dueDate": "YYYY-MM-DD" }` creates a practice with the next integer id; `PUT /api/practices/:id` with `{ "title": "...", "dueDate": "YYYY-MM-DD" }` edits that practice; `DELETE /api/practices/:id` deletes that practice and its deliveries. Invalid data responds with 400 and the body `{ "error": "message" }`: missing or empty `name`/`title`, a `dueDate` that is not a valid `YYYY-MM-DD` calendar date, malformed JSON, or a body larger than 100 kB. An unknown `:id` responds with 404 and the body `{ "error": "message" }`. `GET /api/data` still responds with 200 and the full snapshot.
2. **Logic**: `webs/lliuraments.js` exports `nextId(items)`, which takes an array of objects with an integer `id` field and returns the next integer id (max existing id + 1, or 1 when the array is empty). `server.js` imports it to assign the id of new students and practices.
3. **Page**: each student's row shows, next to the name, two small text-only buttons with the exact texts `Edita` and `Esborra`; each practice's header shows, below the title, the same two buttons. `Edita` opens a dialog with the editable fields (for a student: `Nom` and `Grup`; for a practice: `Títol` and `Data de lliurament`) and two buttons with the exact texts `Desa` and `Cancel·lar`. `Esborra` opens a confirmation dialog with the exact text `Segur que vols esborrar l'alumne?` (or `Segur que vols esborrar la pràctica?`) and two buttons with the exact texts `Esborra` and `Cancel·lar`; confirming removes the student or practice and its deliveries. At the end of the page, two forms: one with the `h2` `Afegeix un alumne` and the fields `Nom` and `Grup` with a button `Afegeix`, and one with the `h2` `Afegeix una pràctica` and the fields `Títol` and `Data de lliurament` with a button `Afegeix`. After every change the page redraws itself with the data the server responded with (no reload); if a request fails, the page shows the visible message `No s'han pogut desar les dades.` or `No s'han pogut esborrar les dades.`. The rest of the page is unchanged from T01: the same `h1` `Lliuraments`, the same `h2` `Lliuraments per alumne`, the same state texts `Lliurat`, `Tard`, `Pendent`, and the same loading and error messages `Carregant dades...` and `No s'han pogut carregar les dades.`. All text that comes from data is inserted with `textContent`.
4. **Tests**: `npm test` passes. `tests/lliuraments.test.mjs` tests `nextId` (an empty array → 1; ids `[3, 7, 2]` → 8). `tests/api.test.mjs` keeps the T01 tests passing and adds: `POST /api/students` and `POST /api/practices` → 200 with the new element and the next id, persisted in the temporary data file; `PUT /api/students/:id` and `PUT /api/practices/:id` → 200 with the edited element; `DELETE /api/students/:id` and `DELETE /api/practices/:id` → 200 with the element and its deliveries removed; invalid data → 400 with an `error` body; unknown id → 404 with an `error` body.

## Tests

- `tests/lliuraments.test.mjs` (node:test + node:assert): `nextId` with an empty array and with non-contiguous ids.
- `tests/api.test.mjs` (node:test + node:assert): the T01 API tests still pass; round-trip create/edit/delete of students and practices; cascade delete of deliveries; invalid data → 400; unknown id → 404. No test modifies `data/lliuraments.json`.