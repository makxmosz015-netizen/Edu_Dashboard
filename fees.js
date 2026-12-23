// =========================================================
// fees.js
//   Admin:   sets fee items, bills a class, records payments, blocks.
//   Teacher: form teacher sees who owes and can block or unblock.
// One record per student:  fees / studentKey
// =========================================================
import { requireLogin } from "./auth.js";
import { logActivity } from "./activity.js";
import { db } from "./firebase-config.js";
import { feeKey, classKey, round, naira, sum, totals } from "./fee-tools.js";
import {
  collection, getDocs, getDoc, doc, setDoc, updateDoc, query, where, runTransaction
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = function (id) { return document.getElementById(id); };
let isAdmin = false, userId = "", classes = [], students = [], accounts = {};
let chosen = null;   // the student whose payment box is open
let ownItems = false; // true while editing one student's items

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function button(text, className, action) {
  const b = el("button", text, className);
  b.type = "button";
  b.addEventListener("click", function () { action(b); });
  return b;
}
function say(text) { $("status").textContent = text; }
function today() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
function currentClass() { return classes.find(function (c) { return c.id === $("class").value; }); }
function inClass() {
  const key = classKey(currentClass().data.name);
  return students.filter(function (s) { return classKey(s.data.class) === key; });
}
function sameTerm(bill) { return bill.session === $("session").value && bill.term === $("term").value; }
function structureId() {
  return (classKey(currentClass().data.name) + "_" + $("session").value + "_" + $("term").value).replace(/[\/\s]+/g, "-");
}

// Change one student's record safely (two people saving at once cannot lose a payment)
async function change(student, edit) {
  const key = feeKey(student.id, student.data);
  const ref = doc(db, "fees", key);
  accounts[key] = await runTransaction(db, async function (tx) {
    const snapshot = await tx.get(ref);
    const account = snapshot.exists() ? snapshot.data() : { bills: [], payments: [], blocked: false };
    account.name = student.data.name || "";
    account.studentId = student.data.studentId || "";
    account.className = student.data.class || "";
    edit(account);
    const t = totals(account);
    account.owing = t.owing;
    if (t.owing <= 0) account.blocked = false; // paid in full: lock lifts by itself
    tx.set(ref, account);
    return account;
  });
}

// ---------- the fee items editor ----------
function addItemRow(name, amount) {
  const row = el("div", "", "row");
  const n = el("input"); n.placeholder = "Item (e.g. Tuition)"; n.value = name || "";
  const a = el("input"); a.type = "number"; a.min = "0"; a.step = "0.01"; a.placeholder = "Amount"; a.value = amount == null ? "" : amount;
  a.addEventListener("input", itemsTotal);
  row.append(n, a, button("\u00d7", "red", function () { row.remove(); itemsTotal(); }));
  $("items").append(row);
}
function readItems() {
  return Array.from($("items").children).map(function (row) {
    const boxes = row.querySelectorAll("input");
    return { name: boxes[0].value.trim(), amount: round(Number(boxes[1].value)) };
  }).filter(function (item) { return item.name || item.amount; });
}
function itemsTotal() { $("items-total").textContent = "Total: " + naira(sum(readItems(), "amount")); }
function fillItems(items) {
  $("items").innerHTML = "";
  (items && items.length ? items : [{ name: "Tuition" }]).forEach(function (i) { addItemRow(i.name, i.amount); });
  itemsTotal();
  freeze(false);
}
// Stop the items being changed once the class has been billed
function freeze(on) {
  $("items").querySelectorAll("input, button").forEach(function (e) { e.disabled = on; });
  $("add-item").disabled = on;
}
function hasBill(student) {
  const account = accounts[feeKey(student.id, student.data)];
  return !!account && (account.bills || []).some(sameTerm);
}

let savedItems = null; // the class's saved items for this term, if already billed

async function showClassItems() {
  ownItems = false;
  savedItems = null;
  $("items-title").textContent = "Fee items for " + currentClass().data.name;
  $("save-items").textContent = "Save and bill this class";
  $("cancel-own").hidden = true;
  const id = structureId();
  $("items").innerHTML = "";
  $("save-items").disabled = true;
  try {
    const snapshot = await getDoc(doc(db, "feeStructures", id));
    if (id !== structureId() || ownItems) return;
    savedItems = snapshot.exists() ? snapshot.data().items : null;
    fillItems(savedItems);
    if (!savedItems) { $("save-items").disabled = false; return; }

    // already billed: only students added later can still be billed
    freeze(true);
    const left = inClass().filter(function (s) { return !hasBill(s); }).length;
    $("save-items").disabled = !left;
    $("save-items").textContent = left ? "Bill " + left + " new student(s)" : "Class already billed \u2713";
  } catch (error) { say("Could not load the fee items."); }
}

function putBill(account, items, own) {
  account.bills = (account.bills || []).filter(function (b) { return !sameTerm(b); });
  account.bills.push({
    session: $("session").value, term: $("term").value, className: currentClass().data.name,
    items: items, total: sum(items, "amount"), own: own
  });
}

let busy = false; // true while saving, so a second tap does nothing

$("save-items").addEventListener("click", async function () {
  if (busy) return;
  const items = !ownItems && savedItems ? savedItems : readItems();
  if (!items.length || items.some(function (i) { return !i.name || !(i.amount >= 0); })) {
    say("Give every item a name and an amount."); return;
  }
  const total = naira(sum(items, "amount"));
  const term = $("term").value + " " + $("session").value;
  const question = ownItems
    ? "Save " + total + " for " + chosen.data.name + " only, " + term + "?"
    : "Bill " + currentClass().data.name + " " + total + " each for " + term + "?\n\n" +
      inClass().filter(function (s) { return !hasBill(s); }).length + " student(s) will be billed. " +
      "Check the items well: this can be done only once.";
  if (!confirm(question)) return;

  busy = true;
  lock(true);
  say("Saving...");
  try {
    if (ownItems) {
      await change(chosen, function (account) { putBill(account, items, true); });
      logActivity("Fee items changed: " + chosen.data.name, term + ", total " + total);
      say("Saved " + chosen.data.name + "'s items.");
      lock(false); showClassItems(); showStudents(); showPay(chosen);
      busy = false;
      return;
    }
    if (!savedItems) {
      await setDoc(doc(db, "feeStructures", structureId()), {
        className: currentClass().data.name, session: $("session").value, term: $("term").value,
        items: items, total: sum(items, "amount")
      });
    }
    let billed = 0;
    for (const student of inClass()) {
      if (hasBill(student)) continue;
      let added = false;
      await change(student, function (a) {
        added = !(a.bills || []).some(sameTerm); // never bill the same term twice
        if (added) putBill(a, items, false);
      });
      if (added) billed++;
    }
    logActivity("Class billed: " + currentClass().data.name, term + ", " + total + " each, " + billed + " student(s)");
    say("Saved. Billed " + billed + " student(s).");
    alert("Done. " + billed + " student(s) billed " + total + " each.");
    showStudents();
    if (chosen) showPay(chosen);
  } catch (error) { say("Could not save everything. Check your internet and tap the button again."); }
  lock(false);
  await showClassItems();
  busy = false;
});
function lock(on) {
  ["save-items", "record", "class", "session", "term", "own-items"].forEach(function (id) { $(id).disabled = on; });
}

// ---------- payments ----------
function showPay(student) {
  chosen = student;
  const key = feeKey(student.id, student.data);
  const account = accounts[key] || { bills: [], payments: [] };
  const t = totals(account);
  $("pay-box").hidden = false;
  $("pay-name").textContent = student.data.name;
  $("pay-summary").textContent = "Billed " + naira(t.billed) + " · Paid " + naira(t.paid) + " · Balance " + naira(t.owing);
  $("date").value = today();
  const history = $("history");
  history.innerHTML = "";
  (account.payments || []).slice().reverse().forEach(function (p) {
    const card = el("div", "", "card");
    card.append(el("strong", naira(p.amount) + " · " + p.method), el("small", p.date + " · " + p.receiptNo));
    const link = el("a", "Receipt (PDF)", "link");
    link.href = "receipt.html?student=" + encodeURIComponent(key) + "&no=" + encodeURIComponent(p.receiptNo);
    card.append(link, el("span", " "), button("Delete", "red", async function (b) {
      if (!confirm("Delete this payment of " + naira(p.amount) + "? Do this only for a wrong entry.")) return;
      b.disabled = true;
      try {
        await change(student, function (a) { a.payments = a.payments.filter(function (x) { return x.receiptNo !== p.receiptNo; }); });
        logActivity("Payment DELETED: " + student.data.name, naira(p.amount) + " dated " + p.date + ", receipt " + p.receiptNo);
        showPay(student); showStudents();
      } catch (error) { say("Could not delete."); b.disabled = false; }
    }));
    history.append(card);
  });
}

$("record").addEventListener("click", async function () {
  const amount = round(Number($("amount").value));
  const student = chosen;
  const date = $("date").value;
  if (!(amount > 0) || !date) { say("Type the amount and date."); return; }
  const account = accounts[feeKey(student.id, student.data)];
  const owing = account ? totals(account).owing : 0;
  if (amount > owing && !confirm("This is more than the balance of " + naira(owing) + ". Record it anyway?")) return;
  lock(true);
  say("Saving...");
  const receiptNo = "R" + date.replace(/-/g, "") + "-" + Math.random().toString(36).slice(2, 7).toUpperCase();
  try {
    await change(student, function (a) {
      a.payments = a.payments || [];
      a.payments.push({
        receiptNo: receiptNo, amount: amount, date: date, method: $("method").value,
        session: $("session").value, term: $("term").value,
        balanceAfter: round(totals(a).owing - amount)
      });
    });
    $("amount").value = "";
    say("Payment recorded. Receipt " + receiptNo + ".");
    logActivity("Payment recorded: " + student.data.name,
      naira(amount) + " (" + $("method").value + "), receipt " + receiptNo);
    showPay(student); showStudents();
  } catch (error) { say("Could not save the payment. Check your internet."); }
  lock(false);
});

$("own-items").addEventListener("click", function () {
  ownItems = true;
  const account = accounts[feeKey(chosen.id, chosen.data)];
  const bill = account && (account.bills || []).find(sameTerm);
  $("items-title").textContent = "Items for " + chosen.data.name;
  $("save-items").textContent = "Save for this student only";
  $("save-items").disabled = false;
  $("cancel-own").hidden = false;
  fillItems(bill ? bill.items : readItems());
  $("items-title").scrollIntoView();
});

// ---------- the list of students ----------
function showStudents() {
  const list = $("students");
  list.innerHTML = "";
  const mine = inClass();
  let owingTotal = 0, owingCount = 0;
  mine.forEach(function (student) {
    const key = feeKey(student.id, student.data);
    const account = accounts[key];
    const owing = account ? account.owing : 0;
    if (owing > 0) { owingTotal += owing; owingCount++; }
    const card = el("div", "", "card");
    card.append(el("strong", student.data.name || key));
    card.append(el("small", !account ? "Not billed yet" : owing > 0 ? "Owes " + naira(owing) : "Paid up", owing > 0 ? "owing" : ""));
    if (account && account.blocked && owing > 0) card.append(el("small", "BLOCKED from logging in", "owing"));
    if (isAdmin) card.append(button("Payments", "", function () {
      showPay(student);
      if (ownItems) showClassItems();
      $("pay-box").scrollIntoView();
    }), el("span", " "));
    if (owing > 0) {
      const blocked = account.blocked === true;
      card.append(button(blocked ? "Unblock" : "Block", blocked ? "grey" : "red", async function (b) {
        if (!blocked && !confirm("Block " + student.data.name + "? They cannot log in until the fees are paid.")) return;
        b.disabled = true;
        try {
          await updateDoc(doc(db, "fees", key), { blocked: !blocked });
          account.blocked = !blocked;
          logActivity((blocked ? "Unblocked: " : "Blocked: ") + student.data.name, "Owing " + naira(owing));
          showStudents();
        } catch (error) { say("Could not change the block."); b.disabled = false; }
      }));
    }
    list.append(card);
  });
  if (!mine.length) list.append(el("p", "No students in this class."));
  $("class-summary").textContent = owingCount + " owing, " + naira(owingTotal) + " in total";
}

function refresh() {
  chosen = null;
  $("pay-box").hidden = true;
  if (isAdmin) showClassItems();
  showStudents();
}

$("add-item").addEventListener("click", function () { addItemRow(); });
$("cancel-own").addEventListener("click", showClassItems);
["class", "session", "term"].forEach(function (id) { $(id).addEventListener("change", refresh); });

requireLogin(async function (user, profile) {
  userId = user.uid;
  isAdmin = profile.role === "admin";
  if (!isAdmin && profile.role !== "teacher") { window.location.href = "my-fees.html"; return; }
  if (isAdmin) $("back").href = "admin.html";
  document.querySelectorAll(".admin").forEach(function (e) { e.hidden = !isAdmin; });
  try {
    (await getDocs(collection(db, "classes"))).forEach(function (item) {
      const data = item.data();
      if (isAdmin || data.formTeacherUid === userId) classes.push({ id: item.id, data: data });
    });
    (await getDocs(query(collection(db, "users"), where("role", "==", "student")))).forEach(function (item) {
      if (item.data().active !== false) students.push({ id: item.id, data: item.data() });
    });
    (await getDocs(collection(db, "fees"))).forEach(function (item) { accounts[item.id] = item.data(); });
    const settings = await getDoc(doc(db, "settings", "academic"));
    const academic = settings.exists() ? settings.data() : {};
    const sessions = [];
    (await getDocs(collection(db, "sessions"))).forEach(function (item) { sessions.push(item.data().name); });
    if (academic.currentSession && sessions.indexOf(academic.currentSession) < 0) sessions.push(academic.currentSession);
    sessions.sort().reverse().forEach(function (name) { $("session").add(new Option(name, name)); });
    if (academic.currentSession) $("session").value = academic.currentSession;
    if (academic.currentTerm) $("term").value = academic.currentTerm;
  } catch (error) { say("Could not load. Check your internet and that the new rules are published."); return; }

  if (!classes.length) { say(isAdmin ? "Add classes first." : "Only form teachers see fees. Ask the admin to set you under Classes."); return; }
  if (isAdmin && !$("session").value) { say("Add a session first."); return; }
  classes.sort(function (a, b) { return a.data.name.localeCompare(b.data.name, undefined, { numeric: true }); });
  students.sort(function (a, b) { return (a.data.name || "").localeCompare(b.data.name || ""); });
  classes.forEach(function (c) { $("class").add(new Option(c.data.name, c.id)); });
  say("");
  $("page").hidden = false;
  refresh();
});
