// =========================================================
// subscription.js - checks the school's PIN and its end date
//
// Everything lives in ONE database document:  subscription / current
//   pinSalt, pinHash  (string)    the school's PIN, scrambled (see pin-hash.js)
//   validUntil        (timestamp) the last day the school may use the portal
//
// Only the owner can change this document (in the Firebase console).
// Anyone can read it, because the home page checks the PIN before login.
// The database rules also refuse all data once validUntil has passed.
// =========================================================
import { db } from "./firebase-config.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { hashPin } from "./pin-hash.js";

const PIN_KEY = "edu-school-pin-ok";
const PIN_HOURS = 8;

// Read the subscription document.
export async function loadSubscription() {
  if (!db) return { found: false, data: null, error: "no-school" };
  try {
    const snapshot = await getDoc(doc(db, "subscription", "current"));
    if (snapshot.exists()) return { found: true, data: snapshot.data() };
    return { found: false, data: null };
  } catch (error) {
    return { found: false, data: null, error: error.code || "error" };
  }
}

// What does the document say today?  "active", "expired" or "none".
export function evaluate(data, now) {
  now = now || new Date();
  if (!data || !data.validUntil) return { state: "none", validUntil: null, daysLeft: 0 };

  const until = typeof data.validUntil.toDate === "function"
    ? data.validUntil.toDate()
    : new Date(data.validUntil);

  return {
    state: until.getTime() > now.getTime() ? "active" : "expired",
    validUntil: until,
    daysLeft: Math.max(0, Math.ceil((until.getTime() - now.getTime()) / 86400000))
  };
}

// Check a typed PIN. Possible answers:
//   "ok"       right PIN, subscription running
//   "expired"  right PIN, but the end date has passed
//   "invalid"  wrong PIN (or this school has no PIN yet) = not subscribed
//   "error"    could not reach the database
export async function checkAccess(pin) {
  const result = await loadSubscription();
  if (result.error) return { result: "error" };

  const data = result.data;
  if (!data || !data.pinHash) return { result: "invalid" };

  const hash = await hashPin(pin, data.pinSalt || "");
  if (hash !== data.pinHash) return { result: "invalid" };

  const info = evaluate(data);
  if (info.state === "active") return { result: "ok", info: info };
  return { result: "expired", info: info };
}

// Remember (for this browser tab, for 8 hours) that a valid PIN was entered.
export function markPinOk() {
  try { sessionStorage.setItem(PIN_KEY, String(Date.now())); } catch (error) { /* ignore */ }
}

export function pinIsOk() {
  try {
    const stamp = Number(sessionStorage.getItem(PIN_KEY));
    return stamp > 0 && Date.now() - stamp < PIN_HOURS * 3600000;
  } catch (error) {
    return true; // browser blocks storage: do not lock people out
  }
}

export function formatDate(date) {
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
