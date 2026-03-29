// ============================================================
// Calendar view — monthly grid with completion dots
// ============================================================
import { appState }          from "../auth.js";
import { listenChores, listenAllCompletions, listenMembers } from "../firestore.js";
import { dateKey, daysInMonth, monthStartDow, choresForDate, formatShort, formatTime } from "../utils/dates.js";
import { avatarHTML }        from "../components/avatar.js";

let _unsubChores      = null;
let _unsubCompletions = null;
let _chores           = [];
let _completions      = [];
let _members          = [];
let _year             = new Date().getFullYear();
let _month            = new Date().getMonth();

export function mount() {
  loadMembers();
  renderCalendarShell();
  subscribeData();
}

export function unmount() {
  _unsubChores?.();
  _unsubCompletions?.();
}

function loadMembers() {
  listenMembers(appState.household.id, members => { _members = members; renderGrid(); });
}

function subscribeData() {
  const { household } = appState;
  _unsubChores = listenChores(household.id, chores => {
    _chores = chores; renderGrid();
  });
  _unsubCompletions = listenAllCompletions(household.id, completions => {
    _completions = completions; renderGrid();
  });
}

function renderCalendarShell() {
  const el = document.getElementById("view-calendar");
  if (!el) return;
  el.innerHTML = `
    <div class="view-header">
      <h1 class="view-title">Calendar</h1>
    </div>
    <div class="calendar-nav glass-card">
      <button class="btn btn--icon" id="cal-prev">‹</button>
      <h2 id="cal-month-label"></h2>
      <button class="btn btn--icon" id="cal-next">›</button>
      <button class="btn btn--small btn--ghost" id="cal-today">Today</button>
    </div>
    <div class="calendar-dow-header">
      ${["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(d => `<span>${d}</span>`).join("")}
    </div>
    <div id="calendar-grid" class="calendar-grid"></div>
    <div id="calendar-day-panel" class="calendar-day-panel glass-card" hidden></div>`;

  document.getElementById("cal-prev").addEventListener("click",  prevMonth);
  document.getElementById("cal-next").addEventListener("click",  nextMonth);
  document.getElementById("cal-today").addEventListener("click", goToday);
}

function renderGrid() {
  const label = document.getElementById("cal-month-label");
  if (label) label.textContent = new Date(_year, _month, 1)
    .toLocaleDateString("en-US", { month: "long", year: "numeric" });

  const grid = document.getElementById("calendar-grid");
  if (!grid) return;

  const days       = daysInMonth(_year, _month);
  const startDow   = monthStartDow(_year, _month);
  const todayKey   = dateKey();
  let html         = "";

  // Empty cells before month start
  for (let i = 0; i < startDow; i++) html += `<div class="cal-cell cal-cell--empty"></div>`;

  for (const day of days) {
    const key      = dateKey(day);
    const dayChores = choresForDate(_chores, day);
    const completedIds = new Set(
      _completions.filter(c => c.dateKey === key).map(c => c.choreId)
    );
    const total    = dayChores.length;
    const done     = dayChores.filter(c => completedIds.has(c.id)).length;
    const isToday  = key === todayKey;
    const status   = total === 0 ? "none" : done === total ? "done" : done > 0 ? "partial" : "pending";
    const statusColors = { done: "#06B6D4", partial: "#FBBF24", pending: "#F472B6", none: "" };

    html += `
      <div class="cal-cell ${isToday ? "cal-cell--today" : ""} ${total > 0 ? "cal-cell--has-chores" : ""}"
           data-key="${key}" data-date="${day.toISOString()}">
        <span class="cal-cell__day">${day.getDate()}</span>
        ${total > 0 ? `<span class="cal-cell__dot" style="background:${statusColors[status]}"></span>` : ""}
        ${total > 0 ? `<span class="cal-cell__count">${done}/${total}</span>` : ""}
      </div>`;
  }

  grid.innerHTML = html;
  grid.querySelectorAll(".cal-cell:not(.cal-cell--empty)").forEach(cell => {
    cell.addEventListener("click", () => showDayPanel(cell.dataset.key));
  });
}

function showDayPanel(key) {
  const panel   = document.getElementById("calendar-day-panel");
  if (!panel) return;

  const date      = new Date(key + "T00:00:00");
  const dayChores = choresForDate(_chores, date);
  const completedMap = {};
  _completions.filter(c => c.dateKey === key).forEach(c => {
    completedMap[c.choreId] = c.completedBy;
  });

  if (dayChores.length === 0) {
    panel.innerHTML = `<p class="calendar-day-panel__empty">No chores on ${formatShort(date)}</p>
      <button class="btn btn--ghost btn--small" id="close-day-panel">Close</button>`;
  } else {
    panel.innerHTML = `
      <div class="calendar-day-panel__header">
        <strong>${formatShort(date)}</strong>
        <button class="btn btn--icon" id="close-day-panel">✕</button>
      </div>
      <ul class="calendar-day-panel__list">
        ${dayChores.map(chore => {
          const completedByUid = completedMap[chore.id];
          const completedBy    = _members.find(m => m.uid === completedByUid);
          const assignees      = (chore.assignedTo || [])
            .map(uid => _members.find(m => m.uid === uid))
            .filter(Boolean);
          return `
            <li class="calendar-day-panel__item ${completedByUid ? "calendar-day-panel__item--done" : ""}">
              <span class="chore-cat-dot" style="background:${categoryColor(chore.category)}"></span>
              <div class="calendar-day-panel__item-info">
                <strong>${chore.title}</strong>
                ${chore.dueTime ? `<span>⏰ ${formatTime(chore.dueTime)}</span>` : ""}
                ${chore.tokenValue ? `<span>🪙 ${chore.tokenValue}</span>` : ""}
              </div>
              <div class="calendar-day-panel__assignees">
                ${assignees.map(m => avatarHTML(m, 24)).join("")}
                ${completedBy ? `<span class="done-badge">✓</span>` : ""}
              </div>
            </li>`;
        }).join("")}
      </ul>`;
  }

  panel.removeAttribute("hidden");
  document.getElementById("close-day-panel").addEventListener("click", () => {
    panel.setAttribute("hidden", "");
  });
}

function categoryColor(cat) {
  const map = { Kitchen: "#F472B6", Bedroom: "#7C3AED", Laundry: "#06B6D4", Outdoor: "#FBBF24", Other: "#94A3B8" };
  return map[cat] || "#94A3B8";
}

function prevMonth() {
  _month--;
  if (_month < 0) { _month = 11; _year--; }
  renderGrid();
}
function nextMonth() {
  _month++;
  if (_month > 11) { _month = 0; _year++; }
  renderGrid();
}
function goToday() {
  const now = new Date();
  _year  = now.getFullYear();
  _month = now.getMonth();
  renderGrid();
}
