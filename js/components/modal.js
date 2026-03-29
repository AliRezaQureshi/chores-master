// ============================================================
// Generic modal helper
// ============================================================

let _activeModal = null;
let _prevFocus   = null;

/** Open a modal element by its ID */
export function openModal(id) {
  closeModal(); // close any open modal first
  const el = document.getElementById(id);
  if (!el) return;
  _prevFocus = document.activeElement;
  _activeModal = el;
  el.removeAttribute("hidden");
  el.classList.add("modal--open");
  document.body.classList.add("modal-open");
  // focus first focusable element
  const focusable = el.querySelector("button, input, select, textarea, [tabindex]");
  if (focusable) focusable.focus();
}

/** Close the currently open modal */
export function closeModal() {
  if (!_activeModal) return;
  _activeModal.classList.remove("modal--open");
  _activeModal.setAttribute("hidden", "");
  document.body.classList.remove("modal-open");
  if (_prevFocus) _prevFocus.focus();
  _activeModal = null;
}

/** Close modal when clicking the overlay background */
export function initModalOverlay() {
  const overlay = document.getElementById("modal-overlay");
  if (!overlay) return;
  overlay.addEventListener("click", e => {
    if (e.target === overlay) closeModal();
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") closeModal();
  });
}

/** Convenience: set innerHTML of a modal and open it */
export function showModal(id, html) {
  const el = document.getElementById(id);
  if (!el) return;
  el.innerHTML = html;
  openModal(id);
}
