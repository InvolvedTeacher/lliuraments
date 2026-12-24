# T01 · Read-only grid

Depends on: —

## Goal

The teacher can start the server with `npm start`, open http://localhost:3000, and see the student × practice table rendered from `data/lliuraments.json`, with each cell showing the submission state (done on time, late, or pending). Nothing is editable.

## Context

This is the first task: it creates `server.js`, `webs/index.html`, `webs/styles.css`, `webs/main.js`, and `webs/lliuraments.js` from scratch, following the folder structure and the rules in `AGENTS.md` and the `project-design` skill. The data model is in `PLAN.md` ("Data model"): a cell's state is derived, never stored — no delivery → pending; delivery with `date <= dueDate` → done on time; `date > dueDate` → late. The page shows states with the exact words `Lliurat`, `Tard`, `Pendent`, and dates in `DD/MM/YYYY` format.

## Do not

- Do not add any dependency; the server uses only Node modules and the web is plain HTML/CSS/JS.
- Do not create any file outside `server.js`, `webs/index.html`, `webs/styles.css`, `webs/main.js`, `webs/lliuraments.js`, `tests/lliuraments.test.mjs`, and `tests/api.test.mjs`.
- Do not implement any write endpoint (POST, PUT, DELETE): they belong to later tasks.
- Do not implement per-student or per-practice totals: they belong to T02 and T03.
- Do not make any cell editable or add any form: editing belongs to later tasks.
- Do not modify `data/lliuraments.json` from the tests.

## Acceptance criteria

1. **Server**: `server.js` exports `createServer(dataFile)`, which returns the server without listening; it listens only when run directly, on the port from the `PORT` environment variable or 3000, with `data/lliuraments.json`. `GET /api/data` (no request body) responds with 200 and the JSON body `{ "practices": [...], "students": [...], "deliveries": [...] }` read from the data file on that request. Any other `/api` route responds with 404 and the body `{ "error": "message" }`. A request to a path outside `webs/` responds with 404 and the body `{ "error": "message" }`.
2. **Logic**: `webs/lliuraments.js` exports `cellState(delivery, practice)`, which takes the delivery object for the cell (or `null` if there is none) and the practice object, and returns the string `"lliurat"`, `"tard"`, or `"pendent"` following the derived-state rule (`date <= dueDate` → `"lliurat"`, `date > dueDate` → `"tard"`, no delivery → `"pendent"`). It also exports `formatDate(isoDate)`, which takes a `"YYYY-MM-DD"` string and returns the `"DD/MM/YYYY"` string.
3. **Page**: `webs/index.html` shows a `header` with an `h1` containing the application name `Lliuraments`, a `main` with a `section` whose `h2` is `Lliuraments per alumne`, and a `footer`. The section contains a table with one row per student (the student name in a `th` with `scope="row"`) and one column per practice (the practice title in a `th` with `scope="col"`). Each cell shows the state of that student for that practice with the exact text `Lliurat`, `Tard`, or `Pendent`, and the submission date in `DD/MM/YYYY` format when there is a delivery. While the data is loading the page shows `Carregant dades...`; if the request fails it shows `No s'han pogut carregar les dades.` The page fetches `GET /api/data` with `fetch` and `cache: "no-store"`, inserts all text that comes from data with `textContent`, and has no buttons, no forms, and no editable element.
4. **Tests**: `npm test` passes. `tests/lliuraments.test.mjs` tests `cellState` (no delivery → `"pendent"`; `date < dueDate` → `"lliurat"`; `date === dueDate` → `"lliurat"`; `date > dueDate` → `"tard"`) and `formatDate` (`"2026-03-05"` → `"05/03/2026"`). `tests/api.test.mjs` starts `createServer` on port 0 with a temporary copy of the data, checks that `GET /api/data` responds with 200 and the three keys, checks that an unknown `/api` route responds with 404 and an `error` body, and closes the server at the end.

## Tests

- `tests/lliuraments.test.mjs` (node:test + node:assert): `cellState` with the four cases above, including the boundary `date === dueDate`; `formatDate` with `"2026-03-05"` → `"05/03/2026"`.
- `tests/api.test.mjs` (node:test + node:assert): `createServer` started on port 0 with a temporary copy of `data/lliuraments.json`; `GET /api/data` → 200 with `practices`, `students`, `deliveries`; unknown `/api` route → 404 with `{ "error": ... }`; server closed at the end. No test modifies `data/lliuraments.json`.