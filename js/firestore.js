// ============================================================
// Firestore data layer — all reads/writes go through here
// ============================================================
import { db } from "./firebase-config.js";
import {
  collection, doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc,
  onSnapshot, query, where, orderBy, serverTimestamp, runTransaction,
  increment, arrayUnion, Timestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// ── Households ───────────────────────────────────────────────

export async function createHousehold(uid, displayName) {
  const hRef = doc(collection(db, "households"));
  await setDoc(hRef, {
    name:       `${displayName}'s Home`,
    adminUid:   uid,
    createdAt:  serverTimestamp(),
    memberUids: [uid]
  });
  await setDoc(doc(db, "households", hRef.id, "members", uid), {
    uid, displayName, role: "admin", tokenBalance: 0,
    fcmToken: null, joinedAt: serverTimestamp()
  });
  return hRef.id;
}

export async function getHouseholdForUser(uid) {
  const snap = await getDocs(
    query(collection(db, "households"), where("memberUids", "array-contains", uid))
  );
  if (snap.empty) return null;
  const d = snap.docs[0];
  return { id: d.id, ...d.data() };
}

export async function updateHouseholdName(householdId, name) {
  await updateDoc(doc(db, "households", householdId), { name });
}

// ── Members ──────────────────────────────────────────────────

export function listenMembers(householdId, callback) {
  return onSnapshot(
    collection(db, "households", householdId, "members"),
    snap => callback(snap.docs.map(d => ({ id: d.id, ...d.data() })))
  );
}

export async function getMember(householdId, uid) {
  const snap = await getDoc(doc(db, "households", householdId, "members", uid));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function upsertMember(householdId, uid, data) {
  await setDoc(doc(db, "households", householdId, "members", uid), data, { merge: true });
}

export async function addMemberToHousehold(householdId, uid, profile) {
  // Use arrayUnion — no read required, works even when user lacks pre-existing read permission
  const hRef = doc(db, "households", householdId);
  await updateDoc(hRef, { memberUids: arrayUnion(uid) });
  await setDoc(doc(db, "households", householdId, "members", uid), {
    uid,
    displayName: profile.displayName || "Member",
    email:       profile.email || "",
    photoURL:    profile.photoURL || null,
    role:        "member",
    tokenBalance: 0,
    fcmToken:    null,
    joinedAt:    serverTimestamp()
  });
}

export async function removeMember(householdId, uid) {
  const hRef = doc(db, "households", householdId);
  const hSnap = await getDoc(hRef);
  if (!hSnap.exists()) return;
  const uids = (hSnap.data().memberUids || []).filter(u => u !== uid);
  await updateDoc(hRef, { memberUids: uids });
  await deleteDoc(doc(db, "households", householdId, "members", uid));
}

export async function updateFcmToken(householdId, uid, fcmToken) {
  await updateDoc(doc(db, "households", householdId, "members", uid), { fcmToken });
}

// ── Chores ───────────────────────────────────────────────────

export function listenChores(householdId, callback) {
  return onSnapshot(
    query(
      collection(db, "households", householdId, "chores"),
      where("isActive", "==", true)
    ),
    snap => callback(snap.docs.map(d => ({ id: d.id, ...d.data() })))
  );
}

export async function createChore(householdId, data) {
  return addDoc(collection(db, "households", householdId, "chores"), {
    ...data,
    isActive:  true,
    createdAt: serverTimestamp()
  });
}

export async function updateChore(householdId, choreId, data) {
  await updateDoc(doc(db, "households", householdId, "chores", choreId), data);
}

export async function deleteChore(householdId, choreId) {
  await updateDoc(doc(db, "households", householdId, "chores", choreId), { isActive: false });
}

// ── Chore Completions ─────────────────────────────────────────

export function listenCompletionsForDate(householdId, dateKey, callback) {
  return onSnapshot(
    query(
      collection(db, "households", householdId, "choreCompletions"),
      where("dateKey", "==", dateKey)
    ),
    snap => callback(snap.docs.map(d => ({ id: d.id, ...d.data() })))
  );
}

export function listenAllCompletions(householdId, callback) {
  return onSnapshot(
    collection(db, "households", householdId, "choreCompletions"),
    snap => callback(snap.docs.map(d => ({ id: d.id, ...d.data() })))
  );
}

/**
 * Mark a chore complete for today.
 * Uses a transaction to atomically create the completion record and increment token balance.
 */
export async function completeChore(householdId, chore, uid, dateKeyStr) {
  const completionRef = doc(collection(db, "households", householdId, "choreCompletions"));
  const memberRef     = doc(db, "households", householdId, "members", uid);

  await runTransaction(db, async (tx) => {
    // Prevent duplicate completion for same chore+member+date
    const existing = await getDocs(query(
      collection(db, "households", householdId, "choreCompletions"),
      where("choreId",     "==", chore.id),
      where("completedBy", "==", uid),
      where("dateKey",     "==", dateKeyStr)
    ));
    if (!existing.empty) return; // already completed

    tx.set(completionRef, {
      choreId:          chore.id,
      completedBy:      uid,
      completedAt:      serverTimestamp(),
      dateKey:          dateKeyStr,
      tokenAwarded:     chore.tokenValue || 0,
      notificationSent: false
    });
    tx.update(memberRef, { tokenBalance: increment(chore.tokenValue || 0) });
  });
}

export async function uncompleteChore(householdId, choreId, uid, dateKeyStr) {
  const snap = await getDocs(query(
    collection(db, "households", householdId, "choreCompletions"),
    where("choreId",     "==", choreId),
    where("completedBy", "==", uid),
    where("dateKey",     "==", dateKeyStr)
  ));
  if (snap.empty) return;
  const completionDoc = snap.docs[0];
  const tokenAwarded  = completionDoc.data().tokenAwarded || 0;
  const memberRef     = doc(db, "households", householdId, "members", uid);

  await runTransaction(db, async (tx) => {
    tx.delete(completionDoc.ref);
    tx.update(memberRef, { tokenBalance: increment(-tokenAwarded) });
  });
}

// ── Rewards ───────────────────────────────────────────────────

export function listenRewards(householdId, callback) {
  return onSnapshot(
    query(
      collection(db, "households", householdId, "rewards"),
      where("isActive", "==", true)
    ),
    snap => callback(snap.docs.map(d => ({ id: d.id, ...d.data() })))
  );
}

export async function createReward(householdId, data) {
  return addDoc(collection(db, "households", householdId, "rewards"), {
    ...data,
    isActive:  true,
    createdAt: serverTimestamp()
  });
}

export async function updateReward(householdId, rewardId, data) {
  await updateDoc(doc(db, "households", householdId, "rewards", rewardId), data);
}

export async function deleteReward(householdId, rewardId) {
  await updateDoc(doc(db, "households", householdId, "rewards", rewardId), { isActive: false });
}

// ── Redeem Requests ──────────────────────────────────────────

export function listenRedeemRequests(householdId, callback) {
  return onSnapshot(
    query(
      collection(db, "households", householdId, "redeemRequests"),
      orderBy("requestedAt", "desc")
    ),
    snap => callback(snap.docs.map(d => ({ id: d.id, ...d.data() })))
  );
}

export async function createRedeemRequest(householdId, member, reward) {
  if ((member.tokenBalance || 0) < reward.tokenCost) {
    throw new Error("Insufficient tokens");
  }
  return addDoc(collection(db, "households", householdId, "redeemRequests"), {
    rewardId:        reward.id,
    rewardTitle:     reward.title,
    rewardTokenCost: reward.tokenCost,
    requestedBy:     member.uid,
    requestedByName: member.displayName,
    status:          "pending",
    requestedAt:     serverTimestamp(),
    resolvedAt:      null,
    resolvedBy:      null
  });
}

export async function resolveRedeemRequest(householdId, request, adminUid, approve) {
  const reqRef    = doc(db, "households", householdId, "redeemRequests", request.id);
  const memberRef = doc(db, "households", householdId, "members", request.requestedBy);

  await runTransaction(db, async (tx) => {
    tx.update(reqRef, {
      status:     approve ? "approved" : "denied",
      resolvedAt: serverTimestamp(),
      resolvedBy: adminUid
    });
    if (approve) {
      tx.update(memberRef, { tokenBalance: increment(-request.rewardTokenCost) });
    }
  });
}
