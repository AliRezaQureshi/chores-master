// ============================================================
// Rewards view — member browses catalog and redeems tokens
// ============================================================
import { appState }    from "../auth.js";
import { listenRewards, listenRedeemRequests, createRedeemRequest } from "../firestore.js";
import { canRedeem, formatTokens, tokenBadge } from "../utils/tokens.js";
import { showToast }   from "../components/toast.js";

let _unsubRewards   = null;
let _unsubRequests  = null;
let _rewards        = [];
let _requests       = [];

export function mount() {
  renderShell();
  subscribeData();
}

export function unmount() {
  _unsubRewards?.();
  _unsubRequests?.();
}

function subscribeData() {
  const { household, member } = appState;
  _unsubRewards  = listenRewards(household.id, r => { _rewards = r; renderRewards(); });
  _unsubRequests = listenRedeemRequests(household.id, r => {
    _requests = r.filter(req => req.requestedBy === member?.uid);
    renderHistory();
  });
}

function renderShell() {
  const el = document.getElementById("view-rewards");
  if (!el) return;
  el.innerHTML = `
    <div class="view-header">
      <h1 class="view-title">Rewards</h1>
    </div>
    <div class="rewards-balance glass-card">
      <div class="rewards-balance__icon">🪙</div>
      <div>
        <p class="rewards-balance__amount" id="reward-token-count">${appState.member?.tokenBalance ?? 0}</p>
        <p class="rewards-balance__label">tokens available</p>
      </div>
    </div>
    <h2 class="section-title">Reward Catalog</h2>
    <div id="rewards-grid" class="rewards-grid"></div>
    <h2 class="section-title">My Requests</h2>
    <div id="rewards-history" class="rewards-history"></div>`;
}

function renderRewards() {
  const el = document.getElementById("rewards-grid");
  if (!el) return;

  // Keep token count in sync
  const balEl = document.getElementById("reward-token-count");
  if (balEl) balEl.textContent = appState.member?.tokenBalance ?? 0;

  if (_rewards.length === 0) {
    el.innerHTML = `<p class="empty-state__sub">No rewards set up yet. Ask your admin!</p>`;
    return;
  }

  el.innerHTML = _rewards.map(reward => {
    const affordable = canRedeem(appState.member, reward);
    return `
      <div class="reward-card glass-card ${!affordable ? "reward-card--locked" : ""}">
        <div class="reward-card__header">
          <span class="reward-card__icon">🎁</span>
          <span class="reward-card__cost">${tokenBadge(reward.tokenCost)}</span>
        </div>
        <h3 class="reward-card__title">${reward.title}</h3>
        ${reward.description ? `<p class="reward-card__desc">${reward.description}</p>` : ""}
        <button class="btn btn--primary btn--full reward-redeem-btn"
          data-id="${reward.id}" ${!affordable ? "disabled" : ""}>
          ${affordable ? "Redeem" : `Need ${reward.tokenCost - (appState.member?.tokenBalance || 0)} more`}
        </button>
      </div>`;
  }).join("");

  el.querySelectorAll(".reward-redeem-btn:not([disabled])").forEach(btn => {
    btn.addEventListener("click", () => handleRedeem(btn.dataset.id));
  });
}

function renderHistory() {
  const el = document.getElementById("rewards-history");
  if (!el) return;
  if (_requests.length === 0) {
    el.innerHTML = `<p class="empty-state__sub">No redemption requests yet.</p>`;
    return;
  }
  const statusIcon = { pending: "⏳", approved: "✅", denied: "❌" };
  el.innerHTML = _requests.map(r => `
    <div class="history-item glass-card history-item--${r.status}">
      <span class="history-item__icon">${statusIcon[r.status]}</span>
      <div class="history-item__info">
        <strong>${r.rewardTitle}</strong>
        ${tokenBadge(r.rewardTokenCost)}
      </div>
      <span class="history-item__status badge">${r.status}</span>
    </div>`).join("");
}

async function handleRedeem(rewardId) {
  const reward = _rewards.find(r => r.id === rewardId);
  if (!reward) return;
  if (!confirm(`Redeem "${reward.title}" for ${reward.tokenCost} tokens?`)) return;
  try {
    await createRedeemRequest(appState.household.id, appState.member, reward);
    showToast("Redeem request submitted! 🎁", "success");
  } catch (err) {
    showToast(err.message || "Failed to submit request.", "error");
  }
}
