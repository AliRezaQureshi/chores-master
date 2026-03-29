// ============================================================
// Chores view — list + CRUD modal (admin manages, all view)
// ============================================================
import { appState }    from "../auth.js";
import { listenChores, listenMembers, listenCompletionsForDate, createChore, updateChore, deleteChore, completeChore, uncompleteChore } from "../firestore.js";
import { describeSchedule, formatTime, dateKey } from "../utils/dates.js";
import { avatarHTML }     from "../components/avatar.js";
import { showToast }      from "../components/toast.js";
import { fireConfetti }   from "../components/confetti.js";
import { tokenBadge }     from "../utils/tokens.js";
import { openModal, closeModal } from "../components/modal.js";

let _unsubChores      = null;
let _unsubMembers     = null;
let _unsubCompletions = null;
let _chores           = [];
let _members          = [];
let _completions      = [];

export function mount() {
  renderShell();
  subscribeData();
}

export function unmount() {
  _unsubChores?.();
  _unsubMembers?.();
  _unsubCompletions?.();
  _unsubChores      = null;
  _unsubMembers     = null;
  _unsubCompletions = null;
}

function subscribeData() {
  const { household } = appState;
  _unsubChores      = listenChores(household.id, ch => { _chores = ch; renderList(); });
  _unsubMembers     = listenMembers(household.id, mb => { _members = mb; renderList(); });
  _unsubCompletions = listenCompletionsForDate(household.id, dateKey(), comp => { _completions = comp; renderList(); });
}

function renderShell() {
  const el = document.getElementById("view-chores");
  if (!el) return;
  const isAdmin = appState.member?.role === "admin";
  el.innerHTML = `
    <div class="view-header">
      <h1 class="view-title">Chores</h1>
      ${isAdmin ? `<button class="btn btn--primary btn--small" id="btn-add-chore">+ Add Chore</button>` : ""}
    </div>
    <div class="chore-filters glass-card">
      <select id="filter-category" class="input">
        <option value="">All Categories</option>
        <option>Kitchen</option><option>Bedroom</option>
        <option>Laundry</option><option>Outdoor</option><option>Other</option>
      </select>
      <select id="filter-assignee" class="input">
        <option value="">All Members</option>
      </select>
    </div>
    <div id="chore-list" class="chore-list"></div>`;

  document.getElementById("btn-add-chore")?.addEventListener("click", () => openChoreModal(null));
  document.getElementById("filter-category")?.addEventListener("change", renderList);
  document.getElementById("filter-assignee")?.addEventListener("change", renderList);
}

function renderList() {
  const listEl    = document.getElementById("chore-list");
  if (!listEl) return;

  // Update assignee filter options
  const assigneeEl = document.getElementById("filter-assignee");
  if (assigneeEl && _members.length > 0) {
    const existing = new Set([...assigneeEl.options].map(o => o.value));
    _members.forEach(m => {
      if (!existing.has(m.uid)) {
        const opt = document.createElement("option");
        opt.value = m.uid; opt.textContent = m.displayName;
        assigneeEl.appendChild(opt);
      }
    });
  }

  const catFilter = document.getElementById("filter-category")?.value || "";
  const uidFilter = document.getElementById("filter-assignee")?.value  || "";
  const isAdmin   = appState.member?.role === "admin";

  let filtered = _chores;
  if (catFilter) filtered = filtered.filter(c => c.category === catFilter);
  if (uidFilter) filtered = filtered.filter(c => (c.assignedTo || []).includes(uidFilter));

  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__icon">📋</div>
        <p class="empty-state__title">No chores yet</p>
        ${isAdmin ? `<button class="btn btn--primary" id="btn-add-chore-empty">+ Add First Chore</button>` : ""}
      </div>`;
    document.getElementById("btn-add-chore-empty")?.addEventListener("click", () => openChoreModal(null));
    return;
  }

  listEl.innerHTML = filtered.map(chore => choreCard(chore, isAdmin)).join("");

  listEl.querySelectorAll(".chore-checkbox").forEach(input =>
    input.addEventListener("change", handleToggle)
  );
  if (isAdmin) {
    listEl.querySelectorAll("[data-edit]").forEach(btn =>
      btn.addEventListener("click", () => openChoreModal(_chores.find(c => c.id === btn.dataset.edit)))
    );
    listEl.querySelectorAll("[data-delete]").forEach(btn =>
      btn.addEventListener("click", () => confirmDelete(btn.dataset.delete))
    );
  }
}

function isCompletedToday(choreId) {
  const uid = appState.user?.uid;
  return _completions.some(c => c.choreId === choreId && c.completedBy === uid);
}

function isAssignedToMe(chore) {
  return (chore.assignedTo || []).includes(appState.user?.uid);
}

function choreCard(chore, isAdmin) {
  const assignees  = (chore.assignedTo || []).map(uid => _members.find(m => m.uid === uid)).filter(Boolean);
  const sched      = describeSchedule(chore);
  const catColor   = categoryColor(chore.category);
  const assignedToMe = isAssignedToMe(chore);
  const done         = assignedToMe && isCompletedToday(chore.id);

  return `
    <div class="chore-card glass-card ${done ? "chore-card--done" : ""}" data-id="${chore.id}">
      <div class="chore-card__left">
        <span class="chore-cat-dot" style="background:${catColor}"></span>
        <div class="chore-card__info">
          <p class="chore-card__title">${chore.title}</p>
          ${chore.description ? `<p class="chore-card__desc">${chore.description}</p>` : ""}
          <div class="chore-card__meta">
            <span class="badge" style="background:${catColor}22;color:${catColor}">${chore.category || "Other"}</span>
            ${chore.dueTime     ? `<span>⏰ ${formatTime(chore.dueTime)}</span>` : ""}
            ${sched             ? `<span>🔁 ${sched}</span>`                   : ""}
            ${chore.tokenValue  ? tokenBadge(chore.tokenValue)                  : ""}
          </div>
          <div class="chore-card__assignees">
            ${assignees.map(m => avatarHTML(m, 24)).join("")}
            ${assignees.map(m => `<span class="assignee-name">${m.displayName}</span>`).join("")}
          </div>
        </div>
      </div>
      <div class="chore-card__actions">
        ${assignedToMe ? `
          <label class="chore-checkbox-wrap" aria-label="${done ? "Mark incomplete" : "Mark complete"}">
            <input type="checkbox" class="chore-checkbox" data-id="${chore.id}"
                   data-token="${chore.tokenValue || 0}" ${done ? "checked" : ""}>
            <span class="chore-checkbox__custom ${done ? "chore-checkbox__custom--done" : ""}">
              ${done ? "✓" : ""}
            </span>
          </label>` : ""}
        ${isAdmin ? `
          <button class="btn btn--icon" data-edit="${chore.id}" title="Edit">✏️</button>
          <button class="btn btn--icon btn--danger" data-delete="${chore.id}" title="Delete">🗑️</button>` : ""}
      </div>
    </div>`;
}

async function handleToggle(e) {
  const input   = e.target;
  const choreId = input.dataset.id;
  const chore   = _chores.find(c => c.id === choreId);
  if (!chore) return;

  const { household, user } = appState;
  const today = dateKey();

  try {
    if (input.checked) {
      await completeChore(household.id, chore, user.uid, today);
      showToast(`+${chore.tokenValue || 0} tokens earned! 🪙`, "success");
      const rect = input.closest("label")?.getBoundingClientRect();
      const cx = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
      const cy = rect ? rect.top  + rect.height / 2 : window.innerHeight * 0.4;
      fireConfetti(45, cx, cy);
    } else {
      await uncompleteChore(household.id, choreId, user.uid, today);
    }
  } catch (err) {
    showToast("Something went wrong. Please try again.", "error");
    input.checked = !input.checked;
  }
}

function openChoreModal(chore) {
  const modal = document.getElementById("modal-chore-form");
  if (!modal) return;

  const isEdit     = !!chore;
  const memberOpts = _members.map(m =>
    `<label class="checkbox-label">
      <input type="checkbox" name="assignedTo" value="${m.uid}"
        ${(chore?.assignedTo || []).includes(m.uid) ? "checked" : ""}>
      ${avatarHTML(m, 20)} ${m.displayName}
    </label>`).join("");

  modal.innerHTML = `
    <div class="modal__content glass-card">
      <div class="modal__header">
        <h2>${isEdit ? "Edit Chore" : "Add Chore"}</h2>
        <button class="btn btn--icon modal__close" id="modal-chore-close">✕</button>
      </div>
      <form id="chore-form" class="form">
        <div class="form-group">
          <label>Title *</label>
          <input class="input" name="title" required value="${chore?.title || ""}" placeholder="e.g. Wash dishes">
        </div>
        <div class="form-group">
          <label>Description</label>
          <textarea class="input" name="description" rows="2">${chore?.description || ""}</textarea>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Category</label>
            <select class="input" name="category">
              ${["Kitchen","Bedroom","Laundry","Outdoor","Other"].map(c =>
                `<option ${chore?.category === c ? "selected" : ""}>${c}</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>Tokens 🪙</label>
            <input class="input" type="number" name="tokenValue" min="0" value="${chore?.tokenValue ?? 0}">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Due Date</label>
            <input class="input" type="date" name="dueDate"
              value="${chore?.dueDate ? toDateInputVal(chore.dueDate) : today()}">
          </div>
          <div class="form-group">
            <label>Due Time</label>
            <input class="input" type="time" name="dueTime" value="${chore?.dueTime || ""}">
          </div>
        </div>
        <div class="form-group">
          <label class="checkbox-label">
            <input type="checkbox" name="isRecurring" id="chk-recurring"
              ${chore?.isRecurring ? "checked" : ""}> Recurring
          </label>
        </div>
        <div id="recurring-opts" class="${chore?.isRecurring ? "" : "hidden"}">
          <div class="form-group">
            <label>Repeat</label>
            <select class="input" name="recurringType">
              ${["daily","weekly","monthly","custom"].map(t =>
                `<option value="${t}" ${chore?.recurringSchedule?.type === t ? "selected" : ""}>${t}</option>`).join("")}
            </select>
          </div>
          <div class="form-group" id="dow-picker">
            <label>Days of Week</label>
            <div class="dow-grid">
              ${["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((d, i) =>
                `<label class="dow-label">
                  <input type="checkbox" name="dow" value="${i}"
                    ${(chore?.recurringSchedule?.daysOfWeek || []).includes(i) ? "checked" : ""}> ${d}
                </label>`).join("")}
            </div>
          </div>
          <div class="form-group" id="dom-picker" style="display:none">
            <label>Day of Month</label>
            <input class="input" type="number" name="dayOfMonth" min="1" max="31"
              value="${chore?.recurringSchedule?.dayOfMonth || 1}">
          </div>
        </div>
        <div class="form-group">
          <label>Assign To</label>
          <div class="assignee-grid">${memberOpts}</div>
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn--ghost" id="modal-chore-cancel">Cancel</button>
          <button type="submit" class="btn btn--primary">${isEdit ? "Save Changes" : "Add Chore"}</button>
        </div>
      </form>
    </div>`;

  openModal("modal-chore-form");
  setupChoreFormListeners(chore);
}

function setupChoreFormListeners(chore) {
  document.getElementById("modal-chore-close")?.addEventListener("click",  closeModal);
  document.getElementById("modal-chore-cancel")?.addEventListener("click", closeModal);

  const recurringChk  = document.getElementById("chk-recurring");
  const recurringOpts = document.getElementById("recurring-opts");
  const recurTypeEl   = document.querySelector("[name='recurringType']");
  const dowPicker     = document.getElementById("dow-picker");
  const domPicker     = document.getElementById("dom-picker");

  recurringChk?.addEventListener("change", () => {
    recurringOpts.classList.toggle("hidden", !recurringChk.checked);
  });
  recurTypeEl?.addEventListener("change", updateRecurringUI);
  updateRecurringUI();

  function updateRecurringUI() {
    const type = recurTypeEl?.value;
    if (dowPicker) dowPicker.style.display = ["weekly","custom"].includes(type) ? "" : "none";
    if (domPicker) domPicker.style.display = type === "monthly"                  ? "" : "none";
  }

  document.getElementById("chore-form")?.addEventListener("submit", async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const isRecurring = fd.get("isRecurring") === "on";
    const recurType   = fd.get("recurringType");
    const dows        = [...document.querySelectorAll("[name='dow']:checked")].map(i => Number(i.value));
    const dom         = Number(fd.get("dayOfMonth") || 1);
    const assignedTo  = [...document.querySelectorAll("[name='assignedTo']:checked")].map(i => i.value);
    const dueDateStr  = fd.get("dueDate");

    const data = {
      title:       fd.get("title").trim(),
      description: fd.get("description").trim(),
      category:    fd.get("category"),
      tokenValue:  Number(fd.get("tokenValue") || 0),
      dueDate:     dueDateStr ? new Date(dueDateStr + "T00:00:00") : new Date(),
      dueTime:     fd.get("dueTime") || "",
      isRecurring,
      recurringSchedule: isRecurring ? {
        type:       recurType,
        daysOfWeek: ["weekly","custom"].includes(recurType) ? dows : [],
        dayOfMonth: recurType === "monthly" ? dom : null
      } : null,
      assignedTo,
      createdBy: appState.user.uid
    };

    try {
      if (chore) {
        await updateChore(appState.household.id, chore.id, data);
        showToast("Chore updated!", "success");
      } else {
        await createChore(appState.household.id, data);
        showToast("Chore added!", "success");
      }
      closeModal();
    } catch (err) {
      showToast("Failed to save chore.", "error");
    }
  });
}

async function confirmDelete(choreId) {
  if (!confirm("Delete this chore?")) return;
  try {
    await deleteChore(appState.household.id, choreId);
    showToast("Chore deleted.", "info");
  } catch {
    showToast("Failed to delete.", "error");
  }
}

function categoryColor(cat) {
  const map = { Kitchen:"#F472B6", Bedroom:"#7C3AED", Laundry:"#06B6D4", Outdoor:"#FBBF24", Other:"#94A3B8" };
  return map[cat] || "#94A3B8";
}
function today() {
  return new Date().toISOString().split("T")[0];
}
function toDateInputVal(ts) {
  const d = ts?.toDate ? ts.toDate() : new Date(ts);
  return d.toISOString().split("T")[0];
}
