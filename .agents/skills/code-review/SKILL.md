---
name: code-review
description: Reviews changes in this application (HTML, CSS, JavaScript and a Node server, all without dependencies). Use it whenever a task has been implemented and needs validation, before marking it done.
---

# Code review

Review the files changed by the current task. Check the following points, in this exact order:

1. **Acceptance criteria**: every acceptance criterion of the current task is met.
2. **No regressions**: existing functionality still works; nothing that worked before is broken.
3. **Data only through the API**: the page fetches and saves data only through the server API, and it does not carry any data hardcoded in the code.
4. **Server safety**: the server validates everything it receives, responds with the correct HTTP status code, and never serves files from outside `webs/`.
5. **Safe insertion**: text that comes from data is inserted into the page with `textContent`, never with `innerHTML`.
6. **Design rules**: the page complies with the rules of the `project-design` skill.
7. **Code quality**: the code is simple and readable, with no dead code and no `console.log`.

## Application structure

- `server.js` at the repository root, using only Node modules (`node:http`, `node:fs`, `node:path`, …).
- The whole web lives in `webs/`: `index.html`, `styles.css`, `main.js` (DOM code), `lliuraments.js` (logic). No web file at the repository root.
- Data is in `data/lliuraments.json`.
- `server.js` exports `createServer(dataFile)`, which returns the server without listening; it listens only when run directly (port from `PORT` or 3000, with `data/lliuraments.json`), so tests can start it with temporary data.

## Server rules

- The server reads the data file on every request and saves on every change (first to a temporary file, then renames it), keeping no copy in memory.
- Every correct write responds with 200 and the full updated data.
- Invalid data or malformed JSON gets 400; an unknown route or id gets 404. Errors always have the body `{ "error": "message" }` and change nothing.
- The server never accepts bodies larger than 100 kB and never serves files from outside `webs/`.

## Page rules

- The page fetches data from `GET /api/data` with `fetch` and `cache: "no-store"`, and saves every change by calling the API. It never reads the JSON file directly and never carries data hardcoded in the code or the HTML.
- Every task that adds a feature must make it visible on the page, not only in tests. After each change, the page redraws itself with the data the server responded with, without reloading. If the server does not respond or returns an error, the page shows a visible message instead of going blank.
- User-facing text is in Catalan. Submission states are always shown as: Lliurat, Tard, Pendent.
- Dates are shown in DD/MM/YYYY format (for example, 05/03/2026), even though they are stored in the JSON as YYYY-MM-DD.
- Text that comes from data is inserted with `textContent`, never with `innerHTML`.

## Tests

- App logic lives as pure functions in `webs/lliuraments.js`, a plain ES module used by both the page and the server, separated from DOM code and from the server. Its tests are in `tests/lliuraments.test.mjs` with `node:test` and `node:assert`.
- API tests are in `tests/api.test.mjs`: they start `createServer` on port 0 with a temporary copy of the data, make requests with `fetch`, and close the server when done.
- No test may modify `data/lliuraments.json`.
- Run `npm test` and include its full output in the report. A task is only "done" if all tests pass.
- Never run `npm start`: it never finishes.

## How to fix

- Avoid large refactorings.
- Prefer small, concrete corrections: point to the exact file and line, and describe the minimal change needed.

## Report

For each point above, state whether it passes or fails. Conclude with a clear verdict: whether the task can be marked as done, or what must be fixed.