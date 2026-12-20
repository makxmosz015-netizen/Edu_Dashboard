// =========================================================
// gate.js - used on login.html
// People must enter the school PIN on the home page first.
// If they did not, or the subscription has expired, send them back home.
//
// NOTE: this is the front door. The REAL lock is in firestore.rules,
// which refuses all data when the subscription has expired.
// =========================================================
import { loadSubscription, evaluate, pinIsOk } from "./subscription.js";

if (!pinIsOk() || !window.SCHOOL_CODE) {
  window.location.replace("index.html");
} else {
  const result = await loadSubscription();
  if (evaluate(result.data).state === "expired") {
    window.location.replace("index.html?expired=1");
  }
}
