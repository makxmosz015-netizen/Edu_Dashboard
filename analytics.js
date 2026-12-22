// =========================================================
// analytics.js - admin only, read only
// =========================================================
import { requireRole } from "./auth.js";
import { db } from "./firebase-config.js";
import { naira, sum, round } from "./fee-tools.js";
import { classKey } from "./attendance-tools.js";
import { collection, getDocs, getDoc, doc, query, where } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = function (id) { return document.getElementById(id); };
let students = [], staff = [], parents = [], classNames = {}, accounts = [];
let loadNumber = 0;

function add(box, tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  box.append(node);
  return node;
}
function stats(box, pairs) {
  const grid = add(box, "div", undefined, "stats");
  pairs.forEach(function (p) {
    const card = add(grid, "div", undefined, "stat");
    add(card, "b", p[1]);
    add(card, "span", p[0]);
  });
}
// one labelled bar, value out of max
function bar(box, label, text, value, max) {
  const row = add(box, "div", undefined, "bar");
  const line = add(row, "div", undefined, "line");
  add(line, "span", label);
  add(line, "strong", text);
  const fill = add(add(row, "div", undefined, "track"), "div", undefined, "fill");
  fill.style.width = (max > 0 ? Math.min(100, value / max * 100) : 0) + "%";
}
function percent(part, whole) { return whole > 0 ? Math.round(part / whole * 100) + "%" : "-"; }
function name(value) { return classNames[classKey(value)] || value || "No class"; }
function sorted(keys) { return keys.sort(function (a, b) { return a.localeCompare(b, undefined, { numeric: true }); }); }
async function read(q) {
  const rows = [];
  (await getDocs(q)).forEach(function (item) { rows.push(item.data()); });
  return rows;
}

function showEnrolment() {
  const box = $("enrolment");
  box.innerHTML = "";
  stats(box, [["Students", students.length], ["Teachers", staff.length], ["Parents", parents.length],
    ["Classes", Object.keys(classNames).length]]);
  const count = {};
  Object.values(classNames).forEach(function (n) { count[n] = 0; });
  students.forEach(function (s) { const n = name(s.class); count[n] = (count[n] || 0) + 1; });
  const most = Math.max.apply(null, Object.values(count).concat(1));
  sorted(Object.keys(count)).forEach(function (n) { bar(box, n, count[n], count[n], most); });
}

function showAttendance(records) {
  const box = $("attendance");
  box.innerHTML = "";
  const byClass = {};
  let present = 0, total = 0;
  records.forEach(function (r) {
    const n = name(r.classKey);
    byClass[n] = byClass[n] || { present: 0, total: 0 };
    ["am", "pm"].forEach(function (half) {
      Object.values(r[half] || {}).forEach(function (here) {
        byClass[n].total++; total++;
        if (here) { byClass[n].present++; present++; }
      });
    });
  });
  if (!total) { add(box, "p", "No registers marked for this term."); return; }
  stats(box, [["Attendance rate", percent(present, total)], ["Registers (class days)", records.length]]);
  sorted(Object.keys(byClass)).forEach(function (n) {
    const c = byClass[n];
    bar(box, n, percent(c.present, c.total), c.present, c.total);
  });
}

function showFees(session, term) {
  const box = $("fees");
  box.innerHTML = "";
  const same = function (x) { return x.session === session && x.term === term; };
  const byClass = {};
  let billed = 0, paid = 0;
  accounts.forEach(function (a) {
    (a.bills || []).filter(same).forEach(function (b) {
      const n = name(b.className);
      byClass[n] = byClass[n] || { billed: 0, paid: 0 };
      byClass[n].billed += b.total; billed += b.total;
    });
    const got = sum((a.payments || []).filter(same), "amount");
    if (!got) return;
    paid += got;
    const n = name(a.className);
    byClass[n] = byClass[n] || { billed: 0, paid: 0 };
    byClass[n].paid += got;
  });
  const owing = accounts.filter(function (a) { return a.owing > 0; });
  stats(box, [["Billed this term", naira(round(billed))], ["Paid for this term", naira(round(paid))],
    ["Collected", percent(paid, billed)], ["Owing now (all terms)", naira(sum(owing, "owing"))],
    ["Students owing", owing.length], ["Blocked", owing.filter(function (a) { return a.blocked; }).length]]);
  sorted(Object.keys(byClass)).forEach(function (n) {
    const c = byClass[n];
    bar(box, n, naira(c.paid) + " of " + naira(c.billed), c.paid, c.billed);
  });
}

function showResults(cards) {
  const box = $("results");
  box.innerHTML = "";
  const byClass = {}, bySubject = {};
  let passed = 0, failed = 0;
  cards.forEach(function (card) {
    const info = card.info || {};
    if (card.decision === "pass") passed++;
    if (card.decision === "fail") failed++;
    const average = parseFloat(info["student-average"]);
    const n = name(info.class);
    if (!isNaN(average)) {
      byClass[n] = byClass[n] || [];
      byClass[n].push({ name: info.name || "", average: average });
    }
    (card.subjects || []).forEach(function (s) {
      const score = parseFloat(s.total);
      if (isNaN(score)) return;
      bySubject[s.name] = bySubject[s.name] || [];
      bySubject[s.name].push(score);
    });
  });
  if (!cards.length) { add(box, "p", "No report cards saved for this term."); return; }
  const mean = function (list) { return Math.round(list.reduce(function (a, b) { return a + b; }, 0) / list.length * 10) / 10; };
  stats(box, [["Report cards saved", cards.length], ["Published", cards.filter(function (c) { return c.published; }).length],
    ["Marked pass", passed], ["Marked fail", failed]]);
  add(box, "h2", "Class averages and top student");
  sorted(Object.keys(byClass)).forEach(function (n) {
    const list = byClass[n].slice().sort(function (a, b) { return b.average - a.average; });
    const value = mean(list.map(function (s) { return s.average; }));
    bar(box, n, value + "%", value, 100);
    add(box, "p", "Top: " + list[0].name + " (" + list[0].average + "%)");
  });
  add(box, "h2", "Subject averages (lowest first)");
  Object.keys(bySubject).map(function (s) { return [s, mean(bySubject[s])]; })
    .sort(function (a, b) { return a[1] - b[1]; })
    .forEach(function (s) { bar(box, s[0], s[1] + "%", s[1], 100); });
}

async function show() {
  const number = ++loadNumber;
  const session = $("session").value, term = $("term").value;
  $("status").textContent = "Loading...";
  $("print").disabled = true;
  const ofTerm = function (name) {
    return read(query(collection(db, name), where("session", "==", session), where("term", "==", term)));
  };
  try {
    const found = await Promise.all([ofTerm("attendance"), ofTerm("reportCards")]);
    if (number !== loadNumber) return;
    showAttendance(found[0]);
    showFees(session, term);
    showResults(found[1]);
    $("status").textContent = "";
    $("print").disabled = false;
  } catch (error) {
    if (number === loadNumber) $("status").textContent = "Could not load. Check your internet.";
  }
}

$("print").addEventListener("click", function () { window.print(); });
$("session").addEventListener("change", show);
$("term").addEventListener("change", show);

requireRole("admin", async function () {
  try {
    (await read(collection(db, "users"))).forEach(function (u) {
      if (u.active === false) return;
      if (u.role === "student") students.push(u);
      if (u.role === "teacher") staff.push(u);
      if (u.role === "parent") parents.push(u);
    });
    (await read(collection(db, "classes"))).forEach(function (c) { classNames[classKey(c.name)] = c.name; });
    accounts = await read(collection(db, "fees"));
    const settings = await getDoc(doc(db, "settings", "academic"));
    const academic = settings.exists() ? settings.data() : {};
    const sessions = (await read(collection(db, "sessions"))).map(function (s) { return s.name; });
    if (academic.currentSession && sessions.indexOf(academic.currentSession) < 0) sessions.push(academic.currentSession);
    sessions.sort().reverse().forEach(function (s) { $("session").add(new Option(s, s)); });
    if (academic.currentSession) $("session").value = academic.currentSession;
    if (academic.currentTerm) $("term").value = academic.currentTerm;
  } catch (error) { $("status").textContent = "Could not load. Check your internet and that the newest rules are published."; return; }
  if (!$("session").value) { $("status").textContent = "Add a session first."; return; }
  $("page").hidden = false;
  showEnrolment();
  show();
});
