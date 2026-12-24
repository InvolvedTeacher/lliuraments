# T04 · Mark a delivery

Depends on: T01

## Goal

The teacher can click an empty (pending) cell of the table, pick the submission date in a date picker, and the cell becomes locked as done on time or late. Clicking a locked cell offers no way to edit it directly.

## Context

T01 created the read-only grid: `server.js` with `GET /api/data`, `webs/lliuraments.js` with the pure logic (`cellState`, `formatDate`), and `webs/index.html` with the student × practice table. This task adds the first write endpoint and makes the pending cells interactive. The delivery is stored in `data/lliuraments.json` as `{ studentId, practiceId, date }`; the cell state stays derived (never stored): `date <= dueDate` → done on time, `date > dueDate` → late. The server follows the rules of the `code-review` skill: it reads the data file on every request, saves on every change (first to a temporary file, then renames it), keeps no copy in memory, never accepts bodies larger than 100 kB, and every correct write responds with 200 and the full updated data. The page follows the `project-design` skill.

## Do not

- Do not add any dependency; the server uses only Node modules and the web is plain HTML/CSS/JS.
- Do not create any file outside `server.js`, `webs/index.html`, `webs/styles.css`, `webs/main.js`, `webs/lliuraments.js`, `tests/lliuraments.test.mjs`, and `tests/api.test.mjs`.
- Do not implement the undo of a delivery: it belongs to T05.
- Do not implement the management of students and practices: it belongs to T06.
- Do not modify `data/lliuraments.json` from the tests.

## Acceptance criteria

1. **Server**: `POST /api/deliveries` with the JSON body `{ "studentId": <integer>, "practiceId": <integer>, "date": "YYYY-MM-DD" }` creates the delivery, saves the data file atomically (temporary file, then rename), and responds with 200 and the full updated data `{ "practices": [...], "students": [...], "deliveries": [...] }` including the new delivery. Invalid data responds with 400 and the body `{ "error": "message" }`: missing or non-integer `studentId` or `practiceId`, missing `date`, a `date` that is not a valid `YYYY-MM-DD` calendar date, malformed JSON, or a body larger than 100 kB. An unknown `studentId` or `practiceId` responds with 404 and the body `{ "error": "message" }`. If a delivery already exists for the same `(studentId, practiceId)` pair, the request responds with 409 and the body `{ "error": "message" }` and changes nothing. `GET /api/data` still responds with 200 and the full snapshot.
2. **Logic**: `webs/lliuraments.js` exports `isValidIsoDate(value)`, which takes any value and returns `true` only when it is a string matching `YYYY-MM-DD` and a real calendar date (for example `"2026-02-30"` is invalid, `"2026-03-05"` is valid). `server.js` imports it to validate the `date` field of `POST /api/deliveries`.
3. **Page**: clicking a pending cell opens a date picker (`input type="date"`) with the label `Data de lliurament` and two buttons with the exact texts `Desar` and `Cancel·lar`. Confirming sends `POST /api/deliveries` and, on success, the page redraws itself with the data the server responded with (no reload): the cell shows the state `Lliurat` or `Tard` with the date in `DD/MM/YYYY` format and is locked — clicking a locked cell does nothing and offers no way to edit it. If the request fails, the page shows the visible message `No s'han pogut desar el lliurament.`. The rest of the page is unchanged from T01: the same `h1` `Lliuraments`, the same `h2` `Lliuraments per alumne`, the same state texts `Lliurat`, `Tard`, `Pendent`, and the same loading and error messages `Carregant dades...` and `No s'han pogut carregar les dades.`. All text that comes from data is inserted with `textContent`.
4. **Tests**: `npm test` passes. `tests/lliuraments.test.mjs` tests `isValidIsoDate` (a valid date → `true`; a wrong format, a non-string, and an impossible calendar date such as `"2026-02-30"` → `false`). `tests/api.test.mjs` keeps the T01 tests passing and adds: `POST /api/deliveries` with valid data → 200 with the three keys and the new delivery in `deliveries`, and the delivery is persisted in the temporary data file; invalid data (bad date, missing field, malformed JSON) → 400 with an `error` body; unknown `studentId` or `practiceId` → 404 with an `error` body; a second mark of the same pair → 409 with an `error` body and the data unchanged.

## Tests

- `tests/lliuraments.test.mjs` (node:test + node:assert): `isValidIsoDate` with a valid date, a wrong format (`"05/03/2026"`, `"2026-3-5"`), a non-string (`null`, `42`), and an impossible calendar date (`"2026-02-30"`).
- `tests/api.test.mjs` (node:test + node:assert): the T01 API tests still pass; `POST /api/deliveries` success → 200 with the full updated data and the delivery persisted in the temporary file; invalid data → 400; unknown student or practice → 404; second mark of the same pair → 409 with the data unchanged. No test modifies `data/lliuraments.json`.