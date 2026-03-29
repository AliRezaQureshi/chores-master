// ============================================================
// Today view — personal daily todo list
// ============================================================
import { appState }          from "../auth.js";
import { listenChores, listenCompletionsForDate, completeChore, uncompleteChore } from "../firestore.js";
import { dateKey, formatFull, choresForDate, formatTime, describeSchedule } from "../utils/dates.js";
import { avatarHTML }        from "../components/avatar.js";
import { showToast }         from "../components/toast.js";
import { fireConfetti }      from "../components/confetti.js";
import { tokenBadge }        from "../utils/tokens.js";

let _unsubChores       = null;
let _unsubCompletions  = null;
let _chores            = [];
let _completions       = [];
let _confettiFired     = false;

export function mount() {
  _confettiFired = false;
  renderSkeleton();
  subscribeData();
}

export function unmount() {
  _unsubChores?.();
  _unsubCompletions?.();
  _unsubChores      = null;
  _unsubCompletions = null;
}

function subscribeData() {
  const { household, user } = appState;
  if (!household || !user) return;

  const today = dateKey();

  _unsubChores = listenChores(household.id, chores => {
    _chores = chores;
    render();
  });

  _unsubCompletions = listenCompletionsForDate(household.id, today, completions => {
    _completions = completions;
    render();
    checkAllDone();
  });
}

function myChoresForToday() {
  const uid   = appState.user?.uid;
  const today = new Date();
  return _chores.filter(c => {
    const assigned = c.assignedTo || [];
    return assigned.includes(uid) && choresForDate([c], today).length > 0;
  });
}

function isCompleted(choreId) {
  const uid = appState.user?.uid;
  return _completions.some(c => c.choreId === choreId && c.completedBy === uid);
}

const QUOTES = [
  { text: "The secret of getting ahead is getting started.", author: "Mark Twain" },
  { text: "Small daily improvements are the key to staggering long-term results.", author: "Robin Sharma" },
  { text: "You don't have to be great to start, but you have to start to be great.", author: "Zig Ziglar" },
  { text: "Discipline is choosing between what you want now and what you want most.", author: "Abraham Lincoln" },
  { text: "A clean house is a happy house.", author: "Unknown" },
  { text: "The more you do, the more you can do.", author: "William Hazlitt" },
  { text: "Take care of your home and your home will take care of you.", author: "Unknown" },
  { text: "Every accomplishment starts with the decision to try.", author: "John F. Kennedy" },
  { text: "Stars can't shine without darkness — and chores can't skip without consequences.", author: "Unknown" },
  { text: "Teamwork makes the dream work.", author: "John C. Maxwell" },
  { text: "What you do today can improve all your tomorrows.", author: "Ralph Marston" },
  { text: "The journey of a thousand miles begins with a single step.", author: "Lao Tzu" },
];

function getDailyQuote() {
  // Deterministic pick based on date so it stays the same all day
  const day = Math.floor(Date.now() / 86400000);
  return QUOTES[day % QUOTES.length];
}

function renderSkeleton() {
  const el = document.getElementById("view-today");
  if (!el) return;
  const q = getDailyQuote();
  el.innerHTML = `
    <div class="view-header">
      <h1 class="view-title">Today</h1>
      <p class="view-subtitle" id="today-date">${formatFull(new Date())}</p>
    </div>
    <div class="today-quote glass-card">
      <p class="today-quote__text">"${q.text}"</p>
      <p class="today-quote__author">— ${q.author}</p>
    </div>
    <div class="today-token-bar glass-card">
      <span>🪙 <strong id="today-token-balance">${appState.member?.tokenBalance ?? 0}</strong> tokens</span>
    </div>
    <div id="today-list" class="chore-list">
      <div class="skeleton-card"></div>
      <div class="skeleton-card"></div>
      <div class="skeleton-card"></div>
    </div>`;
}

function render() {
  const el = document.getElementById("today-list");
  if (!el) return;

  // Update token balance live
  const balEl = document.getElementById("today-token-balance");
  if (balEl) balEl.textContent = appState.member?.tokenBalance ?? 0;

  const myChores = myChoresForToday();

  if (myChores.length === 0) {
    el.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__icon">🎉</div>
        <p class="empty-state__title">Nothing on your plate today!</p>
        <p class="empty-state__sub">Enjoy your free time — you've earned it.</p>
      </div>`;
    return;
  }

  el.innerHTML = myChores.map(chore => choreCard(chore)).join("");

  // Attach checkbox listeners
  el.querySelectorAll(".chore-checkbox").forEach(input => {
    input.addEventListener("change", handleToggle);
  });
}

function choreCard(chore) {
  const done      = isCompleted(chore.id);
  const categoryColors = {
    Kitchen: "#F472B6", Bedroom: "#7C3AED", Laundry: "#06B6D4",
    Outdoor: "#FBBF24", Other:   "#94A3B8"
  };
  const catColor = categoryColors[chore.category] || "#94A3B8";
  const sched    = describeSchedule(chore);

  return `
    <div class="chore-card glass-card ${done ? "chore-card--done" : ""}" data-id="${chore.id}">
      <div class="chore-card__left">
        <span class="chore-cat-dot" style="background:${catColor}"></span>
        <div class="chore-card__info">
          <p class="chore-card__title">${chore.title}</p>
          ${chore.description ? `<p class="chore-card__desc">${chore.description}</p>` : ""}
          <div class="chore-card__meta">
            ${chore.dueTime ? `<span>⏰ ${formatTime(chore.dueTime)}</span>` : ""}
            ${sched          ? `<span>🔁 ${sched}</span>`                  : ""}
            ${chore.tokenValue ? tokenBadge(chore.tokenValue)               : ""}
          </div>
        </div>
      </div>
      <label class="chore-checkbox-wrap" aria-label="${done ? "Mark incomplete" : "Mark complete"}">
        <input type="checkbox" class="chore-checkbox" data-id="${chore.id}"
               data-token="${chore.tokenValue || 0}" ${done ? "checked" : ""}>
        <span class="chore-checkbox__custom ${done ? "chore-checkbox__custom--done" : ""}">
          ${done ? "✓" : ""}
        </span>
      </label>
    </div>`;
}

async function handleToggle(e) {
  const input     = e.target;
  const choreId   = input.dataset.id;
  const chore     = _chores.find(c => c.id === choreId);
  if (!chore) return;

  const { household, user } = appState;
  const today = dateKey();

  // Animate the card
  const card = input.closest(".chore-card");
  card?.classList.add("chore-card--animating");
  setTimeout(() => card?.classList.remove("chore-card--animating"), 600);

  try {
    if (input.checked) {
      await completeChore(household.id, chore, user.uid, today);
      showToast(`+${chore.tokenValue || 0} tokens earned! 🪙`, "success");
      // Fire small confetti burst from the checkbox position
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

function checkAllDone() {
  const myChores = myChoresForToday();
  if (myChores.length === 0) return;
  const allDone = myChores.every(c => isCompleted(c.id));
  if (allDone && !_confettiFired) {
    _confettiFired = true;
    setTimeout(() => {
      fireConfetti(160);
      showAllDoneModal();
    }, 400);
  }
  if (!allDone) _confettiFired = false;
}

function showAllDoneModal() {
  const overlay = document.createElement("div");
  overlay.className = "all-done-overlay";
  overlay.innerHTML = `
    <div class="all-done-card glass-card">
      <div class="all-done-card__emoji">🏆</div>
      <h2>All Done!</h2>
      <p>You crushed all your chores today!</p>
      <p class="all-done-card__tokens">🪙 ${appState.member?.tokenBalance ?? 0} total tokens</p>
      <button class="btn btn--primary" id="all-done-close">Awesome!</button>
    </div>`;
  document.body.appendChild(overlay);
  document.getElementById("all-done-close").addEventListener("click", () => overlay.remove());
  setTimeout(() => overlay.remove(), 6000);
}
