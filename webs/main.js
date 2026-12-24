// Page glue: fetches the data from the API and renders the read-only grid.
// All text that comes from the data is inserted with textContent.

import { cellState, formatDate, studentTotals } from "./lliuraments.js";

const STATE_LABELS = {
  lliurat: "Lliurat",
  tard: "Tard",
  pendent: "Pendent",
};

const statusMessage = document.getElementById("status-message");
const table = document.getElementById("grid");
const thead = table.tHead;
const tbody = table.tBodies[0];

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

loadData();
