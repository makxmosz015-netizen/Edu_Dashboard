// =========================================================
// parent.js - what a parent sees. View only.
// =========================================================
import { requireRole, logout, changePassword, passwordErrorMessage } from "./auth.js";
import { db } from "./firebase-config.js";
import { naira, totals, isBlocked } from "./fee-tools.js";
import { collection, getDocs, getDoc, doc, query, where } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = function (id) { return document.getElementById(id); };
function add(box, tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  box.append(node);
  return node;
}

async function showNews() {
  const box = $("news");
  try {
    const rows = [];
    (await getDocs(collection(db, "announcements"))).forEach(function (item) { rows.push(item.data()); });
    rows.sort(function (a, b) { return b.createdAt - a.createdAt; });
    rows.forEach(function (n) {
      const card = add(box, "div", "", "card");
      add(card, "strong", n.title);
      add(card, "small", new Date(n.createdAt).toLocaleDateString());
      add(card, "p", n.message).style.whiteSpace = "pre-wrap";
    });
    if (!rows.length) add(box, "p", "No announcements yet.");
  } catch (error) { add(box, "p", "Could not load announcements."); }
}

async function showChild(child) {
  const section = add($("children"), "section");
  add(section, "h2", child.name);
  const results = add(section, "div");
  const attendance = add(section, "div");
  const fees = add(section, "div");

  // Fees first: they decide whether results are hidden
  let account = null;
  try {
    const snapshot = await getDoc(doc(db, "fees", child.key));
    account = snapshot.exists() ? snapshot.data() : null;
  } catch (error) { add(fees, "p", "Could not load fees."); }

  add(results, "h2", "Results");
  if (isBlocked(account)) {
    add(results, "p", "Results are hidden until the school fees are paid in full.", "owing");
  } else {
    try {
      const cards = [];
      (await getDocs(query(collection(db, "reportCards"),
        where("studentUid", "==", child.uid), where("published", "==", true))))
        .forEach(function (item) { cards.push({ id: item.id, data: item.data() }); });
      cards.forEach(function (card) {
        const line = add(results, "div", "", "card");
        add(line, "a", card.data.term + " " + card.data.session, "link").href = "report-card.html?card=" + encodeURIComponent(card.id);
      });
      if (!cards.length) add(results, "p", "No report cards published yet.");
    } catch (error) { add(results, "p", "Could not load results."); }
  }

  add(attendance, "h2", "Attendance");
  try {
    const terms = {};
    (await getDocs(query(collection(db, "childAttendance"), where("studentKey", "==", child.key))))
      .forEach(function (item) {
        Object.values(item.data().marks || {}).forEach(function (day) {
          const name = day.term + " " + day.session;
          terms[name] = terms[name] || { opened: 0, present: 0 };
          ["am", "pm"].forEach(function (half) {
            if (day[half] === undefined) return;
            terms[name].opened++;
            if (day[half]) terms[name].present++;
          });
        });
      });
    Object.keys(terms).forEach(function (name) {
      const line = add(attendance, "div", "", "line");
      add(line, "span", name);
      add(line, "span", "Present " + terms[name].present + " of " + terms[name].opened);
    });
    if (!Object.keys(terms).length) add(attendance, "p", "Nothing marked yet.");
  } catch (error) { add(attendance, "p", "Could not load attendance."); }

  add(fees, "h2", "Fees and receipts");
  if (!account) { add(fees, "p", "No fees billed yet."); return; }
  account.bills.forEach(function (bill) {
    add(fees, "p", bill.term + " " + bill.session, "total");
    bill.items.forEach(function (item) {
      const line = add(fees, "div", "", "line");
      add(line, "span", item.name);
      add(line, "span", naira(item.amount));
    });
  });
  const t = totals(account);
  add(fees, "p", "Paid " + naira(t.paid) + " · Balance " + naira(t.owing), t.owing > 0 ? "total owing" : "total");
  account.payments.slice().reverse().forEach(function (p) {
    const card = add(fees, "div", "", "card");
    add(card, "a", "Receipt: " + naira(p.amount) + " on " + p.date, "link").href =
      "receipt.html?student=" + encodeURIComponent(child.key) + "&no=" + encodeURIComponent(p.receiptNo);
  });
}

$("logout").addEventListener("click", logout);
$("password-form").addEventListener("submit", async function (event) {
  event.preventDefault();
  try {
    await changePassword($("current").value, $("new").value);
    $("pw-message").textContent = "Password changed.";
    event.target.reset();
  } catch (error) { $("pw-message").textContent = passwordErrorMessage(error); }
});

requireRole("parent", async function (user, profile) {
  $("status").textContent = "Welcome, " + profile.name;
  showNews();
  for (const child of profile.children || []) await showChild(child);
});
