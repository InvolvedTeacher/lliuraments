// Page glue: fetches the data from the API and renders the read-only grid.
// All text that comes from the data is inserted with textContent.

import {
  cellState,
  daysUntil,
  filterStudents,
  formatDate,
  isValidIsoDate,
  practiceTotals,
  studentTotals,
} from "./lliuraments.js";

const STATE_LABELS = {
  lliurat: "Lliurat",
  tard: "Tard",
  pendent: "Pendent",
};

const statusMessage = document.getElementById("status-message");
const table = document.getElementById("grid");
const thead = table.tHead;
const tbody = table.tBodies[0];
const dialog = document.getElementById("delivery-dialog");
const deliveryForm = document.getElementById("delivery-form");
const deliveryDateInput = document.getElementById("delivery-date");
const deliveryCancelButton = document.getElementById("delivery-cancel");
const undoDialog = document.getElementById("undo-dialog");
const undoConfirmButton = document.getElementById("undo-confirm");
const undoCancelButton = document.getElementById("undo-cancel");
const editDialog = document.getElementById("edit-dialog");
const editForm = document.getElementById("edit-form");
const editFields = document.getElementById("edit-fields");
const editCancelButton = document.getElementById("edit-cancel");
const deleteDialog = document.getElementById("delete-dialog");
const deleteText = document.getElementById("delete-dialog-text");
const deleteConfirmButton = document.getElementById("delete-confirm");
const deleteCancelButton = document.getElementById("delete-cancel");
const addStudentForm = document.getElementById("add-student-form");
const addStudentNameInput = document.getElementById("add-student-name");
const addStudentGroupInput = document.getElementById("add-student-group");
const addPracticeForm = document.getElementById("add-practice-form");
const addPracticeTitleInput = document.getElementById("add-practice-title-input");
const addPracticeDueDateInput = document.getElementById("add-practice-due-date");
const studentFilterInput = document.getElementById("student-filter");
const noMatchMessage = document.getElementById("no-match-message");

// The (studentId, practiceId) pair currently being marked, or null.
let pendingTarget = null;
// The (studentId, practiceId) pair currently being undone, or null.
let undoTarget = null;
// The element currently being edited ({ kind, id }), or null.
let editTarget = null;
// The element currently being deleted ({ kind, id }), or null.
let deleteTarget = null;
// The last data received from the server, used to fill the edit dialog.
let currentData = { practices: [], students: [], deliveries: [] };
// The current name filter for the students grid. It survives re-renders:
// every render applies it to the rows, so the filter stays active after
// data changes.
let studentFilterQuery = "";

function showMessage(text) {
  statusMessage.textContent = text;
  statusMessage.hidden = false;
}

function hideMessage() {
  statusMessage.hidden = true;
}

function buildDeliveryIndex(deliveries) {
  const index = new Map();
  for (const delivery of deliveries) {
    index.set(`${delivery.studentId}:${delivery.practiceId}`, delivery);
  }
  return index;
}

// Enriches deliveries with the practice's dueDate so studentTotals can
// determine done vs late without needing the full practices array.
function enrichDeliveries(deliveries, practices) {
  const practiceIndex = new Map();
  for (const practice of practices) {
    practiceIndex.set(practice.id, practice);
  }
  return deliveries.map((delivery) => {
    const practice = practiceIndex.get(delivery.practiceId);
    return {
      ...delivery,
      dueDate: practice ? practice.dueDate : null,
    };
  });
}

// Returns today's local date as "YYYY-MM-DD".
function todayIso() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// Builds a small text-only action button ("Edita" or "Esborra").
function buildActionButton(text, action, id) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `row-action row-action-${action}`;
  button.dataset.action = action;
  button.dataset.id = String(id);
  button.textContent = text;
  return button;
}

function renderGrid(data) {
  currentData = data;
  const practices = Array.isArray(data.practices) ? data.practices : [];
  const students = Array.isArray(data.students) ? data.students : [];
  const deliveries = Array.isArray(data.deliveries) ? data.deliveries : [];
  const deliveryIndex = buildDeliveryIndex(deliveries);
  const enrichedDeliveries = enrichDeliveries(deliveries, practices);

  thead.replaceChildren();
  tbody.replaceChildren();

  const headerRow = document.createElement("tr");
  const cornerCell = document.createElement("th");
  cornerCell.scope = "col";
  cornerCell.textContent = "Alumne";
  headerRow.append(cornerCell);
  for (const practice of practices) {
    const th = document.createElement("th");
    th.scope = "col";
    const title = document.createElement("span");
    title.className = "practice-title";
    title.textContent = practice.title;
    th.append(title);
    // Below the title: the management actions, in a line of small text.
    const actions = document.createElement("span");
    actions.className = "practice-actions";
    actions.append(
      buildActionButton("Edita", "practice-edit", practice.id),
      buildActionButton("Esborra", "practice-delete", practice.id)
    );
    th.append(actions);
    headerRow.append(th);
  }
  // Summary columns
  const summaryHeaders = ["Lliurat", "Tard", "Pendent"];
  for (const label of summaryHeaders) {
    const th = document.createElement("th");
    th.scope = "col";
    th.className = "summary-header";
    th.textContent = label;
    headerRow.append(th);
  }
  thead.append(headerRow);

  // Totals row under the practice headers: due date, delivery percentage
  // and days remaining (or "Endarrerida" once the due date has passed).
  const today = todayIso();
  const totalsRow = document.createElement("tr");
  totalsRow.className = "totals-row";
  const totalsCorner = document.createElement("th");
  totalsCorner.scope = "col";
  totalsCorner.className = "totals-corner";
  totalsRow.append(totalsCorner);
  for (const practice of practices) {
    const th = document.createElement("th");
    th.scope = "col";
    th.className = "totals-cell";
    const date = document.createElement("span");
    date.className = "totals-date";
    date.textContent = formatDate(practice.dueDate);
    th.append(date);
    const totals = practiceTotals(deliveries, practice.id, students.length);
    const percentage = document.createElement("span");
    percentage.className = "totals-percentage";
    percentage.textContent = `${totals.percentage}% lliurat`;
    th.append(percentage);
    const days = document.createElement("span");
    const daysLeft = daysUntil(practice.dueDate, today);
    if (daysLeft < 0) {
      days.className = "totals-days totals-overdue";
      days.textContent = "Endarrerida";
    } else {
      days.className = "totals-days";
      days.textContent = `Queden ${daysLeft} dies`;
    }
    th.append(days);
    totalsRow.append(th);
  }
  // Empty cells keep the summary columns aligned with the header row.
  for (const label of summaryHeaders) {
    const th = document.createElement("th");
    th.scope = "col";
    th.className = "summary-header totals-summary";
    totalsRow.append(th);
  }
  thead.append(totalsRow);

  // The rows show only the students matching the name filter. The totals
  // row above is always computed from all deliveries, so filtering never
  // changes the per-practice totals.
  const visibleStudents = filterStudents(students, studentFilterQuery);

  for (const student of visibleStudents) {
    const row = document.createElement("tr");
    const nameCell = document.createElement("th");
    nameCell.scope = "row";
    const name = document.createElement("span");
    name.className = "student-name";
    name.textContent = student.name;
    nameCell.append(name);
    // Next to the name, on the same line: the management actions.
    const actions = document.createElement("span");
    actions.className = "student-actions";
    actions.append(
      buildActionButton("Edita", "student-edit", student.id),
      buildActionButton("Esborra", "student-delete", student.id)
    );
    nameCell.append(actions);
    row.append(nameCell);
    for (const practice of practices) {
      const td = document.createElement("td");
      td.dataset.label = practice.title;
      const delivery = deliveryIndex.get(`${student.id}:${practice.id}`) ?? null;
      const state = cellState(delivery, practice);
      if (state === "pendent") {
        // Pending cells are interactive: clicking opens the date picker.
        const button = document.createElement("button");
        button.type = "button";
        button.className = "cell-button cell-pending";
        button.dataset.studentId = String(student.id);
        button.dataset.practiceId = String(practice.id);
        const badge = document.createElement("span");
        badge.className = "badge badge-pendent";
        badge.textContent = STATE_LABELS.pendent;
        button.append(badge);
        td.append(button);
      } else {
        // Locked cells: the state and the date are shown; the only way to
        // change them is the undo button, which asks for confirmation.
        const badge = document.createElement("span");
        badge.className = `badge badge-${state}`;
        badge.textContent = STATE_LABELS[state];
        td.append(badge);
        if (delivery && delivery.date) {
          const date = document.createElement("span");
          date.className = "cell-date";
          date.textContent = formatDate(delivery.date);
          td.append(date);
        }
        const undoButton = document.createElement("button");
        undoButton.type = "button";
        undoButton.className = "cell-undo";
        undoButton.dataset.studentId = String(student.id);
        undoButton.dataset.practiceId = String(practice.id);
        undoButton.textContent = "Desfer";
        td.append(undoButton);
      }
      row.append(td);
    }
    // Summary cells
    const totals = studentTotals(enrichedDeliveries, student.id, practices.length);
    const summaryValues = [totals.done, totals.late, totals.pending];
    for (let i = 0; i < summaryValues.length; i++) {
      const td = document.createElement("td");
      td.className = "summary-cell";
      td.dataset.label = summaryHeaders[i];
      td.textContent = summaryValues[i];
      row.append(td);
    }
    tbody.append(row);
  }

  // When the filter hides every row, the card shows the no-match message
  // instead of an empty table body.
  const noMatches = visibleStudents.length === 0 && students.length > 0;
  noMatchMessage.hidden = !noMatches;
  table.hidden = noMatches;

  if (students.length === 0 || practices.length === 0) {
    showMessage("Encara no hi ha dades de lliuraments.");
  } else {
    hideMessage();
  }
}

async function loadData() {
  showMessage("Carregant dades...");
  try {
    const response = await fetch("/api/data", { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    renderGrid(data);
  } catch {
    showMessage("No s'han pogut carregar les dades.");
  }
}

// Opens the date picker for a pending cell.
function openDeliveryDialog(studentId, practiceId) {
  pendingTarget = { studentId, practiceId };
  deliveryDateInput.value = "";
  dialog.showModal();
  deliveryDateInput.focus();
}

function closeDeliveryDialog() {
  pendingTarget = null;
  dialog.close();
}

// Sends the delivery to the API and redraws the page with the data the
// server responded with (no reload).
async function saveDelivery(event) {
  event.preventDefault();
  if (!pendingTarget) {
    return;
  }
  const date = deliveryDateInput.value;
  if (!isValidIsoDate(date)) {
    showMessage("No s'han pogut desar el lliurament.");
    return;
  }
  const target = pendingTarget;
  try {
    const response = await fetch("/api/deliveries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: target.studentId,
        practiceId: target.practiceId,
        date,
      }),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    closeDeliveryDialog();
    renderGrid(data);
  } catch {
    showMessage("No s'han pogut desar el lliurament.");
  }
}

// Opens the confirmation dialog for undoing a delivery.
function openUndoDialog(studentId, practiceId) {
  undoTarget = { studentId, practiceId };
  undoDialog.showModal();
  undoConfirmButton.focus();
}

function closeUndoDialog() {
  undoTarget = null;
  undoDialog.close();
}

// Sends the DELETE to the API and redraws the page with the data the server
// responded with (no reload): the cell goes back to pending.
async function confirmUndo() {
  if (!undoTarget) {
    return;
  }
  const target = undoTarget;
  try {
    const response = await fetch(
      `/api/deliveries/${target.studentId}/${target.practiceId}`,
      { method: "DELETE" }
    );
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    closeUndoDialog();
    renderGrid(data);
  } catch {
    closeUndoDialog();
    showMessage("No s'han pogut desfer el lliurament.");
  }
}

// Builds a labeled field inside the edit dialog and appends it to the fields
// container. Returns the input element.
function buildEditField(id, labelText, type, value) {
  const wrapper = document.createElement("div");
  wrapper.className = "form-field";
  const label = document.createElement("label");
  label.htmlFor = id;
  label.textContent = labelText;
  const input = document.createElement("input");
  input.type = type;
  input.id = id;
  input.name = id;
  input.value = value;
  wrapper.append(label, input);
  editFields.append(wrapper);
  return input;
}

// Opens the edit dialog for a student or a practice, with its current values.
function openEditDialog(kind, id) {
  const item =
    kind === "student"
      ? currentData.students.find((s) => s.id === id)
      : currentData.practices.find((p) => p.id === id);
  if (!item) {
    return;
  }
  editTarget = { kind, id };
  editFields.replaceChildren();
  let firstInput;
  if (kind === "student") {
    firstInput = buildEditField("edit-name", "Nom", "text", item.name);
    buildEditField("edit-group", "Grup", "text", item.group ?? "");
  } else {
    firstInput = buildEditField("edit-title", "Títol", "text", item.title);
    buildEditField("edit-due-date", "Data de lliurament", "date", item.dueDate);
  }
  editDialog.showModal();
  firstInput.focus();
}

function closeEditDialog() {
  editTarget = null;
  editDialog.close();
}

// Sends the edit to the API and redraws the page with the data the server
// responded with (no reload).
async function saveEdit(event) {
  event.preventDefault();
  if (!editTarget) {
    return;
  }
  const target = editTarget;
  const body =
    target.kind === "student"
      ? {
          name: document.getElementById("edit-name").value,
          group: document.getElementById("edit-group").value,
        }
      : {
          title: document.getElementById("edit-title").value,
          dueDate: document.getElementById("edit-due-date").value,
        };
  const url =
    target.kind === "student"
      ? `/api/students/${target.id}`
      : `/api/practices/${target.id}`;
  try {
    const response = await fetch(url, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    closeEditDialog();
    renderGrid(data);
  } catch {
    showMessage("No s'han pogut desar les dades.");
  }
}

// Opens the confirmation dialog for deleting a student or a practice.
function openDeleteDialog(kind, id) {
  deleteTarget = { kind, id };
  deleteText.textContent =
    kind === "student"
      ? "Segur que vols esborrar l'alumne?"
      : "Segur que vols esborrar la pràctica?";
  deleteDialog.showModal();
  deleteConfirmButton.focus();
}

function closeDeleteDialog() {
  deleteTarget = null;
  deleteDialog.close();
}

// Sends the DELETE to the API and redraws the page with the data the server
// responded with (no reload): the student or practice and its deliveries are
// removed.
async function confirmDelete() {
  if (!deleteTarget) {
    return;
  }
  const target = deleteTarget;
  const url =
    target.kind === "student"
      ? `/api/students/${target.id}`
      : `/api/practices/${target.id}`;
  try {
    const response = await fetch(url, { method: "DELETE" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    closeDeleteDialog();
    renderGrid(data);
  } catch {
    closeDeleteDialog();
    showMessage("No s'han pogut esborrar les dades.");
  }
}

// Sends the new student to the API and redraws the page with the data the
// server responded with (no reload).
async function addStudent(event) {
  event.preventDefault();
  try {
    const response = await fetch("/api/students", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: addStudentNameInput.value,
        group: addStudentGroupInput.value,
      }),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    addStudentForm.reset();
    renderGrid(data);
  } catch {
    showMessage("No s'han pogut desar les dades.");
  }
}

// Sends the new practice to the API and redraws the page with the data the
// server responded with (no reload).
async function addPractice(event) {
  event.preventDefault();
  try {
    const response = await fetch("/api/practices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: addPracticeTitleInput.value,
        dueDate: addPracticeDueDateInput.value,
      }),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    addPracticeForm.reset();
    renderGrid(data);
  } catch {
    showMessage("No s'han pogut desar les dades.");
  }
}

// Event delegation: only pending cells carry a button, so clicking a locked
// cell does nothing.
tbody.addEventListener("click", (event) => {
  const button = event.target.closest("button.cell-pending");
  if (!button) {
    return;
  }
  openDeliveryDialog(Number(button.dataset.studentId), Number(button.dataset.practiceId));
});

// Event delegation: only marked cells carry an undo button.
tbody.addEventListener("click", (event) => {
  const button = event.target.closest("button.cell-undo");
  if (!button) {
    return;
  }
  openUndoDialog(Number(button.dataset.studentId), Number(button.dataset.practiceId));
});

// Event delegation: the student management buttons next to each name.
tbody.addEventListener("click", (event) => {
  const button = event.target.closest("button.row-action");
  if (!button) {
    return;
  }
  const id = Number(button.dataset.id);
  if (button.dataset.action === "student-edit") {
    openEditDialog("student", id);
  } else if (button.dataset.action === "student-delete") {
    openDeleteDialog("student", id);
  }
});

// Event delegation: the practice management buttons below each title.
thead.addEventListener("click", (event) => {
  const button = event.target.closest("button.row-action");
  if (!button) {
    return;
  }
  const id = Number(button.dataset.id);
  if (button.dataset.action === "practice-edit") {
    openEditDialog("practice", id);
  } else if (button.dataset.action === "practice-delete") {
    openDeleteDialog("practice", id);
  }
});

// Typing in the search field filters the rows without reloading the page.
studentFilterInput.addEventListener("input", () => {
  studentFilterQuery = studentFilterInput.value;
  renderGrid(currentData);
});

deliveryForm.addEventListener("submit", saveDelivery);
deliveryCancelButton.addEventListener("click", closeDeliveryDialog);
undoConfirmButton.addEventListener("click", confirmUndo);
undoCancelButton.addEventListener("click", closeUndoDialog);
editForm.addEventListener("submit", saveEdit);
editCancelButton.addEventListener("click", closeEditDialog);
deleteConfirmButton.addEventListener("click", confirmDelete);
deleteCancelButton.addEventListener("click", closeDeleteDialog);
addStudentForm.addEventListener("submit", addStudent);
addPracticeForm.addEventListener("submit", addPractice);

loadData();
