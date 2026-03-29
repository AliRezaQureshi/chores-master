// ============================================================
// Token utilities
// ============================================================

/** Returns true if a member has enough tokens to redeem a reward */
export function canRedeem(member, reward) {
  return (member?.tokenBalance ?? 0) >= (reward?.tokenCost ?? 0);
}

/** Format token count with label */
export function formatTokens(count) {
  return `${count ?? 0} ${count === 1 ? "token" : "tokens"}`;
}

/**
 * Returns the CSS class for a token cost amount.
 * 1        → silver
 * 2–4      → gold
 * 5+       → platinum
 */
export function tokenTierClass(cost) {
  const n = Number(cost) || 0;
  if (n >= 5) return "token-tier--platinum";
  if (n >= 2) return "token-tier--gold";
  return "token-tier--silver";
}

/** Returns a styled token badge HTML string */
export function tokenBadge(cost, forceTier) {
  const cls = forceTier || tokenTierClass(cost);
  return `<span class="token-badge ${cls}">🪙 ${cost}</span>`;
}
