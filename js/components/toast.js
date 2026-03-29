// ============================================================
// Toast notification component
// ============================================================

let _container = null;

function getContainer() {
  if (!_container) {
    _container = document.createElement("div");
    _container.id = "toast-container";
    document.body.appendChild(_container);
  }
  return _container;
}

/**
 * Show a toast message
 * @param {string} message
 * @param {"success"|"error"|"info"|"warning"} type
 * @param {number} duration  ms before auto-dismiss (default 3500)
 */
export function showToast(message, type = "info", duration = 3500) {
  const container = getContainer();
  const toast = document.createElement("div");
  toast.className = `toast toast--${type}`;

  const icons = { success: "✓", error: "✕", info: "ℹ", warning: "⚠" };
  toast.innerHTML = `<span class="toast__icon">${icons[type] ?? "ℹ"}</span>
                     <span class="toast__msg">${message}</span>`;

  container.appendChild(toast);
  // trigger animation
  requestAnimationFrame(() => toast.classList.add("toast--visible"));

  const dismiss = () => {
    toast.classList.remove("toast--visible");
    toast.addEventListener("transitionend", () => toast.remove(), { once: true });
  };

  const timer = setTimeout(dismiss, duration);
  toast.addEventListener("click", () => { clearTimeout(timer); dismiss(); });
}
