# Deliveries MCP server

A small Model Context Protocol (MCP) server, written in plain Node.js (ES
modules, no build step), that lets an agent consult, add and remove student
deliveries in `data/lliuraments.json` without editing the file by hand.

## Tools

- **`list_pending`** — optional parameter `group` (string). Returns, for each
  student (or only the students of the given group), the practices they have
  not delivered yet.
- **`add_delivery`** — parameters `studentId` (integer), `practiceId`
  (integer) and `date` (string, `YYYY-MM-DD`). Records the delivery and saves
  the data file. Returns a clear error, without saving anything, when the
  student or the practice does not exist, when the date is not a real date in
  `YYYY-MM-DD` format, or when that student has already delivered that
  practice.
- **`remove_delivery`** — parameters `studentId` (integer) and `practiceId`
  (integer). Removes that delivery from the data and saves the file. Returns
  an error when the delivery does not exist.

The data file is `data/lliuraments.json` at the repository root. Its path is
resolved relative to `server.js` (via `import.meta.url`), not relative to the
current working directory, because MCP hosts spawn the server from another
folder. The file is always saved as JSON with 2-space indentation.

## Data shape

```json
{
  "practices": [{ "id": 1, "title": "Calculator en JavaScript", "dueDate": "2026-09-15" }],
  "students": [{ "id": 1, "name": "Marta Puig", "group": "2DAW-A" }],
  "deliveries": [{ "studentId": 1, "practiceId": 1, "date": "2026-09-12" }]
}
```

## Code layout

- `server.js` — the MCP server. The pure logic (`listPending`,
  `validateNewDelivery`, `addDelivery`, `removeDelivery`, `isValidDate`) is
  exported and receives the data as a parameter, so it can be tested without
  touching the real file. The server only starts listening when the file is
  run directly.
- `server.test.js` — tests for the pure logic with `node:test` and
  `node:assert`, using sample data defined inside the test file. They never
  read or modify `data/lliuraments.json`.

## Dependencies

Only the official MCP SDK and Zod:

- `@modelcontextprotocol/sdk`
- `zod`

## Run the tests

```sh
npm test
```

## Register in OpenCode

Add this to the `mcp.servers` section of the project `opencode.json`:

```json
"deliveries": {
  "type": "local",
  "command": ["node", ".agents/mcp/deliveries/server.js"]
}
```