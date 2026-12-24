// Pure domain logic for the Lliuraments app.
// Plain ES module: no DOM, no Node imports. Shared by the page, the server
// and the tests.

// Derives the state of a cell from its delivery and the practice.
// The state is never stored: no delivery → "pendent";
// delivery with date <= dueDate → "lliurat"; date > dueDate → "tard".
export function cellState(delivery, practice) {
  if (!delivery || !delivery.date) {
    return "pendent";
  }
  if (!practice || !practice.dueDate) {
    return "pendent";
  }
  return delivery.date <= practice.dueDate ? "lliurat" : "tard";
}

// Computes per-student totals: how many practices delivered on time, late,
// and still pending. Each delivery must carry its practice's dueDate.
export function studentTotals(deliveries, studentId, practiceCount) {
  const studentDeliveries = deliveries.filter((d) => d.studentId === studentId);

  let done = 0;
  let late = 0;

  for (const delivery of studentDeliveries) {
    if (delivery.date && delivery.dueDate) {
      if (delivery.date <= delivery.dueDate) {
        done++;
      } else {
        late++;
      }
    }
  }

  const pending = practiceCount - done - late;

  return { done, late, pending };
}

// Computes per-practice totals: how many students delivered this practice
// and the delivery percentage relative to the total number of students.
// The percentage is 0 when studentCount is 0.
export function practiceTotals(deliveries, practiceId, studentCount) {
  const delivered = deliveries.filter((d) => d.practiceId === practiceId).length;
  const percentage =
    studentCount > 0 ? Math.round((delivered / studentCount) * 100) : 0;
  return { delivered, percentage };
}

// Returns the integer number of days from `today` to `dueDate`, both given
// as "YYYY-MM-DD". Negative when dueDate is before today, 0 when equal.
// Uses UTC to avoid daylight-saving offsets.
export function daysUntil(dueDate, today) {
  const due = new Date(`${dueDate}T00:00:00Z`);
  const reference = new Date(`${today}T00:00:00Z`);
  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  return Math.round((due.getTime() - reference.getTime()) / MS_PER_DAY);
}

// Returns true only when value is a string matching "YYYY-MM-DD" and a real
// calendar date (e.g. "2026-02-30" is invalid, "2026-03-05" is valid).
export function isValidIsoDate(value) {
  if (typeof value !== "string") {
    return false;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) {
    return false;
  }
  const daysInMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const maxDay = month === 2 && isLeapYear ? 29 : daysInMonth[month - 1];
  return day <= maxDay;
}

// Returns the next integer id for a list of objects with an integer id
// field: the maximum existing id + 1, or 1 when the array is empty.
export function nextId(items) {
  let max = 0;
  for (const item of items) {
    if (Number.isInteger(item.id) && item.id > max) {
      max = item.id;
    }
  }
  return max + 1;
}

// Returns the students whose name contains the query as a partial match,
// case- and accent-insensitive (both sides are normalized with NFD and the
// combining marks are stripped). An empty or whitespace-only query returns
// all students. The input array is never mutated.
export function filterStudents(students, query) {
  const normalizedQuery = String(query ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
  if (normalizedQuery === "") {
    return students.slice();
  }
  return students.filter((student) => {
    const name = String(student.name ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
    return name.includes(normalizedQuery);
  });
}

// Converts a "YYYY-MM-DD" ISO date to "DD/MM/YYYY".
export function formatDate(isoDate) {
  if (typeof isoDate !== "string") {
    return "";
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    return "";
  }
  const [, year, month, day] = match;
  return `${day}/${month}/${year}`;
}