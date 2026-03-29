// ============================================================
// PASTE YOUR FIREBASE CONFIG HERE
// Get this from: Firebase Console → Project Settings → General
// → Your apps → </> Web → SDK setup and configuration
// ============================================================
const firebaseConfig = {
  apiKey: "AIzaSyBTDABP4EMAsW1uLz8_GzGUJEOLlqYL_iw",
  authDomain: "choremanagement-b3071.firebaseapp.com",
  projectId: "choremanagement-b3071",
  storageBucket: "choremanagement-b3071.firebasestorage.app",
  messagingSenderId: "1042049261891",
  appId: "1:1042049261891:web:c0c8db87b616eb3a84cff6"
};

// ============================================================
// Firebase SDK — loaded via CDN in index.html as ES modules
// This file just initializes and exports the instances.
// ============================================================
import { initializeApp }          from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore }           from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getMessaging, isSupported } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js";

const app = initializeApp(firebaseConfig);

export const auth     = getAuth(app);
export const db       = getFirestore(app);
export const provider = new GoogleAuthProvider();

// FCM is not supported in all browsers (e.g. Safari without PWA install)
// We initialize lazily and check support before using
export let messaging = null;
isSupported().then(supported => {
  if (supported) messaging = getMessaging(app);
});

// VAPID key for FCM web push — get from:
// Firebase Console → Project Settings → Cloud Messaging → Web Push certificates → Key pair
export const VAPID_KEY = "BEpsJr38MqkYaeuUXQDTcp40ZdLzP-5aCJ7sdpg7MpY_6v-oBuMFmltgVOalya38pXDmTexuBfWKD0YC9JiMa_k";
