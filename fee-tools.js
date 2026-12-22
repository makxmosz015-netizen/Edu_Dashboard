// Small helpers for fees. No database code here.

// Fee records follow the Student ID, so a password reset does not lose them.
// Must match feeKey() in firestore.rules.
export function feeKey(uid, data) {
  const id = String((data && data.studentId) || "").trim().toLowerCase().replace(/\//g, "-");
  return id || uid;
}
export function classKey(name) {
  return String(name || "").toLowerCase().replace(/\s+/g, "");
}
export function round(n) { return Math.round(n * 100) / 100; }
export function naira(n) {
  return "\u20a6" + Number(n || 0).toLocaleString("en-NG", { maximumFractionDigits: 2 });
}
export function sum(rows, key) {
  return round((rows || []).reduce(function (t, r) { return t + Number(r[key] || 0); }, 0));
}
// Totals for one student's record
export function totals(account) {
  const billed = sum(account && account.bills, "total");
  const paid = sum(account && account.payments, "amount");
  return { billed: billed, paid: paid, owing: round(billed - paid) };
}
export function isBlocked(account) {
  return !!account && account.blocked === true && account.owing > 0;
}
