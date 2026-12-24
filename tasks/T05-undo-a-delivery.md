# T05 · Undo a delivery

Depends on: T04

## Goal

The teacher can unlock a marked cell with an "undo" button that first shows a confirmation dialog; after confirming, the cell goes back to pending.

## Context

T04 added `POST /api/deliveries` and made the pending cells interactive: a marked cell is locked and shows its state and date. This task adds the way to unlock it again. The delivery is removed from `data/lliuraments.json` and the cell state goes back to pending (derived, never stored). The server follows the rules of the `code-review` skill: it reads the data file on every request, saves on every change (first to a temporary file, then renames it), keeps no copy in memory, never accepts bodies larger than 100 kB, and every correct write responds with 200 and the full updated data. The page follows the `project-design` skill, and the confirmation dialog must be announced to screen readers.

## Do not

- Do not add any dependency; the server uses only Node modules and the web is plain HTML/CSS/JS.
- Do not create any file outside `server.js`, `webs/index.html`, `webs/styles.css`, `webs/main.js`, `webs/lliuraments.js`, `tests/lliuraments.test.mjs`, and `tests/api.test.mjs`.
- Do not implement the management of students and practices: it belongs to T06.
- Do not change the marking flow of T04: a pending cell still opens the date picker and a marked cell is still locked except for the undo button.
- Do not modify `data/lliuraments.json` from the tests.

## Acceptance criteria

1. **Server**: `DELETE /api/deliveries/:studentId/:practiceId` removes the delivery for that pair, saves the data file atomically (temporary file, then rename), and responds with 200 and the full updated data `{ "practices": [...], "students": [...], "deliveries": [...] }` without the removed delivery. If no delivery exists for the pair, it responds with 404 and the body `{ "error": "message" }` and changes nothing. If `:studentId` or `:practiceId` is not an integer, it responds with 400 and the body `{ "error": "message" }`. `GET /api/data` still responds with 200 and the full snapshot.
2. **Logic**: no new pure function is exported by `webs/lliuraments.js` for this task: after the delivery is removed, the cell state is derived by the existing `cellState(delivery, practice)` with `delivery` set to `null`, which returns `"pendent"`. The existing tests of `cellState` keep passing unchanged.
3. **Page**: every marked cell (state `Lliurat` or `Tard`) shows a small text-only button with the exact text `Desfer`. Clicking it opens a confirmation dialog (`<dialog>`) with the exact text `Segur que vols desfer el lliurament?` and two buttons with the exact texts `Desfer` and `Cancel·lar`. Confirming sends `DELETE /api/deliveries/:studentId/:practiceId` and, on success, the page redraws itself with the data the server responded with (no reload): the cell goes back to `Pendent` and the undo button disappears. If the request fails, the page shows the visible message `No s'han pogut desfer el lliurament.`. The rest of the page is unchanged from T04: the same `h1` `Lliuraments`, the same `h2` `Lliuraments per alumne`, the same state texts `Lliurat`, `Tard`, `Pendent`, the same date picker with the label `Data de lliurament` and the buttons `Desar` and `Cancel·lar`, and the same messages `Carregant dades...`, `No s'han pogut carregar les dades.` and `No s'han pogut desar el lliurament.`. All text that comes from data is inserted with `textContent`.
4. **Tests**: `npm test` passes. `tests/api.test.mjs` keeps the T01 and T04 tests passing and adds: `DELETE /api/deliveries/:studentId/:practiceId` on an existing pair → 200 with the three keys and the delivery removed from `deliveries`, and the removal persisted in the temporary data file; deleting a pair that does not exist → 404 with an `error` body; a non-integer id in the path → 400 with an `error` body. `tests/lliuraments.test.mjs` keeps the T01 and T04 tests passing unchanged (no new pure function in this task).

## Tests

- `tests/lliuraments.test.mjs` (node:test + node:assert): the T01 and T04 tests still pass unchanged; `cellState(null, practice)` → `"pendent"` is already covered.
- `tests/api.test.mjs` (node:test + node:assert): the T01 and T04 API tests still pass; `DELETE /api/deliveries/:studentId/:practiceId` success → 200 with the full updated data and the delivery persisted as removed in the temporary file; unknown pair → 404; non-integer id → 400. No test modifies `data/lliuraments.json`.