// ============================================================
// Firebase Cloud Messaging Service Worker
// IMPORTANT: This file MUST stay at the domain root.
// Uses importScripts (compat SDK) — ES module imports don't work in SW.
// ============================================================

importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");

// IMPORTANT: Paste your Firebase config here (same values as firebase-config.js)
firebase.initializeApp({
  apiKey: "AIzaSyBTDABP4EMAsW1uLz8_GzGUJEOLlqYL_iw",
  authDomain: "choremanagement-b3071.firebaseapp.com",
  projectId: "choremanagement-b3071",
  storageBucket: "choremanagement-b3071.firebasestorage.app",
  messagingSenderId: "1042049261891",
  appId: "1:1042049261891:web:c0c8db87b616eb3a84cff6"
});

const messaging = firebase.messaging();

// Handle background messages (app is closed or in background)
messaging.onBackgroundMessage(payload => {
  const { title = "Chores Master", body = "You have a new notification" } = payload.notification || {};
  self.registration.showNotification(title, {
    body,
    icon:  "/icons/icon-192.png",
    badge: "/icons/icon-96.png",
    data:  payload.data || {}
  });
});

// Handle notification click — open or focus the app
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const url = self.location.origin;
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(windowClients => {
      for (const client of windowClients) {
        if (client.url.startsWith(url) && "focus" in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) return clients.openWindow(url);
    })
  );
});
