// ============================================================
// Blood Pressure Monitor — Main Application Logic
// ============================================================

const STORAGE_KEY = "bp_readings";

// ── Data helpers ─────────────────────────────────────────────

function loadReadings() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveReadings(readings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(readings));
}

function categorize(sys, dia) {
  if (sys > 180 || dia > 120) return { key: "crisis",  label: "Crisis ⚠️",     cls: "bp-cat--crisis"  };
  if (sys >= 140 || dia >= 90) return { key: "stage2",  label: "High Stage 2",  cls: "bp-cat--stage2"  };
  if (sys >= 130 || dia >= 80) return { key: "stage1",  label: "High Stage 1",  cls: "bp-cat--stage1"  };
  if (sys >= 120 && dia < 80)  return { key: "elevated", label: "Elevated",     cls: "bp-cat--elevated" };
  return                               { key: "normal",  label: "Normal",        cls: "bp-cat--normal"  };
}

function avg(arr) {
  if (!arr.length) return null;
  return Math.round(arr.reduce((s, v) => s + v, 0) / arr.length);
}

function formatDateTime(isoStr) {
  const d = new Date(isoStr);
  return d.toLocaleString(undefined, {
    month: "short", day: "numeric", year: "numeric",
    hour: "2-digit", minute: "2-digit"
  });
}

// ── Toast ────────────────────────────────────────────────────

function showToast(msg, type = "success") {
  const icons = { success: "✓", error: "✕", warning: "⚠", info: "ℹ" };
  const container = document.getElementById("toast-container");
  const toast = document.createElement("div");
  toast.className = `toast toast--${type}`;
  toast.innerHTML = `<span class="toast__icon">${icons[type] || "ℹ"}</span><span>${msg}</span>`;
  container.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add("toast--visible"));
  const remove = () => {
    toast.classList.remove("toast--visible");
    setTimeout(() => toast.remove(), 300);
  };
  toast.addEventListener("click", remove);
  setTimeout(remove, 3500);
}

// ── Render readings list ─────────────────────────────────────

function renderList(readings) {
  const container = document.getElementById("readings-list");
  const emptyState = document.getElementById("empty-state");
  const filterVal = document.getElementById("filter-category").value;

  const filtered = filterVal ? readings.filter(r => r.category === filterVal) : readings;
  const sorted = [...filtered].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  if (!sorted.length) {
    container.innerHTML = "";
    container.appendChild(emptyState);
    emptyState.hidden = false;
    emptyState.querySelector(".empty-state__sub").textContent =
      filterVal ? "No readings match this filter." : "Log your first blood pressure reading above to get started.";
    return;
  }

  emptyState.hidden = true;

  const list = document.createElement("div");
  list.className = "bp-reading-list";

  sorted.forEach(r => {
    const cat = categorize(r.sys, r.dia);
    const card = document.createElement("div");
    card.className = "glass-card bp-reading-card";
    card.dataset.id = r.id;

    const pulseStr = r.pulse ? `<span class="bp-reading-pulse">♥ ${r.pulse} bpm</span>` : "";
    const armStr   = r.arm   ? `<span class="badge badge--muted">${r.arm} arm</span>` : "";
    const notesStr = r.notes ? `<div class="bp-reading-notes" title="${r.notes}">📝 ${r.notes}</div>` : "";

    card.innerHTML = `
      <div class="bp-reading-values">
        <div class="bp-reading-main">
          <span class="bp-reading-sys">${r.sys}</span>
          <span class="bp-reading-sep">/</span>
          <span class="bp-reading-dia">${r.dia}</span>
        </div>
        ${pulseStr}
      </div>
      <div class="bp-reading-info">
        <div class="bp-reading-time">${formatDateTime(r.timestamp)}</div>
        <div class="bp-reading-meta">
          <span class="badge ${cat.cls}">${cat.label}</span>
          ${armStr}
        </div>
        ${notesStr}
      </div>
      <div class="bp-reading-actions">
        <button class="btn-delete-reading" title="Delete reading" data-id="${r.id}">🗑</button>
      </div>
    `;
    list.appendChild(card);
  });

  container.innerHTML = "";
  container.appendChild(list);

  list.addEventListener("click", e => {
    const btn = e.target.closest(".btn-delete-reading");
    if (!btn) return;
    deleteReading(btn.dataset.id);
  });
}

// ── Render stats ─────────────────────────────────────────────

function renderStats(readings) {
  const section = document.getElementById("stats-section");
  if (!readings.length) { section.hidden = true; return; }
  section.hidden = false;

  document.getElementById("stat-count").textContent     = readings.length;
  document.getElementById("stat-avg-sys").textContent   = avg(readings.map(r => r.sys))   ?? "—";
  document.getElementById("stat-avg-dia").textContent   = avg(readings.map(r => r.dia))   ?? "—";

  const pulseReadings = readings.filter(r => r.pulse);
  document.getElementById("stat-avg-pulse").textContent = pulseReadings.length
    ? avg(pulseReadings.map(r => r.pulse)) : "—";

  const last = [...readings].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))[0];
  const lastCat = categorize(last.sys, last.dia);
  const catEl = document.getElementById("stat-last-cat");
  catEl.innerHTML = `<span class="badge ${lastCat.cls}" style="font-size:0.7rem;">${lastCat.label}</span>`;
}

// ── Render chart ─────────────────────────────────────────────

function renderChart(readings) {
  const section = document.getElementById("chart-section");
  if (readings.length < 2) { section.hidden = true; return; }
  section.hidden = false;

  const canvas = document.getElementById("bp-chart");
  const ctx = canvas.getContext("2d");

  // Device pixel ratio for crisp rendering
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.parentElement.getBoundingClientRect();
  const W = rect.width - 40; // account for card padding
  const H = 180;

  canvas.width  = W * dpr;
  canvas.height = H * dpr;
  canvas.style.width  = W + "px";
  canvas.style.height = H + "px";
  ctx.scale(dpr, dpr);

  const data = [...readings]
    .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp))
    .slice(-30);

  const pad = { top: 16, right: 12, bottom: 24, left: 36 };
  const chartW = W - pad.left - pad.right;
  const chartH = H - pad.top - pad.bottom;

  const allVals = data.flatMap(r => [r.sys, r.dia]);
  const minVal  = Math.floor((Math.min(...allVals) - 10) / 10) * 10;
  const maxVal  = Math.ceil( (Math.max(...allVals) + 10) / 10) * 10;
  const range   = maxVal - minVal || 1;

  const xPos = i => pad.left + (i / (data.length - 1)) * chartW;
  const yPos = v => pad.top  + chartH - ((v - minVal) / range) * chartH;

  ctx.clearRect(0, 0, W, H);

  // Grid lines
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 1;
  const gridLines = 4;
  for (let i = 0; i <= gridLines; i++) {
    const y = pad.top + (i / gridLines) * chartH;
    ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(pad.left + chartW, y); ctx.stroke();
    const label = Math.round(maxVal - (i / gridLines) * range);
    ctx.fillStyle = "rgba(148,163,184,0.7)";
    ctx.font = `${10 * dpr / dpr}px system-ui`;
    ctx.textAlign = "right";
    ctx.fillText(label, pad.left - 4, y + 4);
  }

  // Shaded area between sys and dia
  ctx.beginPath();
  data.forEach((r, i) => {
    i === 0 ? ctx.moveTo(xPos(i), yPos(r.sys)) : ctx.lineTo(xPos(i), yPos(r.sys));
  });
  for (let i = data.length - 1; i >= 0; i--) {
    ctx.lineTo(xPos(i), yPos(data[i].dia));
  }
  ctx.closePath();
  ctx.fillStyle = "rgba(167,139,250,0.08)";
  ctx.fill();

  // Draw a line for a series
  function drawLine(values, color) {
    ctx.beginPath();
    values.forEach((v, i) => {
      i === 0 ? ctx.moveTo(xPos(i), yPos(v)) : ctx.lineTo(xPos(i), yPos(v));
    });
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();
  }

  // Draw dots for a series
  function drawDots(values, color) {
    values.forEach((v, i) => {
      ctx.beginPath();
      ctx.arc(xPos(i), yPos(v), 3.5, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    });
  }

  const sysColor  = "#F472B6"; // pink
  const diaColor  = "#06B6D4"; // cyan

  drawLine(data.map(r => r.sys), sysColor);
  drawLine(data.map(r => r.dia), diaColor);
  drawDots(data.map(r => r.sys), sysColor);
  drawDots(data.map(r => r.dia), diaColor);

  // X-axis date labels (first, middle, last)
  ctx.fillStyle = "rgba(148,163,184,0.7)";
  ctx.font = "10px system-ui";
  ctx.textAlign = "center";
  [0, Math.floor((data.length - 1) / 2), data.length - 1].forEach(i => {
    const d = new Date(data[i].timestamp);
    const label = `${d.getMonth() + 1}/${d.getDate()}`;
    ctx.fillText(label, xPos(i), H - 4);
  });
}

// ── Delete reading ───────────────────────────────────────────

function deleteReading(id) {
  const readings = loadReadings().filter(r => r.id !== id);
  saveReadings(readings);
  refresh();
  showToast("Reading deleted.", "info");
}

// ── Refresh all UI ───────────────────────────────────────────

function refresh() {
  const readings = loadReadings();
  renderList(readings);
  renderStats(readings);
  renderChart(readings);
}

// ── Live category badge while typing ────────────────────────

function updateLiveBadge() {
  const sys = parseInt(document.getElementById("sys").value);
  const dia = parseInt(document.getElementById("dia").value);
  const badge = document.getElementById("bp-category-badge");
  if (isNaN(sys) || isNaN(dia)) { badge.textContent = ""; badge.className = "badge"; return; }
  const cat = categorize(sys, dia);
  badge.textContent = cat.label;
  badge.className = `badge ${cat.cls}`;
}

// ── Form submission ──────────────────────────────────────────

function handleSubmit(e) {
  e.preventDefault();

  const sys   = parseInt(document.getElementById("sys").value);
  const dia   = parseInt(document.getElementById("dia").value);
  const pulse = parseInt(document.getElementById("pulse").value) || null;
  const notes = document.getElementById("bp-notes").value.trim();
  const arm   = document.getElementById("bp-arm").value;
  const dateVal = document.getElementById("bp-date").value;

  if (isNaN(sys) || isNaN(dia)) {
    showToast("Systolic and diastolic are required.", "error");
    return;
  }
  if (sys < 60 || sys > 300) { showToast("Systolic must be 60–300 mmHg.", "error"); return; }
  if (dia < 30 || dia > 200) { showToast("Diastolic must be 30–200 mmHg.", "error"); return; }
  if (pulse && (pulse < 30 || pulse > 250)) { showToast("Pulse must be 30–250 bpm.", "error"); return; }

  const cat = categorize(sys, dia);
  const reading = {
    id:        crypto.randomUUID(),
    timestamp: dateVal ? new Date(dateVal).toISOString() : new Date().toISOString(),
    sys, dia, pulse, notes, arm,
    category:  cat.key
  };

  const readings = loadReadings();
  readings.push(reading);
  saveReadings(readings);

  // Reset form (keep date/arm preference)
  document.getElementById("sys").value   = "";
  document.getElementById("dia").value   = "";
  document.getElementById("pulse").value = "";
  document.getElementById("bp-notes").value = "";
  document.getElementById("bp-category-badge").textContent = "";
  document.getElementById("bp-category-badge").className = "badge";
  setDefaultDate();

  refresh();

  const msg = cat.key === "crisis"
    ? "Reading saved. Category: Crisis — seek medical attention immediately."
    : `Reading saved. Category: ${cat.label}.`;
  showToast(msg, cat.key === "normal" ? "success" : cat.key === "crisis" ? "error" : "warning");

  if (cat.key === "crisis") {
    setTimeout(() => showToast("High reading detected — please consult a healthcare professional.", "error"), 800);
  }
}

// ── Export CSV ───────────────────────────────────────────────

function exportCSV() {
  const readings = loadReadings();
  if (!readings.length) { showToast("No readings to export.", "warning"); return; }

  const header = "Date,Systolic,Diastolic,Pulse,Category,Arm,Notes";
  const rows = [...readings]
    .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp))
    .map(r => [
      formatDateTime(r.timestamp),
      r.sys, r.dia,
      r.pulse ?? "",
      r.category,
      r.arm ?? "",
      `"${(r.notes || "").replace(/"/g, '""')}"`
    ].join(","));

  const csv = [header, ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url  = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), {
    href: url,
    download: `bp-readings-${new Date().toISOString().slice(0,10)}.csv`
  });
  a.click();
  URL.revokeObjectURL(url);
  showToast("Exported as CSV.", "success");
}

// ── Clear all ────────────────────────────────────────────────

function confirmClear() {
  document.getElementById("confirm-overlay").hidden = false;
}

function cancelClear() {
  document.getElementById("confirm-overlay").hidden = true;
}

function executeClear() {
  localStorage.removeItem(STORAGE_KEY);
  document.getElementById("confirm-overlay").hidden = true;
  refresh();
  showToast("All readings cleared.", "info");
}

// ── Default datetime ─────────────────────────────────────────

function setDefaultDate() {
  const now = new Date();
  // datetime-local requires format: YYYY-MM-DDTHH:mm
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString().slice(0, 16);
  document.getElementById("bp-date").value = local;
}

// ── Init ─────────────────────────────────────────────────────

function init() {
  document.getElementById("footer-year").textContent = new Date().getFullYear();
  setDefaultDate();
  refresh();

  document.getElementById("bp-form").addEventListener("submit", handleSubmit);
  document.getElementById("sys").addEventListener("input", updateLiveBadge);
  document.getElementById("dia").addEventListener("input", updateLiveBadge);
  document.getElementById("btn-export").addEventListener("click", exportCSV);
  document.getElementById("btn-clear").addEventListener("click", confirmClear);
  document.getElementById("btn-confirm-cancel").addEventListener("click", cancelClear);
  document.getElementById("btn-confirm-ok").addEventListener("click", executeClear);
  document.getElementById("filter-category").addEventListener("change", () => renderList(loadReadings()));

  // Close confirm overlay on background click
  document.getElementById("confirm-overlay").addEventListener("click", e => {
    if (e.target === document.getElementById("confirm-overlay")) cancelClear();
  });

  // Re-render chart on window resize
  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => renderChart(loadReadings()), 150);
  });
}

init();
