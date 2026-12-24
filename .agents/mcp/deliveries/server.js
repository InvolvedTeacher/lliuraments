// MCP server exposing delivery tools over stdio.
//
// The data file path is resolved relative to this file (not the current
// working directory) because MCP hosts spawn the server from another folder.

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const DATA_FILE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../data/lliuraments.json"
);

// ---------------------------------------------------------------------------
// Pure logic (exported for tests; they receive the data as a parameter).
// ---------------------------------------------------------------------------

// Returns the practices each student has not delivered yet.
// When `group` is given, only students of that group are included.
export function listPending(data, group) {
  const delivered = new Set(
    data.deliveries.map((d) => `${d.studentId}:${d.practiceId}`)
  );
  const students = group
    ? data.students.filter((s) => s.group === group)
    : data.students;
  return students.map((student) => ({
    studentId: student.id,
    name: student.name,
    group: student.group,
    pending: data.practices
      .filter((p) => !delivered.has(`${student.id}:${p.id}`))
      .map((p) => ({ practiceId: p.id, title: p.title, dueDate: p.dueDate }))
  }));
}

// Returns true when `value` is a real calendar date in YYYY-MM-DD format.
export function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

// Validates a new delivery against the data. Returns an error message
// describing what fails, or null when the delivery can be added.
export function validateNewDelivery(data, { studentId, practiceId, date }) {
  const student = data.students.find((s) => s.id === studentId);
  if (!student) {
    return `Student ${studentId} does not exist.`;
  }
  const practice = data.practices.find((p) => p.id === practiceId);
  if (!practice) {
    return `Practice ${practiceId} does not exist.`;
  }
  if (!isValidDate(date)) {
    return `Date "${date}" is not a real date in YYYY-MM-DD format.`;
  }
  const already = data.deliveries.some(
    (d) => d.studentId === studentId && d.practiceId === practiceId
  );
  if (already) {
    return `Student ${studentId} has already delivered practice ${practiceId}.`;
  }
  return null;
}

// Adds a delivery to the data after validating it. Returns the new delivery
// or an error message; the data is only mutated when the delivery is valid.
export function addDelivery(data, { studentId, practiceId, date }) {
  const error = validateNewDelivery(data, { studentId, practiceId, date });
  if (error) {
    return { error };
  }
  const delivery = { studentId, practiceId, date };
  data.deliveries.push(delivery);
  return { delivery };
}

// Removes a delivery from the data. Returns the removed delivery or an
// error message when that delivery does not exist.
export function removeDelivery(data, { studentId, practiceId }) {
  const index = data.deliveries.findIndex(
    (d) => d.studentId === studentId && d.practiceId === practiceId
  );
  if (index === -1) {
    return {
      error: `Delivery not found: student ${studentId} has not delivered practice ${practiceId}.`
    };
  }
  const [removed] = data.deliveries.splice(index, 1);
  return { removed };
}

// ---------------------------------------------------------------------------
// File access.
// ---------------------------------------------------------------------------

async function readData() {
  const raw = await readFile(DATA_FILE, "utf8");
  return JSON.parse(raw);
}

async function writeData(data) {
  await writeFile(DATA_FILE, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

// ---------------------------------------------------------------------------
// MCP server.
// ---------------------------------------------------------------------------

const server = new McpServer({ name: "deliveries", version: "1.0.0" });

server.registerTool(
  "list_pending",
  {
    description:
      "List the practices each student has not delivered yet. " +
      "Optionally restrict the result to the students of one group.",
    inputSchema: {
      group: z
        .string()
        .optional()
        .describe("Only include students of this group (e.g. 2DAW-A)")
    }
  },
  async ({ group }) => {
    const data = await readData();
    const pending = listPending(data, group);
    return {
      content: [{ type: "text", text: JSON.stringify(pending, null, 2) }]
    };
  }
);

server.registerTool(
  "add_delivery",
  {
    description:
      "Record that a student delivered a practice on a given date " +
      "(YYYY-MM-DD) and save the data file.",
    inputSchema: {
      studentId: z.number().int().describe("Id of the student"),
      practiceId: z.number().int().describe("Id of the practice"),
      date: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must use the YYYY-MM-DD format")
        .describe("Delivery date in YYYY-MM-DD format")
    }
  },
  async ({ studentId, practiceId, date }) => {
    const data = await readData();
    const result = addDelivery(data, { studentId, practiceId, date });
    if (result.error) {
      return {
        content: [{ type: "text", text: result.error }],
        isError: true
      };
    }
    await writeData(data);
    return {
      content: [
        {
          type: "text",
          text: `Delivery recorded: student ${studentId} delivered practice ${practiceId} on ${date}.`
        }
      ]
    };
  }
);

server.registerTool(
  "remove_delivery",
  {
    description:
      "Remove the delivery of a practice by a student and save the data file.",
    inputSchema: {
      studentId: z.number().int().describe("Id of the student"),
      practiceId: z.number().int().describe("Id of the practice")
    }
  },
  async ({ studentId, practiceId }) => {
    const data = await readData();
    const result = removeDelivery(data, { studentId, practiceId });
    if (result.error) {
      return {
        content: [{ type: "text", text: result.error }],
        isError: true
      };
    }
    await writeData(data);
    return {
      content: [
        {
          type: "text",
          text: `Delivery removed: student ${studentId} no longer has practice ${practiceId} recorded.`
        }
      ]
    };
  }
);

// Only start listening when the file is run directly, so tests can import
// the pure logic without opening a stdio connection.
const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}