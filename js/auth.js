// ============================================================
// Authentication — Google Sign-In, household setup, state
// ============================================================
import { auth, provider } from "./firebase-config.js";
import {
  signInWithPopup, signInWithRedirect, getRedirectResult, signOut, onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

/** Shared mutable state accessible across the app */
export const appState = {
  user:          null,
  household:     null,
  member:        null,
  pendingInvite: null
};

/** Sign in with Google */
export async function signInWithGoogle() {
  // Always use popup — signInWithRedirect causes Safari ITP to clear sessionStorage
  // Popups work fine on mobile when triggered by a user gesture
  await signInWithPopup(auth, provider);
}

export async function signOutUser() {
  await signOut(auth);
}

/** Bootstrap auth — called once on page load */
export function initAuth() {
  // Capture invite token immediately from the URL hash before any navigation
  const hash = location.hash.replace("#", "");
  if (hash.startsWith("invite/")) {
    const token = hash.split("/")[1];
    localStorage.setItem("pendingInvite", token);
    appState.pendingInvite = token;
    // Clean up the hash so the token isn't re-processed on refresh after claiming
    history.replaceState(null, "", location.pathname);
  }

  // Show login screen immediately — no waiting for Firebase
  showLoginFallback();

  getRedirectResult(auth).catch(() => {});

  // When Firebase resolves auth state, upgrade to app shell if signed in
  onAuthStateChanged(auth, async (user) => {
    try {
      if (user) {
        await handleSignedIn(user);
      }
      // If user is null, login screen is already showing — nothing to do
    } catch (err) {
      console.error("ChoreSync auth error:", err.code, err.message, err);
      showLoginFallback();
      showAuthError(`Sign-in failed: ${err.code || err.message}. Check the browser console for details.`);
    }
  }, (error) => {
    console.error("ChoreSync onAuthStateChanged error:", error);
    showLoginFallback();
  });
}

async function handleSignedIn(user) {
  appState.user = user;

  // Lazy-load Firestore functions to avoid blocking initial module parse
  const {
    createHousehold, getHouseholdForUser, getMember, upsertMember, addMemberToHousehold
  } = await import("./firestore.js");
  const { getInvite, claimInvite } = await import("./utils/invite.js");

  const inviteToken = appState.pendingInvite || localStorage.getItem("pendingInvite");
  let household = await getHouseholdForUser(user.uid);

  if (!household) {
    if (inviteToken) {
      try {
        const invite = await getInvite(inviteToken);
        if (invite) {
          await addMemberToHousehold(invite.householdId, user.uid, {
            displayName: user.displayName,
            email:       user.email,
            photoURL:    user.photoURL
          });
          await claimInvite(inviteToken, user.uid);
          localStorage.removeItem("pendingInvite");
          appState.pendingInvite = null;
          household = await getHouseholdForUser(user.uid);
        } else {
          console.warn("ChoreSync: invite not found, expired, or already claimed:", inviteToken);
          localStorage.removeItem("pendingInvite");
          appState.pendingInvite = null;
        }
      } catch (inviteErr) {
        // Invite processing failed (e.g. Firestore rules, network) — log it and continue
        // to create a fresh household rather than crashing the entire sign-in flow
        console.error("ChoreSync: invite processing failed:", inviteErr.code, inviteErr.message);
        showAuthError(`Could not process invite (${inviteErr.code || inviteErr.message}). Check Firestore rules for the 'invites' collection.`);
        localStorage.removeItem("pendingInvite");
        appState.pendingInvite = null;
      }
    }
    if (!household) {
      const householdId = await createHousehold(user.uid, user.displayName || "Family");
      household = await getHouseholdForUser(user.uid);
    }
  }

  appState.household = household;

  let member = await getMember(household.id, user.uid);
  if (!member) {
    await upsertMember(household.id, user.uid, {
      uid:          user.uid,
      displayName:  user.displayName || "Member",
      email:        user.email || "",
      photoURL:     user.photoURL || null,
      role:         "member",
      tokenBalance: 0,
      fcmToken:     null
    });
    member = await getMember(household.id, user.uid);
  }

  if (member.displayName !== user.displayName || member.photoURL !== user.photoURL) {
    await upsertMember(household.id, user.uid, {
      displayName: user.displayName,
      photoURL:    user.photoURL
    });
    member.displayName = user.displayName;
    member.photoURL    = user.photoURL;
  }

  appState.member = member;
  showAppShell();

  const { router } = await import("./router.js");
  router.navigate(getInitialRoute());
}

async function handleSignedOut() {
  appState.user      = null;
  appState.household = null;
  appState.member    = null;
  showLoginFallback();
}

function showLoginFallback() {
  // Hide the loading spinner
  const loading = document.getElementById("auth-loading");
  if (loading) loading.hidden = true;

  // Hide app shell
  const shell = document.getElementById("app-shell");
  if (shell) shell.hidden = true;

  // Show login view directly — no router needed
  const login = document.getElementById("view-login");
  if (login) login.hidden = false;

  // Attach Google sign-in button handler
  const btn = document.getElementById("btn-google-signin");
  if (btn && !btn._bound) {
    btn._bound = true;
    btn.addEventListener("click", async () => {
      btn.disabled    = true;
      btn.textContent = "Signing in…";
      try {
        await signInWithGoogle();
      } catch (err) {
        console.error("Sign-in error:", err);
        btn.disabled    = false;
        btn.textContent = "Continue with Google";
        // Show error message inline
        const msg = document.getElementById("login-error") || (() => {
          const el = document.createElement("p");
          el.id = "login-error";
          el.style.cssText = "color:#F87171;margin-top:12px;font-size:0.85rem;";
          btn.insertAdjacentElement("afterend", el);
          return el;
        })();
        msg.textContent = err.code === "auth/popup-closed-by-user"
          ? "Sign-in cancelled."
          : "Sign-in failed. Please try again.";
      }
    });
  }
}

function showAuthError(message) {
  const card = document.querySelector(".login-card");
  if (!card) return;
  let el = document.getElementById("login-error");
  if (!el) {
    el = document.createElement("p");
    el.id = "login-error";
    el.style.cssText = "color:#F87171;margin-top:12px;font-size:0.85rem;word-break:break-word;";
    card.appendChild(el);
  }
  el.textContent = message;
}

function showAppShell() {
  const loading = document.getElementById("auth-loading");
  if (loading) loading.hidden = true;

  const shell = document.getElementById("app-shell");
  if (shell) shell.hidden = false;

  // Hide login view
  const login = document.getElementById("view-login");
  if (login) login.hidden = true;

  import("./components/nav.js").then(({ renderNav, initHamburger }) => {
    renderNav();
    initHamburger();
  });
  updateHeaderUser();
}

function updateHeaderUser() {
  const nameEl  = document.getElementById("header-username");
  const tokenEl = document.getElementById("header-tokens");
  const avatarEl = document.getElementById("header-avatar");
  if (nameEl)  nameEl.textContent  = appState.member?.displayName || "";
  if (tokenEl) tokenEl.textContent = `${appState.member?.tokenBalance ?? 0} tokens`;
  if (avatarEl && appState.member) {
    import("./components/avatar.js").then(({ avatarHTML }) => {
      avatarEl.innerHTML = avatarHTML(appState.member, 36);
    });
  }
}

function getInitialRoute() {
  const hash = location.hash.replace("#", "");
  if (hash && !hash.startsWith("invite/")) return hash;
  return "today";
}

export function listenCurrentMember(callback) {
  if (!appState.household || !appState.user) return;
  Promise.all([
    import("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js"),
    import("./firebase-config.js")
  ]).then(([{ onSnapshot, doc }, { db }]) => {
    onSnapshot(
      doc(db, "households", appState.household.id, "members", appState.user.uid),
      snap => {
        if (snap.exists()) {
          appState.member = { id: snap.id, ...snap.data() };
          updateHeaderUser();
          callback?.(appState.member);
        }
      }
    );
  });
}
