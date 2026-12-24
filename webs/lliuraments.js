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
