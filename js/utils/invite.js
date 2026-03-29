import { db }    from "../firebase-config.js";
import { doc, setDoc, getDoc, updateDoc, serverTimestamp, Timestamp } from
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

/** Generate a random invite token (UUID-style) */
function generateToken() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : Math.random().toString(36).substring(2) + Date.now().toString(36);
}

/** Create an invite link for a household. Returns the full URL. */
export async function createInvite(householdId, createdByUid) {
  const token = generateToken();
  const expiresAt = Timestamp.fromMillis(Date.now() + 7 * 24 * 60 * 60 * 1000); // +7 days

  await setDoc(doc(db, "invites", token), {
    householdId,
    createdBy: createdByUid,
    createdAt: serverTimestamp(),
    expiresAt,
    claimedBy:  null,
    claimedAt:  null,
    isActive:   true
  });

  return `${location.origin}${location.pathname}#invite/${token}`;
}

/** Fetch an invite document. Returns null if not found or expired/claimed. */
export async function getInvite(token) {
  const snap = await getDoc(doc(db, "invites", token));
  if (!snap.exists()) return null;
  const data = snap.data();
  if (!data.isActive || data.claimedBy) return null;
  if (data.expiresAt.toMillis() < Date.now()) return null;
  return { id: snap.id, ...data };
}

/** Mark an invite as claimed by a user */
export async function claimInvite(token, uid) {
  await updateDoc(doc(db, "invites", token), {
    claimedBy: uid,
    claimedAt: serverTimestamp(),
    isActive:  false
  });
}
