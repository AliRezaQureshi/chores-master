// ============================================================
// Hash-based SPA router
// ============================================================

// View modules — lazy loaded on first navigation to each view
const VIEW_MODULES = {
  login:     () => import("./views/login.js"),
  today:     () => import("./views/today.js"),
  calendar:  () => import("./views/calendar.js"),
  chores:    () => import("./views/chores.js"),
  rewards:   () => import("./views/rewards.js"),
  dashboard: () => import("./views/dashboard.js")
};

let _currentView    = null;
let _currentModule  = null;

export const router = {
  navigate(viewId) {
    // Handle invite route specially
    if (viewId?.startsWith("invite/")) {
      handleInviteRoute(viewId.split("/")[1]);
      return;
    }

    // Guard: if not logged in, always show login
    const { appState } = require_appState();
    if (!appState?.user && viewId !== "login") {
      setHash("login");
      return;
    }

    // Guard: admin-only views
    if (viewId === "dashboard" && appState?.member?.role !== "admin") {
      setHash("today");
      return;
    }

    const target = VIEW_MODULES[viewId] ? viewId : "today";
    setHash(target);
    mountView(target);
  }
};

function setHash(viewId) {
  if (location.hash !== `#${viewId}`) {
    history.replaceState(null, "", `#${viewId}`);
  }
}

async function mountView(viewId) {
  if (_currentView === viewId) return;

  // Unmount previous view
  if (_currentModule?.unmount) {
    try { _currentModule.unmount(); } catch (e) {}
  }

  // Hide all views
  document.querySelectorAll(".view").forEach(el => el.setAttribute("hidden", ""));

  // Show target view
  const viewEl = document.getElementById(`view-${viewId}`);
  if (viewEl) viewEl.removeAttribute("hidden");

  _currentView = viewId;

  // Update nav active state
  import("./components/nav.js").then(({ updateNavActive }) => updateNavActive(viewId));

  // Load and mount module
  if (VIEW_MODULES[viewId]) {
    const mod = await VIEW_MODULES[viewId]();
    _currentModule = mod;
    if (mod.mount) mod.mount();
  }
}

function handleInviteRoute(token) {
  // Store token in sessionStorage in case user needs to sign in first
  sessionStorage.setItem("pendingInvite", token);
  const { appState } = require_appState();
  if (!appState?.user) {
    // Not logged in — go to login, invite will be processed post-auth
    setHash("login");
    mountView("login");
  }
  // If already logged in, auth.js handleSignedIn will process it on next call
  // (handled in auth.js via sessionStorage)
}

// Lazy getter — avoids circular import; appState exposed on window by index.html
function require_appState() {
  return { appState: window.__appState || null };
}

// Listen for hash changes (back/forward navigation)
window.addEventListener("hashchange", () => {
  const hash = location.hash.replace("#", "");
  if (hash) router.navigate(hash);
});
