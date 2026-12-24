// Local tool functions for the Lliuraments CLI. Each function takes a single
// object of arguments and returns a JSON-serializable object. They never
// throw: on error they return { error: "message" }. They read
// data/lliuraments.json from the repository root on every call and never
// write to it.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// Path to the data file, computed from import.meta.url (not the cwd).
const DATA_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "data",
  "lliuraments.json"
);

// Reads and parses the data file, returning the three lists. Throws on read
// or parse errors; the public functions catch and turn them into { error }.
function readData() {
  const content = readFileSync(DATA_PATH, "utf8");
  const data = JSON.parse(content);
  return {
    practices: Array.isArray(data.practices) ? data.practices : [],
    students: Array.isArray(data.students) ? data.students : [],
    deliveries: Array.isArray(data.deliveries) ? data.deliveries : [],
  };
}

// Normalizes a string for comparison: removes accents and lowercases it.
function normalizeName(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

// Returns the normalized first name (given name) of a full name.
function firstName(value) {
  return normalizeName(value.trim().split(/\s+/)[0]);
}

// get_student_by_name({ name }): finds a student by first name, ignoring
// case and accents ("julia" finds "Júlia"). Returns the student or
// { error: "student not found" }.
export function get_student_by_name(args) {
  try {
    const { name } = args ?? {};
    if (typeof name !== "string" || name.trim() === "") {
      return { error: "name must be a non-empty string." };
    }
    const { students } = readData();
    const target = firstName(name);
    const student = students.find((s) => firstName(s.name) === target);
    if (!student) {
      return { error: "student not found" };
    }
    return student;
  } catch (error) {
    return { error: error.message };
  }
}

// get_student_summary({ studentId }): returns { studentId, delivered, late,
// pending }. delivered = practices delivered on time (date <= dueDate),
// late = delivered after the due date (date > dueDate), pending = practices
// with no delivery.
export function get_student_summary(args) {
  try {
    const { studentId } = args ?? {};
    if (!Number.isInteger(studentId)) {
      return { error: "studentId must be an integer." };
    }
    const { practices, students, deliveries } = readData();
    const student = students.find((s) => s.id === studentId);
    if (!student) {
      return { error: "student not found" };
    }
    let delivered = 0;
    let late = 0;
    for (const practice of practices) {
      const delivery = deliveries.find(
        (d) => d.studentId === studentId && d.practiceId === practice.id
      );
      if (!delivery) {
        continue;
      }
      if (delivery.date > practice.dueDate) {
        late += 1;
      } else {
        delivered += 1;
      }
    }
    const pending = practices.length - delivered - late;
    return { studentId, delivered, late, pending };
  } catch (error) {
    return { error: error.message };
  }
}

// get_pending_practices({ studentId }): returns { studentId, practices }
// with the practices the student has not delivered yet (id, title, dueDate).
export function get_pending_practices(args) {
  try {
    const { studentId } = args ?? {};
    if (!Number.isInteger(studentId)) {
      return { error: "studentId must be an integer." };
    }
    const { practices, students, deliveries } = readData();
    const student = students.find((s) => s.id === studentId);
    if (!student) {
      return { error: "student not found" };
    }
    const pending = practices
      .filter(
        (p) =>
          !deliveries.some(
            (d) => d.studentId === studentId && d.practiceId === p.id
          )
      )
      .map((p) => ({ id: p.id, title: p.title, dueDate: p.dueDate }));
    return { studentId, practices: pending };
  } catch (error) {
    return { error: error.message };
  }
}

// Maps each tool name to its function.
export const TOOLS = {
  get_student_by_name,
  get_student_summary,
  get_pending_practices,
};

// Function-calling definitions for the tools, one entry per function.
export const TOOL_DEFINITIONS = [
  {
    type: "function",
    function: {
      name: "get_student_by_name",
      description:
        "Find a student by first name, ignoring case and accents (for example " +
        '"julia" finds "Júlia"). Use this first to look up a student and get ' +
        "their id, which the other tools need as studentId.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          name: {
            type: "string",
            description: "The student's first name.",
          },
        },
        required: ["name"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_student_summary",
      description:
        "Get a student's submission summary: how many practices they delivered " +
        "on time, how many late, and how many pending. The studentId is the id " +
        "of an existing student, obtained with get_student_by_name.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          studentId: {
            type: "integer",
            description:
              "The id of an existing student, obtained with get_student_by_name.",
          },
        },
        required: ["studentId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_pending_practices",
      description:
        "List the practices a student has not delivered yet, with their id, " +
        "title and due date. The studentId is the id of an existing student, " +
        "obtained with get_student_by_name.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          studentId: {
            type: "integer",
            description:
              "The id of an existing student, obtained with get_student_by_name.",
          },
        },
        required: ["studentId"],
      },
    },
  },
];