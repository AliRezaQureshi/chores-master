// ============================================================
// Navigation component — bottom nav (mobile) + sidebar (desktop)
// ============================================================

import { appState } from "../auth.js";

const NAV_ITEMS = [
  { id: "today",     label: "Today",    icon: "✓",  requiresAdmin: false },
  { id: "calendar",  label: "Calendar", icon: "📅", requiresAdmin: false },
  { id: "chores",    label: "Chores",   icon: "📋", requiresAdmin: false },
  { id: "rewards",   label: "Rewards",  icon: "🎁", requiresAdmin: false },
  { id: "dashboard", label: "Admin",    icon: "⚙️", requiresAdmin: true  }
];

export function renderNav() {
  const isAdmin = appState.member?.role === "admin";
  const items   = NAV_ITEMS.filter(i => !i.requiresAdmin || isAdmin);
  const current = location.hash.replace("#", "") || "today";

  const itemsHTML = items.map(i => `
    <a href="#${i.id}" class="nav__item ${current === i.id ? "nav__item--active" : ""}"
       data-view="${i.id}" aria-label="${i.label}">
      <span class="nav__icon">${i.icon}</span>
      <span class="nav__label">${i.label}</span>
    </a>`).join("");

  // Bottom nav (mobile)
  const bottom = document.getElementById("bottom-nav");
  if (bottom) bottom.innerHTML = itemsHTML;

  // Sidebar nav (desktop)
  const sidebar = document.getElementById("sidebar-nav");
  if (sidebar) {
    sidebar.innerHTML = `
      <div class="sidebar__logo">
        <span class="sidebar__logo-icon">🏆</span>
        <span class="sidebar__logo-text">Chores Master</span>
      </div>
      <nav class="sidebar__links">${itemsHTML.replace(/nav__item/g, "sidebar__link nav__item")}</nav>
    `;
  }
}

export function updateNavActive(viewId) {
  document.querySelectorAll("[data-view]").forEach(el => {
    el.classList.toggle("nav__item--active", el.dataset.view === viewId);
  });
}

export function initHamburger() {
  const btn = document.getElementById("hamburger-btn");
  const sidebar = document.getElementById("sidebar-nav");
  if (!btn || !sidebar) return;
  btn.addEventListener("click", () => {
    sidebar.classList.toggle("sidebar--collapsed");
    btn.setAttribute("aria-expanded", String(!sidebar.classList.contains("sidebar--collapsed")));
  });
}
