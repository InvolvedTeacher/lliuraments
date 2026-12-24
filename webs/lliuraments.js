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
