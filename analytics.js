// =========================================================
// analytics.js - admin only, read only
// =========================================================
import { requireRole } from "./auth.js";
import { db } from "./firebase-config.js";
import { naira, sum, round } from "./fee-tools.js";
import { classKey } from "./attendance-tools.js";
import { add, stats, donut, bars, columns, line, table, animate, GREEN, ORANGE, GREY } from "./charts.js";
import { collection, getDocs, getDoc, doc, query, where } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = function (id) { return document.getElementById(id); };
let students = [], staff = [], parents = [], classNames = {}, accounts = [];
let loadNumber = 0;

function percent(part, whole) { return whole > 0 ? Math.round(part / whole * 100) + "%" : "-"; }
function name(value) { return classNames[classKey(value)] || value || "No class"; }
function sorted(keys) { return keys.sort(function (a, b) { return a.localeCompare(b, undefined, { numeric: true }); }); }
async function read(q) {
  const rows = [];
  (await getDocs(q)).forEach(function (item) { rows.push(item.data()); });
  return rows;
}

const money = function (v) { return naira(Math.round(v)); };
const asPercent = function (v) { return Math.round(v) + "%"; };
const shortDay = function (d) { return new Date(d + "T12:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" }); };
const mean = function (list) { return Math.round(list.reduce(function (a, b) { return a + b; }, 0) / list.length * 10) / 10; };

function showEnrolment() {
  const box = $("enrolment");
  box.textContent = "";
  stats(box, [["Students", students.length], ["Teachers", staff.length], ["Parents", parents.length],
    ["Classes", Object.keys(classNames).length]]);
  if (students.length) {
    const sex = function (letter) { return students.filter(function (s) { return String(s.gender || "").trim().toLowerCase().charAt(0) === letter; }).length; };
    const girls = sex("f"), boys = sex("m");
    const parts = [["Girls", girls, ORANGE], ["Boys", boys, GREEN]];
    if (students.length > girls + boys) parts.push(["Not set", students.length - girls - boys, GREY]);
    donut(box, parts, String(students.length), "students");
  }
  const count = {};
  Object.values(classNames).forEach(function (n) { count[n] = 0; });
  students.forEach(function (s) { const n = name(s.class); count[n] = (count[n] || 0) + 1; });
  const rows = sorted(Object.keys(count)).map(function (n) { return [n, count[n]]; });
  if (rows.length) {
    add(box, "h3", "Students in each class");
    columns(box, rows, "students");
    table(box, rows);
  }
  animate(box);
}

function showAttendance(records) {
  const box = $("attendance");
  box.textContent = "";
  const byClass = {}, byDay = {};
  let present = 0, total = 0;
  records.forEach(function (r) {
    const n = name(r.classKey);
    ["am", "pm"].forEach(function (half) {
      Object.values(r[half] || {}).forEach(function (here) {
        [byClass[n] || (byClass[n] = { present: 0, total: 0 }), byDay[r.date] || (byDay[r.date] = { present: 0, total: 0 })]
          .forEach(function (c) { c.total++; if (here) c.present++; });
        total++; if (here) present++;
      });
    });
  });
  if (!total) { add(box, "p", "No registers marked for this term."); return; }
  donut(box, [["Present", present, GREEN], ["Absent", total - present, ORANGE]], percent(present, total), "attendance");
  const days = Object.keys(byDay).sort().map(function (d) {
    return [shortDay(d), Math.round(byDay[d].present / byDay[d].total * 100)];
  });
  add(box, "h3", "Attendance day by day");
  line(box, days, 100, asPercent);
  table(box, days.map(function (d) { return [d[0], d[1] + "%"]; }));
  add(box, "h3", "By class");
  bars(box, sorted(Object.keys(byClass)).map(function (n) {
    const c = byClass[n];
    return { label: n, value: c.present / c.total, text: percent(c.present, c.total) };
  }), 1);
  animate(box);
}

function showFees(session, term) {
  const box = $("fees");
  box.textContent = "";
  const same = function (x) { return x.session === session && x.term === term; };
  const byClass = {}, byDay = {};
  const group = function (n) { return byClass[n] || (byClass[n] = { billed: 0, paid: 0 }); };
  let billed = 0, paid = 0;
  accounts.forEach(function (a) {
    (a.bills || []).filter(same).forEach(function (b) { group(name(b.className)).billed += b.total; billed += b.total; });
    (a.payments || []).filter(same).forEach(function (p) {
      group(name(a.className)).paid += p.amount;
      byDay[p.date] = (byDay[p.date] || 0) + p.amount;
      paid += p.amount;
    });
  });
  const owing = accounts.filter(function (a) { return a.owing > 0; });
  stats(box, [["Billed this term", round(billed), money], ["Paid for this term", round(paid), money],
    ["Owing now (all terms)", sum(owing, "owing"), money], ["Students owing", owing.length],
    ["Blocked", owing.filter(function (a) { return a.blocked; }).length]]);
  if (billed > 0) {
    donut(box, [["Paid", round(paid), GREEN], ["Not yet paid", Math.max(0, round(billed - paid)), ORANGE]],
      percent(paid, billed), "collected", money);
  }
  let running = 0;
  const days = Object.keys(byDay).sort().map(function (d) { running = round(running + byDay[d]); return [shortDay(d), running]; });
  if (days.length) {
    add(box, "h3", "Money received (running total)");
    line(box, days, running, function (v, axis) {
      return axis ? "\u20a6" + new Intl.NumberFormat("en", { notation: "compact" }).format(v) : money(v);
    });
    table(box, days.map(function (d) { return [d[0], money(d[1])]; }));
  }
  const names = sorted(Object.keys(byClass));
  if (names.length) {
    add(box, "h3", "Collected by class");
    bars(box, names.map(function (n) {
      const c = byClass[n];
      return { label: n, value: c.billed ? c.paid / c.billed : 0, text: percent(c.paid, c.billed), note: money(c.paid) + " of " + money(c.billed) };
    }), 1);
  }
  animate(box);
}

function showResults(cards) {
  const box = $("results");
  box.textContent = "";
  if (!cards.length) { add(box, "p", "No report cards saved for this term."); return; }
  const byClass = {}, bySubject = {}, averages = [];
  let passed = 0, failed = 0;
  cards.forEach(function (card) {
    const info = card.info || {};
    if (card.decision === "pass") passed++;
    if (card.decision === "fail") failed++;
    const average = parseFloat(info["student-average"]);
    const n = name(info.class);
    if (!isNaN(average)) {
      averages.push(average);
      (byClass[n] || (byClass[n] = [])).push({ name: info.name || "", average: average });
    }
    (card.subjects || []).forEach(function (s) {
      const score = parseFloat(s.total);
      if (!isNaN(score)) (bySubject[s.name] || (bySubject[s.name] = [])).push(score);
    });
  });
  stats(box, [["Report cards saved", cards.length], ["Published", cards.filter(function (c) { return c.published; }).length]]);
  if (passed + failed) {
    donut(box, [["Pass", passed, GREEN], ["Fail", failed, ORANGE]], percent(passed, passed + failed), "pass rate");
  }
  if (averages.length) {
    const bands = [["0-39", 0], ["40-49", 40], ["50-59", 50], ["60-69", 60], ["70-79", 70], ["80-100", 80]];
    const rows = bands.map(function (b, i) {
      const top = i + 1 < bands.length ? bands[i + 1][1] : Infinity;
      return [b[0], averages.filter(function (a) { return a >= b[1] && a < top; }).length];
    });
    add(box, "h3", "Students by average score");
    columns(box, rows, "students");
    table(box, rows);
  }
  const classesShown = sorted(Object.keys(byClass));
  if (classesShown.length) {
    add(box, "h3", "Class averages");
    bars(box, classesShown.map(function (n) {
      const list = byClass[n].slice().sort(function (a, b) { return b.average - a.average; });
      const value = mean(list.map(function (s) { return s.average; }));
      return { label: n, value: value, text: value + "%", note: "Top: " + list[0].name + " (" + list[0].average + "%)" };
    }), 100);
  }
  const subjects = Object.keys(bySubject).map(function (s) { return [s, mean(bySubject[s])]; })
    .sort(function (a, b) { return a[1] - b[1]; });
  if (subjects.length) {
    add(box, "h3", "Subject averages (lowest first)");
    bars(box, subjects.map(function (s) { return { label: s[0], value: s[1], text: s[1] + "%" }; }), 100);
  }
  animate(box);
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
