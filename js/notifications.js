// ============================================================
// Push notification setup (FCM)
// ============================================================
import { messaging, VAPID_KEY } from "./firebase-config.js";
import { updateFcmToken }       from "./firestore.js";
import { appState }             from "./auth.js";
import { showToast }            from "./components/toast.js";

let _tokenSaved = false;

/** Request notification permission and register FCM token.
 *  Call this AFTER a positive user interaction (e.g. first chore complete). */
export async function requestNotificationPermission() {
  if (_tokenSaved)              return;
  if (!messaging)               return; // Not supported in this browser
  if (!("Notification" in window)) return;
  if (Notification.permission === "denied") return;

  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return;

    // Register service worker
    const reg = await navigator.serviceWorker.register("/firebase-messaging-sw.js");

    const { getToken } = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js");
    const token = await getToken(messaging, {
      vapidKey:          VAPID_KEY,
      serviceWorkerRegistration: reg
    });

    if (token && appState.household && appState.user) {
      await updateFcmToken(appState.household.id, appState.user.uid, token);
      _tokenSaved = true;
    }
  } catch (err) {
    console.warn("FCM token error:", err);
  }
}

/** Handle foreground messages (app is open) */
export async function initForegroundMessages() {
  if (!messaging) return;
  const { onMessage } = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js");
  onMessage(messaging, payload => {
    const { title, body } = payload.notification || {};
    if (title) showToast(`${title}${body ? ": " + body : ""}`, "info", 5000);
  });
}
