// Page glue: fetches the data from the API and renders the read-only grid.
// All text that comes from the data is inserted with textContent.

import {
  cellState,
  daysUntil,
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

// The (studentId, practiceId) pair currently being marked, or null.
let pendingTarget = null;
// The (studentId, practiceId) pair currently being undone, or null.
let undoTarget = null;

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

function renderGrid(data) {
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
    th.textContent = practice.title;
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

  for (const student of students) {
    const row = document.createElement("tr");
    const nameCell = document.createElement("th");
    nameCell.scope = "row";
    nameCell.textContent = student.name;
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

deliveryForm.addEventListener("submit", saveDelivery);
deliveryCancelButton.addEventListener("click", closeDeliveryDialog);
undoConfirmButton.addEventListener("click", confirmUndo);
undoCancelButton.addEventListener("click", closeUndoDialog);

loadData();
