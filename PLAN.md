# Plan: Lliuraments

## Objective

A single-user web app for one teacher to track project submissions across a class. It shows a grid — one row per student, one column per practice — where each cell shows whether the student has submitted (on time), submitted late, or still has it pending. The teacher can mark a submission with its date (locked once set, undoable only via a confirm dialog) and manage students and practices. No login, no frameworks, no build step: plain HTML/CSS/JS served by a small Node server (`server.js`, only `node:http` and `node:fs`) that exposes a JSON API under `/api` and persists to `data/lliuraments.json`. Runs with `npm start` at http://localhost:3000.

## Folder structure

```
/
├── server.js                  # HTTP server: static files + /api routes (node:http, node:fs only)
├── package.json               # "start": "node server.js", "test": "node --test"
├── data/
│   └── lliuraments.json       # persisted data (gitignored — the app's data store, not source)
├── webs/
│   ├── index.html             # single page
│   ├── styles.css             # design system, mobile-first, a11y (focus states, contrast)
│   ├── main.js                # page glue: DOM rendering, fetch calls, events
│   └── lliuraments.js         # pure domain logic, zero DOM/node imports — shared by main.js, server.js and tests
└── tests/
    ├── lliuraments.test.mjs   # unit tests for pure logic (node:test + node:assert)
    └── api.test.mjs           # HTTP tests: start server on an ephemeral port, hit /api with fetch
```

Key constraint: `webs/lliuraments.js` is a plain ES module importable both by the browser (`<script type="module">`) and by Node (server and tests) — this is what makes the logic testable without installing anything. No web file lives at the repository root: the page is `webs/index.html`, styles are `webs/styles.css`, DOM code is `webs/main.js`, and logic is `webs/lliuraments.js`.

## Data model

Single file `data/lliuraments.json`, loaded into memory at startup, written back atomically on every mutation:

```json
{
  "practices": [{ "id": 1, "title": "Calculator", "dueDate": "2026-03-15" }],
  "students":  [{ "id": 2, "name": "Maria G.", "group": "2DAW" }],
  "deliveries": [{ "studentId": 2, "practiceId": 1, "date": "2026-03-12" }]
}
```

- `id`s are auto-incremented integers (max existing id + 1).
- A cell's state is **derived**, never stored: no delivery → *pending*; delivery with `date <= dueDate` → *done on time*; `date > dueDate` → *late*.
- `(studentId, practiceId)` is unique in `deliveries`; re-marking an existing pair is rejected (locked) unless the existing entry is deleted first.
- Deleting a student or practice cascades: their deliveries are removed in the same operation.

## API (all JSON under `/api`)

| Method & path | Behavior |
|---|---|
| `GET /api/data` | full snapshot `{ practices, students, deliveries }` |
| `POST /api/students` `{name, group}` | create student (next integer id) |
| `PUT /api/students/:id` `{name, group}` | edit student |
| `DELETE /api/students/:id` | delete student **and its deliveries** |
| `POST /api/practices` `{title, dueDate}` | create practice |
| `PUT /api/practices/:id` `{title, dueDate}` | edit practice |
| `DELETE /api/practices/:id` | delete practice **and its deliveries** |
| `POST /api/deliveries` `{studentId, practiceId, date}` | mark a delivery; `409` if one already exists (locked), `404` for unknown student/practice, `400` for bad date |
| `DELETE /api/deliveries/:studentId/:practiceId` | undo a delivery (unlocks the cell) |

Errors return `{ "error": "message" }` with proper status codes (400/404/409).

## Testing strategy

**Automated (`npm test` → `node --test`, zero dependencies):**
- *Unit tests on `logic.js`:* status derivation (pending / on time / late, including the boundary `date === dueDate` and `date === dueDate + 1`), per-student counts (done / late / pending), per-practice delivery percentage, days remaining until due date (past due → negative/zero handled), next-integer-id assignment, cascade delete of deliveries.
- *API tests (`test/api.test.js`):* server started on an ephemeral port against a temp data file — round-trip create/edit/delete of students and practices, marking a delivery, the 409 lock on a second mark, undo via delete, cascade deletes, and persistence (file on disk re-read after a restart).

**Checked by hand (not automated):**
- Visual design: clean, product-like look; column widths with many practices; horizontal scroll of the table on narrow screens.
- Mobile adaptation at ~375px width.
- Accessibility: keyboard-only navigation of the table and dialogs, visible focus, status conveyed by text/icon + color (not color alone), confirm dialog announced to screen readers.
- The undo confirm dialog flow end-to-end in the browser.

## The six features, in build order

1. **Read-only grid** — The teacher can start the server with `npm start`, open http://localhost:3000, and see the student × practice table rendered from `data/lliuraments.json` with each cell showing done / late / pending, but nothing is editable yet.
2. **Per-student totals** — The teacher can see, in each student's row, how many practices that student has delivered, delivered late, and still has pending.
3. **Per-practice totals** — The teacher can see, in each practice's column, the delivery percentage and the days remaining until its due date (with an "overdue" state once the date has passed).
4. **Mark a delivery** — The teacher can click an empty cell, pick the submission date in a date picker, and the cell becomes locked as done (or late); clicking a locked cell offers no way to edit it directly.
5. **Undo a delivery** — The teacher can unlock a marked cell with an "undo" button that first shows a confirmation dialog; after confirming, the cell goes back to pending.
6. **Manage students and practices** — The teacher can add, rename/edit and delete students and practices (deleting a student or practice removes its deliveries), with the table updating immediately.

## Open questions

1. **`data/lliuraments.json` in git?** It's the app's data store, not source. I'd gitignore `data/` (the server creates the file/folder on first write) — but since you already have a `.gitignore`, tell me if you'd rather track it.
2. **Empty `group` allowed?** I assume `group` is optional (empty string ok), `name`/`title`/`dueDate` required.
3. **Seed data for development** — should I create a small `data/lliuraments.json` with a few students/practices so the table isn't empty while developing, or start with an empty file?

## Tasks

1:[done] T01 Read-only grid — tasks/T01-read-only-grid.md
2:[done] T02 Per-student totals — tasks/T02-per-student-totals.md (depends on T01)
3:[done] T03 Per-practice totals — tasks/T03-per-practice-totals.md (depends on T01)
4:[done] T04 Mark a delivery — tasks/T04-mark-a-delivery.md (depends on T01)
5:[done] T05 Undo a delivery — tasks/T05-undo-a-delivery.md (depends on T04)
6:[done] T06 Manage students and practices — tasks/T06-manage-students-and-practices.md (depends on T01)
7:[done] T07 Filter the students table by name — tasks/T07-filter-students-by-name.md (depends on T01)
