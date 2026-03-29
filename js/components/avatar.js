// ============================================================
// Avatar component — photo or initials fallback
// ============================================================

const COLORS = ["#7C3AED","#06B6D4","#F472B6","#FBBF24","#10B981","#EF4444","#3B82F6","#8B5CF6"];

function colorForUid(uid) {
  let hash = 0;
  for (let i = 0; i < (uid || "").length; i++) hash = ((hash << 5) - hash) + uid.charCodeAt(i);
  return COLORS[Math.abs(hash) % COLORS.length];
}

function initials(name) {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Returns an <img> or <div> element representing the user's avatar.
 * @param {object} member  { uid, displayName, photoURL }
 * @param {number} size    px size (default 36)
 */
export function avatarEl(member, size = 36) {
  if (member?.photoURL) {
    const img = document.createElement("img");
    img.src   = member.photoURL;
    img.alt   = member.displayName || "Avatar";
    img.className = "avatar";
    img.style.cssText = `width:${size}px;height:${size}px;border-radius:50%;object-fit:cover;`;
    img.onerror = () => img.replaceWith(initialsEl(member, size));
    return img;
  }
  return initialsEl(member, size);
}

function initialsEl(member, size) {
  const el = document.createElement("div");
  el.className = "avatar avatar--initials";
  el.textContent = initials(member?.displayName);
  el.style.cssText = `
    width:${size}px;height:${size}px;border-radius:50%;
    background:${colorForUid(member?.uid)};
    color:#fff;font-weight:700;font-size:${Math.round(size * 0.38)}px;
    display:flex;align-items:center;justify-content:center;
    flex-shrink:0;user-select:none;
  `;
  return el;
}

/** Returns avatar HTML string (for innerHTML contexts) */
export function avatarHTML(member, size = 36) {
  if (member?.photoURL) {
    return `<img src="${member.photoURL}" alt="${member.displayName || ''}"
      class="avatar" style="width:${size}px;height:${size}px;border-radius:50%;object-fit:cover;"
      onerror="this.style.display='none'">`;
  }
  const bg  = colorForUid(member?.uid);
  const txt = initials(member?.displayName);
  const fs  = Math.round(size * 0.38);
  return `<div class="avatar avatar--initials"
    style="width:${size}px;height:${size}px;border-radius:50%;background:${bg};
    color:#fff;font-weight:700;font-size:${fs}px;
    display:flex;align-items:center;justify-content:center;flex-shrink:0;">${txt}</div>`;
}
