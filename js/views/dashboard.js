// ============================================================
// Dashboard view — admin panel (members, rewards, redeems, invite)
// ============================================================
import { appState }    from "../auth.js";
import {
  listenMembers, removeMember,
  listenRewards, createReward, updateReward, deleteReward,
  listenRedeemRequests, resolveRedeemRequest
} from "../firestore.js";
import { createInvite }  from "../utils/invite.js";
import { tokenBadge }    from "../utils/tokens.js";
import { avatarHTML }    from "../components/avatar.js";
import { showToast }     from "../components/toast.js";
import { openModal, closeModal } from "../components/modal.js";

let _unsubMembers  = null;
let _unsubRewards  = null;
let _unsubRedeems  = null;
let _members       = [];
let _rewards       = [];
let _redeems       = [];
let _activeTab     = "members";

export function mount() {
  renderShell();
  subscribeData();
}

export function unmount() {
  _unsubMembers?.();
  _unsubRewards?.();
  _unsubRedeems?.();
}

function subscribeData() {
  const { household } = appState;
  _unsubMembers = listenMembers(household.id, m => { _members = m; renderTabContent(); });
  _unsubRewards = listenRewards(household.id, r => { _rewards = r; renderTabContent(); });
  _unsubRedeems = listenRedeemRequests(household.id, r => {
    _redeems = r;
    renderTabContent();
    updatePendingBadge();
  });
}

function renderShell() {
  const el = document.getElementById("view-dashboard");
  if (!el) return;
  el.innerHTML = `
    <div class="view-header">
      <h1 class="view-title">Admin Dashboard</h1>
    </div>
    <div class="dashboard-tabs">
      <button class="tab-btn ${_activeTab==="members"  ?"tab-btn--active":""}" data-tab="members">Members</button>
      <button class="tab-btn ${_activeTab==="redeems"  ?"tab-btn--active":""}" data-tab="redeems">
        Redeems <span id="pending-badge" class="badge badge--accent hidden"></span>
      </button>
      <button class="tab-btn ${_activeTab==="rewards"  ?"tab-btn--active":""}" data-tab="rewards">Rewards</button>
      <button class="tab-btn ${_activeTab==="invite"   ?"tab-btn--active":""}" data-tab="invite">Invite</button>
    </div>
    <div id="dashboard-tab-content"></div>`;

  el.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      _activeTab = btn.dataset.tab;
      el.querySelectorAll(".tab-btn").forEach(b => b.classList.toggle("tab-btn--active", b.dataset.tab === _activeTab));
      renderTabContent();
    });
  });
}

function renderTabContent() {
  const el = document.getElementById("dashboard-tab-content");
  if (!el) return;
  switch (_activeTab) {
    case "members":  renderMembers(el);  break;
    case "redeems":  renderRedeems(el);  break;
    case "rewards":  renderRewardCatalog(el); break;
    case "invite":   renderInvite(el);   break;
  }
}

// ── Members tab ───────────────────────────────────────────────

function renderMembers(el) {
  const myUid = appState.user?.uid;
  el.innerHTML = `
    <div class="member-list">
      ${_members.map(m => `
        <div class="member-card glass-card">
          ${avatarHTML(m, 44)}
          <div class="member-card__info">
            <strong>${m.displayName}</strong>
            <span class="member-role badge">${m.role}</span>
            <span>🪙 ${m.tokenBalance ?? 0} tokens</span>
          </div>
          ${m.uid !== myUid ? `
            <button class="btn btn--icon btn--danger" data-remove="${m.uid}" title="Remove member">✕</button>
          ` : `<span class="badge badge--muted">You</span>`}
        </div>`).join("")}
    </div>`;
  el.querySelectorAll("[data-remove]").forEach(btn => {
    btn.addEventListener("click", () => confirmRemoveMember(btn.dataset.remove));
  });
}

async function confirmRemoveMember(uid) {
  const m = _members.find(m => m.uid === uid);
  if (!m) return;
  if (!confirm(`Remove ${m.displayName} from the household?`)) return;
  try {
    await removeMember(appState.household.id, uid);
    showToast("Member removed.", "info");
  } catch { showToast("Failed to remove member.", "error"); }
}

// ── Redeems tab ───────────────────────────────────────────────

function renderRedeems(el) {
  const pending = _redeems.filter(r => r.status === "pending");
  const rest    = _redeems.filter(r => r.status !== "pending");

  el.innerHTML = `
    <h3 class="section-title">Pending (${pending.length})</h3>
    ${pending.length === 0 ? `<p class="empty-state__sub">No pending requests.</p>` :
      pending.map(r => redeemCard(r, true)).join("")}
    <h3 class="section-title">History</h3>
    ${rest.length === 0 ? `<p class="empty-state__sub">No history yet.</p>` :
      rest.map(r => redeemCard(r, false)).join("")}`;

  el.querySelectorAll("[data-approve]").forEach(btn =>
    btn.addEventListener("click", () => handleResolve(btn.dataset.approve, true)));
  el.querySelectorAll("[data-deny]").forEach(btn =>
    btn.addEventListener("click", () => handleResolve(btn.dataset.deny, false)));
}

function redeemCard(r, showActions) {
  const statusIcon = { pending: "⏳", approved: "✅", denied: "❌" };
  return `
    <div class="redeem-card glass-card">
      <span class="redeem-card__status">${statusIcon[r.status]}</span>
      <div class="redeem-card__info">
        <strong>${r.requestedByName}</strong> wants <strong>${r.rewardTitle}</strong>
        <span>🪙 ${r.rewardTokenCost} tokens</span>
      </div>
      ${showActions ? `
        <div class="redeem-card__actions">
          <button class="btn btn--primary btn--small" data-approve="${r.id}">Approve</button>
          <button class="btn btn--ghost btn--small"   data-deny="${r.id}">Deny</button>
        </div>` : `<span class="badge badge--${r.status}">${r.status}</span>`}
    </div>`;
}

async function handleResolve(requestId, approve) {
  const req = _redeems.find(r => r.id === requestId);
  if (!req) return;
  try {
    await resolveRedeemRequest(appState.household.id, req, appState.user.uid, approve);
    showToast(approve ? "Request approved! 🎉" : "Request denied.", approve ? "success" : "info");
  } catch (err) {
    showToast(err.message || "Failed to process request.", "error");
  }
}

function updatePendingBadge() {
  const badge = document.getElementById("pending-badge");
  if (!badge) return;
  const count = _redeems.filter(r => r.status === "pending").length;
  badge.textContent = count;
  badge.classList.toggle("hidden", count === 0);
}

// ── Rewards catalog tab ───────────────────────────────────────

function renderRewardCatalog(el) {
  el.innerHTML = `
    <button class="btn btn--primary btn--small" id="btn-add-reward">+ Add Reward</button>
    <div id="reward-catalog-list" class="reward-list">
      ${_rewards.length === 0 ? `<p class="empty-state__sub">No rewards yet.</p>` :
        _rewards.map(r => `
          <div class="reward-list-item glass-card">
            <div class="reward-list-item__info">
              <strong>${r.title}</strong>
              ${r.description ? `<span>${r.description}</span>` : ""}
              ${tokenBadge(r.tokenCost, "token-tier--gold")}
            </div>
            <div class="reward-list-item__actions">
              <button class="btn btn--icon" data-edit-reward="${r.id}">✏️</button>
              <button class="btn btn--icon btn--danger" data-del-reward="${r.id}">🗑️</button>
            </div>
          </div>`).join("")}
    </div>`;

  document.getElementById("btn-add-reward")?.addEventListener("click", () => openRewardModal(null));
  el.querySelectorAll("[data-edit-reward]").forEach(btn =>
    btn.addEventListener("click", () => openRewardModal(_rewards.find(r => r.id === btn.dataset.editReward))));
  el.querySelectorAll("[data-del-reward]").forEach(btn =>
    btn.addEventListener("click", () => confirmDeleteReward(btn.dataset.delReward)));
}

async function openRewardModal(reward) {
  const modal = document.getElementById("modal-reward-form");
  if (!modal) return;
  const isEdit = !!reward;
  modal.innerHTML = `
    <div class="modal__content glass-card">
      <div class="modal__header">
        <h2>${isEdit ? "Edit Reward" : "Add Reward"}</h2>
        <button class="btn btn--icon" id="modal-reward-close">✕</button>
      </div>
      <form id="reward-form" class="form">
        <div class="form-group">
          <label>Title *</label>
          <input class="input" name="title" required value="${reward?.title || ""}" placeholder="e.g. 1 hour screen time">
        </div>
        <div class="form-group">
          <label>Description</label>
          <input class="input" name="description" value="${reward?.description || ""}">
        </div>
        <div class="form-group">
          <label>Token Cost 🪙</label>
          <input class="input" type="number" name="tokenCost" min="1" value="${reward?.tokenCost ?? 50}" required>
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn--ghost" id="modal-reward-cancel">Cancel</button>
          <button type="submit" class="btn btn--primary">${isEdit ? "Save" : "Add Reward"}</button>
        </div>
      </form>
    </div>`;

  openModal("modal-reward-form");

  document.getElementById("modal-reward-close")?.addEventListener("click",  closeModal);
  document.getElementById("modal-reward-cancel")?.addEventListener("click", closeModal);
  document.getElementById("reward-form")?.addEventListener("submit", async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = {
      title:       fd.get("title").trim(),
      description: fd.get("description").trim(),
      tokenCost:   Number(fd.get("tokenCost")),
      createdBy:   appState.user.uid
    };
    try {
      if (reward) { await updateReward(appState.household.id, reward.id, data); showToast("Reward updated!", "success"); }
      else        { await createReward(appState.household.id, data);            showToast("Reward added!", "success"); }
      closeModal();
    } catch { showToast("Failed to save reward.", "error"); }
  });
}

async function confirmDeleteReward(rewardId) {
  if (!confirm("Delete this reward?")) return;
  try { await deleteReward(appState.household.id, rewardId); showToast("Reward deleted.", "info"); }
  catch { showToast("Failed to delete.", "error"); }
}

// ── Invite tab ────────────────────────────────────────────────

function renderInvite(el) {
  el.innerHTML = `
    <div class="invite-panel glass-card">
      <h3>Invite Family Members</h3>
      <p>Generate a one-time invite link. It expires in 7 days.</p>
      <button class="btn btn--primary" id="btn-gen-invite">Generate Invite Link</button>
      <div id="invite-result" class="invite-result hidden">
        <input class="input" id="invite-link-input" readonly>
        <button class="btn btn--ghost btn--small" id="btn-copy-invite">Copy</button>
      </div>
      <p class="form-hint">Share this link with the family member. They'll sign in with Google and be added automatically.</p>
    </div>`;

  document.getElementById("btn-gen-invite")?.addEventListener("click", async () => {
    try {
      const url = await createInvite(appState.household.id, appState.user.uid);
      const input = document.getElementById("invite-link-input");
      if (input) input.value = url;
      document.getElementById("invite-result")?.classList.remove("hidden");
      showToast("Invite link generated!", "success");
    } catch { showToast("Failed to generate invite link.", "error"); }
  });

  document.getElementById("btn-copy-invite")?.addEventListener("click", () => {
    const input = document.getElementById("invite-link-input");
    if (!input) return;
    navigator.clipboard.writeText(input.value).then(() => showToast("Link copied!", "success"));
  });
}
