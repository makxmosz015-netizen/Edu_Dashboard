// =========================================================
// admin.js - the admin dashboard
// Phase 1: staff, students, classes, subjects, sessions, report card links.
// Everything is saved in THIS school's own Firebase (see firebase-config.js).
// =========================================================
import { requireRole, logout, changePassword, passwordErrorMessage } from "./auth.js";
import { db, STUDENT_EMAIL_DOMAIN } from "./firebase-config.js";
import { initializeApp, getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection, getDocs, getDoc, doc, setDoc, addDoc, updateDoc, deleteDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = function (id) { return document.getElementById(id); };

// ---------- small helpers ----------
// Builds an element. Text is always set as text, never as HTML, so names
// typed by people can never run as code.
function h(tag, props) {
  const node = document.createElement(tag);
  Object.keys(props || {}).forEach(function (key) {
    if (key === "class") node.className = props[key];
    else if (key === "text") node.textContent = props[key];
    else if (key.indexOf("on") === 0) node.addEventListener(key.slice(2), props[key]);
    else node.setAttribute(key, props[key]);
  });
  for (let i = 2; i < arguments.length; i++) {
    const child = arguments[i];
    if (child == null) continue;
    node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
  }
  return node;
}

function say(box, text, ok) {
  box.textContent = text || "";
  box.className = "msg " + (text ? (ok ? "ok" : "err") : "");
}

function friendly(error) {
  const code = error && error.code;
  if (code === "auth/email-already-in-use") return "That email or Student ID is already used. Choose another.";
  if (code === "auth/weak-password") return "Password must be at least 6 characters.";
  if (code === "auth/invalid-email") return "That email address does not look right.";
  if (code === "permission-denied") return "Not allowed. Publish the newest firestore.rules in this school's Firebase, and check this account's role is admin.";
  return "Could not do that. Check your internet and try again.";
}

const LEVELS = [
  ["all", "All levels"], ["nursery", "Nursery"], ["primary", "Primary"],
  ["junior", "Junior secondary"], ["senior", "Senior secondary"]
];
function levelName(value) {
  const found = LEVELS.find(function (item) { return item[0] === value; });
  return found ? found[1] : "All levels";
}
function fillOptions(select, pairs, keep) {
  const old = select.value;
  select.innerHTML = "";
  pairs.forEach(function (pair) { select.appendChild(h("option", { value: pair[0], text: pair[1] })); });
  if (keep && pairs.some(function (pair) { return pair[0] === old; })) select.value = old;
}

function guessSession() {
  const now = new Date();
  const year = now.getFullYear();
  return now.getMonth() >= 8 ? year + "/" + (year + 1) : (year - 1) + "/" + year;
}

function randomPassword() {
  const letters = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map(function (b) { return letters[b % letters.length]; }).join("");
}

// ---------- the data (loaded once, then kept in step with every change) ----------
let me = null;           // { uid, profile }
let staff = [];          // users with role teacher or admin
let students = [];       // users with role student
let classes = [];
let subjects = [];
let sessions = [];
let academic = {};       // settings/academic
let subscription = null; // subscription/current

function byName(a, b) { return (a.data.name || "").localeCompare(b.data.name || ""); }

async function readAll(name) {
  const snap = await getDocs(collection(db, name));
  const rows = [];
  snap.forEach(function (item) { rows.push({ id: item.id, data: item.data() }); });
  return rows;
}

async function loadAll() {
  const users = await readAll("users");
  staff = users.filter(function (u) { return u.data.role === "teacher" || u.data.role === "admin"; }).sort(byName);
  students = users.filter(function (u) { return u.data.role === "student"; }).sort(byName);
  classes = (await readAll("classes")).sort(function (a, b) { return (a.data.name || "").localeCompare(b.data.name || "", undefined, { numeric: true }); });
  subjects = (await readAll("subjects")).sort(byName);
  sessions = (await readAll("sessions")).sort(function (a, b) { return (b.data.name || "").localeCompare(a.data.name || ""); });

  const settings = await getDoc(doc(db, "settings", "academic"));
  academic = settings.exists() ? settings.data() : {};

  try {
    const sub = await getDoc(doc(db, "subscription", "current"));
    subscription = sub.exists() ? sub.data() : null;
  } catch (error) { subscription = null; }
}

// ---------- accounts ----------
// Creating a login normally signs you in as the new person. This second,
// hidden connection creates it WITHOUT logging you (the admin) out.
let helperAuth = null;
function getHelperAuth() {
  if (!helperAuth) helperAuth = getAuth(initializeApp(getApp(window.SCHOOL_CODE).options, "helper"));
  return helperAuth;
}
async function createLogin(email, password) {
  const auth = getHelperAuth();
  try {
    const created = await createUserWithEmailAndPassword(auth, email, password);
    return created.user.uid;
  } finally {
    await signOut(auth).catch(function () {});
  }
}

// ---------- the edit pop-up ----------
const editor = $("editor");
let editorSave = null;
function openEditor(title, fields, onSave) {
  $("editor-title").textContent = title;
  const box = $("editor-fields");
  box.innerHTML = "";
  fields.forEach(function (field, index) {
    const id = "ed-" + index;
    box.appendChild(h("label", { for: id, text: field.label }));
    let input;
    if (field.type === "select") {
      input = h("select", { id: id });
      field.options.forEach(function (pair) { input.appendChild(h("option", { value: pair[0], text: pair[1] })); });
    } else {
      input = h("input", { id: id, type: field.type || "text", autocomplete: "off" });
      if (field.list) input.setAttribute("list", field.list);
    }
    if (field.required) input.required = true;
    input.value = field.value == null ? "" : field.value;
    field.input = input;
    box.appendChild(input);
  });
  say($("editor-msg"), "");
  editorSave = async function () {
    const values = {};
    fields.forEach(function (field) { values[field.key] = field.input.value.trim(); });
    await onSave(values);
  };
  editor.showModal();
}
$("editor-cancel").addEventListener("click", function () { editor.close(); });
$("editor-form").addEventListener("submit", async function (event) {
  event.preventDefault();
  const button = $("editor-save");
  button.disabled = true;
  try {
    await editorSave();
    editor.close();
  } catch (error) {
    say($("editor-msg"), friendly(error), false);
  }
  button.disabled = false;
});

// ---------- views ----------
const VIEWS = ["overview", "staff", "students", "classes", "subjects", "sessions", "results", "account"];
function showView() {
  let name = window.location.hash.replace("#", "");
  if (VIEWS.indexOf(name) < 0) name = "overview";
  VIEWS.forEach(function (view) { $("view-" + view).hidden = view !== name; });
  document.querySelectorAll("#menu a").forEach(function (link) {
    link.classList.toggle("active", link.dataset.view === name);
  });
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", showView);

function classNames() {
  const seen = {};
  const names = [];
  classes.forEach(function (c) { if (c.data.name && !seen[c.data.name.toLowerCase()]) { seen[c.data.name.toLowerCase()] = 1; names.push(c.data.name); } });
  return names;
}
function norm(text) { return (text || "").toLowerCase().replace(/\s+/g, ""); }
function activeStudents() { return students.filter(function (s) { return s.data.active !== false; }); }
function activeTeachers() { return staff.filter(function (s) { return s.data.active !== false && s.data.role === "teacher"; }); }
function currentSession() { return academic.currentSession || guessSession(); }
function currentTerm() { return academic.currentTerm || "First Term"; }

// ---------- OVERVIEW ----------
function renderOverview() {
  const active = activeStudents();
  $("st-students").textContent = active.length;
  $("st-staff").textContent = staff.filter(function (s) { return s.data.active !== false; }).length;
  $("st-classes").textContent = classes.length;
  $("st-subjects").textContent = subjects.length;

  $("ov-academic").textContent = academic.currentSession
    ? academic.currentSession + ", " + currentTerm() + (academic.nextTermBegins ? ". Next term begins " + academic.nextTermBegins + "." : ".")
    : "Not set yet. Add a session and choose the current term.";

  const alertBox = $("sub-alert");
  alertBox.innerHTML = "";
  if (subscription && subscription.validUntil && subscription.validUntil.toDate) {
    const end = subscription.validUntil.toDate();
    const days = Math.ceil((end - new Date()) / 86400000);
    $("ov-sub").textContent = days >= 0
      ? "Active until " + end.toDateString() + " (" + days + " days left)."
      : "Expired on " + end.toDateString() + ".";
    if (days < 0) alertBox.appendChild(h("div", { class: "alert", text: "Your subscription has expired. Contact Eskx Software to renew." }));
    else if (days <= 14) alertBox.appendChild(h("div", { class: "alert", text: "Your subscription ends in " + days + " days. Contact Eskx Software to renew." }));
  } else {
    $("ov-sub").textContent = "Could not read the subscription.";
  }

  // students per class
  const counts = {};
  const labels = {};
  active.forEach(function (s) {
    const key = norm(s.data.class) || "(no class)";
    counts[key] = (counts[key] || 0) + 1;
    labels[key] = labels[key] || (s.data.class || "").trim() || "(no class)";
  });
  const rows = [];
  classNames().forEach(function (name) { rows.push([name, counts[norm(name)] || 0]); delete counts[norm(name)]; });
  Object.keys(counts).forEach(function (key) { rows.push([labels[key], counts[key]]); });
  const max = Math.max.apply(null, [1].concat(rows.map(function (r) { return r[1]; })));
  const bars = $("ov-bars");
  bars.innerHTML = "";
  if (!rows.length) bars.appendChild(h("p", { class: "empty", text: "No students yet." }));
  rows.forEach(function (row) {
    bars.appendChild(h("div", { class: "bar" },
      h("span", { class: "name", text: row[0] }),
      h("span", { class: "track" }, h("span", { class: "fill", style: "display:block;width:" + Math.round(row[1] / max * 100) + "%" })),
      h("span", { class: "n", text: String(row[1]) })));
  });
}

// ---------- STAFF ----------
function renderStaff() {
  $("staff-count").textContent = staff.length;
  const list = $("staff-list");
  list.innerHTML = "";
  if (!staff.length) list.appendChild(h("p", { class: "empty", text: "No staff yet." }));
  staff.forEach(function (person) {
    const isMe = person.id === me.uid;
    const off = person.data.active === false;
    const details = [person.data.email, person.data.phone].filter(Boolean).join(" · ");
    const actions = h("div", { class: "actions" },
      h("button", { class: "btn small ghost", type: "button", text: "Edit", onclick: function () { editStaff(person); } }));
    if (!isMe) {
      actions.appendChild(h("button", {
        class: "btn small " + (off ? "" : "danger"), type: "button", text: off ? "Restore" : "Deactivate",
        onclick: function () { toggleActive(person, renderStaff); }
      }));
    }
    list.appendChild(h("div", { class: "item" },
      h("div", { class: "main" },
        h("strong", { text: (person.data.name || "No name") + (isMe ? " (you)" : "") }),
        h("span", { text: details || "No contact details" })),
      h("span", { class: "pill " + (person.data.role === "admin" ? "" : "grey"), text: person.data.role === "admin" ? "Admin" : "Teacher" }),
      off ? h("span", { class: "pill bad", text: "Deactivated" }) : null,
      actions));
  });
}

async function toggleActive(person, rerender) {
  const next = person.data.active === false;
  try {
    await updateDoc(doc(db, "users", person.id), { active: next });
    person.data.active = next;
  } catch (error) { alert(friendly(error)); }
  rerender();
  renderOverview();
}

function editStaff(person) {
  const isMe = person.id === me.uid;
  const fields = [
    { key: "name", label: "Full name", value: person.data.name, required: true },
    { key: "phone", label: "Phone", type: "tel", value: person.data.phone }
  ];
  if (!isMe) fields.push({ key: "role", label: "Role", type: "select", value: person.data.role, options: [["teacher", "Teacher"], ["admin", "Administrator"]] });
  openEditor("Edit " + (person.data.name || "staff member"), fields, async function (v) {
    const changes = { name: v.name, phone: v.phone };
    if (!isMe && v.role) changes.role = v.role;
    await updateDoc(doc(db, "users", person.id), changes);
    Object.assign(person.data, changes);
    renderStaff();
    renderOverview();
  });
}

$("staff-form").addEventListener("submit", async function (event) {
  event.preventDefault();
  const box = $("sf-msg");
  const button = event.target.querySelector("button");
  const email = $("sf-email").value.trim().toLowerCase();
  button.disabled = true;
  say(box, "Creating account...", true);
  try {
    const uid = await createLogin(email, $("sf-password").value);
    const profile = {
      role: $("sf-role").value,
      name: $("sf-name").value.trim(),
      email: email,
      phone: $("sf-phone").value.trim(),
      studentId: "",
      class: "",
      active: true
    };
    await setDoc(doc(db, "users", uid), profile);
    staff.push({ id: uid, data: profile });
    staff.sort(byName);
    event.target.reset();
    say(box, profile.name + " added. They log in with " + email + ".", true);
    renderStaff();
    fillTeacherSelect();
    renderOverview();
  } catch (error) {
    say(box, friendly(error), false);
  }
  button.disabled = false;
});

// ---------- STUDENTS ----------
function fillClassFilters() {
  const names = classNames();
  students.forEach(function (s) {
    const n = (s.data.class || "").trim();
    if (n && !names.some(function (x) { return norm(x) === norm(n); })) names.push(n);
  });
  names.sort(function (a, b) { return a.localeCompare(b, undefined, { numeric: true }); });
  fillOptions($("sd-filter-class"), [["", "All classes"]].concat(names.map(function (n) { return [norm(n), n]; })), true);
  const list = $("class-options");
  list.innerHTML = "";
  classNames().forEach(function (n) { list.appendChild(h("option", { value: n })); });
}

function renderStudents() {
  const term = norm($("sd-search").value);
  const cls = $("sd-filter-class").value;
  const status = $("sd-filter-status").value;
  const shown = students.filter(function (s) {
    const left = s.data.active === false;
    if (status === "active" && left) return false;
    if (status === "left" && !left) return false;
    if (cls && norm(s.data.class) !== cls) return false;
    if (term && norm(s.data.name).indexOf(term) < 0 && norm(s.data.studentId).indexOf(term) < 0) return false;
    return true;
  });
  $("student-count").textContent = shown.length;
  const list = $("student-list");
  list.innerHTML = "";
  if (!shown.length) list.appendChild(h("p", { class: "empty", text: "No students match." }));
  shown.slice(0, 100).forEach(function (s) {
    const off = s.data.active === false;
    const details = [s.data.studentId, s.data.class, s.data.guardianName ? "Guardian: " + s.data.guardianName : "", s.data.guardianPhone].filter(Boolean).join(" · ");
    list.appendChild(h("div", { class: "item" },
      h("div", { class: "main" }, h("strong", { text: s.data.name || "No name" }), h("span", { text: details })),
      off ? h("span", { class: "pill bad", text: "Left" }) : null,
      h("div", { class: "actions" },
        h("button", { class: "btn small ghost", type: "button", text: "Edit", onclick: function () { editStudent(s); } }),
        h("button", { class: "btn small " + (off ? "" : "danger"), type: "button", text: off ? "Restore" : "Left school", onclick: function () { toggleActive(s, renderStudents); } }),
        h("button", { class: "btn small danger", type: "button", text: "Delete", onclick: function () { deleteStudent(s); } }))));
  });
  if (shown.length > 100) list.appendChild(h("p", { class: "note", text: "Showing the first 100. Use the search box or class filter to find others." }));
}
["input", "change"].forEach(function (type) {
  $("sd-search").addEventListener(type, renderStudents);
  $("sd-filter-class").addEventListener(type, renderStudents);
  $("sd-filter-status").addEventListener(type, renderStudents);
});

function editStudent(s) {
  openEditor("Edit " + (s.data.name || "student"), [
    { key: "name", label: "Full name", value: s.data.name, required: true },
    { key: "class", label: "Class", value: s.data.class, list: "class-options" },
    { key: "gender", label: "Sex", type: "select", value: s.data.gender || "", options: [["", "-"], ["Male", "Male"], ["Female", "Female"]] },
    { key: "guardianName", label: "Parent or guardian", value: s.data.guardianName },
    { key: "guardianPhone", label: "Guardian phone", type: "tel", value: s.data.guardianPhone }
  ], async function (v) {
    await updateDoc(doc(db, "users", s.id), v);
    Object.assign(s.data, v);
    refreshStudentViews();
  });
}

function refreshStudentViews() {
  fillClassFilters();
  renderStudents();
  renderClasses();
  renderOverview();
  fillReportStudents();
}

async function addStudent(name, studentId, className, extra, password) {
  const email = studentId.toLowerCase() + "@" + STUDENT_EMAIL_DOMAIN;
  const uid = await createLogin(email, password);
  const profile = Object.assign({
    role: "student", name: name, studentId: studentId.toLowerCase(), class: className, active: true
  }, extra || {});
  await setDoc(doc(db, "users", uid), profile);
  students.push({ id: uid, data: profile });
  students.sort(byName);
}

// ---------- automatic Student ID and password ----------
// ID = school code + 3 digits (AHS101, AHS102, ...). Password = 6 random digits.
function idPrefix() {
  return String(window.SCHOOL_CODE || "").replace(/[^a-z0-9]/gi, "").toLowerCase();
}
function studentPassword() {
  const n = new Uint32Array(1);
  crypto.getRandomValues(n);
  return String(n[0] % 1000000).padStart(6, "0");
}
// Creates the student with the next free number and gives back the login details
async function addWithAutoId(name, className, extra) {
  const prefix = idPrefix();
  if (!prefix) throw new Error("no school code");
  let number = 100;
  students.forEach(function (s) {
    const id = String(s.data.studentId || "").toLowerCase();
    const rest = id.slice(prefix.length);
    if (id.startsWith(prefix) && /^\d{3,}$/.test(rest)) number = Math.max(number, Number(rest));
  });
  const password = studentPassword();
  for (let tries = 1; tries <= 200; tries++) {
    const id = prefix + (number + tries);
    try {
      await addStudent(name, id, className, extra, password);
      return { id: id.toUpperCase(), password: password };
    } catch (error) {
      // an old login still uses this number: take the next one
      if (error.code !== "auth/email-already-in-use") throw error;
    }
  }
  throw new Error("no free ID");
}

$("student-form").addEventListener("submit", async function (event) {
  event.preventDefault();
  const box = $("sd-msg");
  const button = event.target.querySelector("button");
  button.disabled = true;
  say(box, "Creating account...", true);
  try {
    const name = $("sd-name").value.trim();
    const login = await addWithAutoId(name, $("sd-class").value.trim(), {
      gender: $("sd-gender").value,
      guardianName: $("sd-guardian").value.trim(),
      guardianPhone: $("sd-gphone").value.trim()
    });
    say(box, name + " added. Student ID: " + login.id + " · Password: " + login.password + " (copy it now)", true);
    event.target.reset();
    refreshStudentViews();
  } catch (error) {
    say(box, friendly(error), false);
  }
  button.disabled = false;
});

$("bulk-form").addEventListener("submit", async function (event) {
  event.preventDefault();
  const box = $("bk-msg");
  const button = event.target.querySelector("button");
  const out = $("bk-result");
  const lines = $("bk-text").value.split("\n").map(function (l) { return l.trim(); }).filter(Boolean);
  if (!lines.length) return;
  button.disabled = true;
  out.innerHTML = "";
  const table = h("table", { class: "codes" }, h("tr", {}, h("th", { text: "Name" }), h("th", { text: "Student ID" }), h("th", { text: "Password" })));
  const copyLines = [];
  let done = 0, failed = 0;
  const sex = function (t) {
    t = String(t || "").toLowerCase();
    return t === "m" || t === "male" ? "Male" : t === "f" || t === "female" ? "Female" : "";
  };
  const phone = function (t) {
    t = String(t || "");
    return /^[789]\d{9}$/.test(t) ? "0" + t : t; // spreadsheets drop the first 0
  };
  const ownId = new RegExp("^" + idPrefix() + "\\d{3,}$", "i");

  for (let i = 0; i < lines.length; i++) {
    const parts = lines[i].split(/[,\t]/).map(function (p) { return p.trim(); });
    const name = parts.shift();
    if (name.toLowerCase() === "full name") continue; // heading line
    const givenId = idPrefix() && ownId.test(parts[0] || "") ? parts.shift() : "";
    const cls = parts[0] || "";
    const extra = { gender: sex(parts[1]), guardianName: parts[2] || "", guardianPhone: phone(parts[3]) };
    say(box, "Adding " + (i + 1) + " of " + lines.length + "...", true);
    if (!name) {
      failed++;
      table.appendChild(h("tr", {}, h("td", { text: lines[i] }), h("td", { text: "-" }), h("td", { text: "Skipped: needs a name" })));
      continue;
    }
    try {
      let login;
      if (givenId) {
        login = { id: givenId.toUpperCase(), password: studentPassword() };
        await addStudent(name, givenId, cls, extra, login.password);
      } else {
        login = await addWithAutoId(name, cls, extra);
      }
      done++;
      table.appendChild(h("tr", {}, h("td", { text: name }), h("td", { text: login.id }), h("td", { text: login.password })));
      copyLines.push(name + ", " + login.id + ", " + login.password);
    } catch (error) {
      failed++;
      table.appendChild(h("tr", {}, h("td", { text: name }), h("td", { text: givenId || "-" }), h("td", { text: "Failed: " + friendly(error) })));
    }
  }
  say(box, done + " added" + (failed ? ", " + failed + " not added." : "."), failed === 0);
  out.appendChild(table);
  if (copyLines.length) {
    out.appendChild(h("button", {
      class: "btn small alt", type: "button", text: "Copy the passwords",
      onclick: function () { navigator.clipboard && navigator.clipboard.writeText(copyLines.join("\n")); this.textContent = "Copied"; }
    }));
    out.appendChild(h("p", { class: "note", text: "Copy these now. They are not shown again." }));
  }
  $("bk-text").value = "";
  refreshStudentViews();
  button.disabled = false;
});

// ---------- CLASSES ----------
function fillTeacherSelect() {
  fillOptions($("cl-teacher"), [["", "None yet"]].concat(activeTeachers().map(function (t) { return [t.id, t.data.name || t.data.email || "Teacher"]; })), true);
}

function renderClasses() {
  $("class-count").textContent = classes.length;
  const list = $("class-list");
  list.innerHTML = "";
  if (!classes.length) list.appendChild(h("p", { class: "empty", text: "No classes yet. Add your first class above." }));
  classes.forEach(function (c) {
    const count = activeStudents().filter(function (s) { return norm(s.data.class) === norm(c.data.name); }).length;
    list.appendChild(h("div", { class: "item" },
      h("div", { class: "main" },
        h("strong", { text: c.data.name }),
        h("span", { text: levelName(c.data.level) + " · " + count + " student" + (count === 1 ? "" : "s") + (c.data.formTeacherName ? " · Form teacher: " + c.data.formTeacherName : "") })),
      h("div", { class: "actions" },
        h("button", { class: "btn small ghost", type: "button", text: "Edit", onclick: function () { editClass(c); } }),
        h("button", { class: "btn small danger", type: "button", text: "Delete", onclick: function () { removeDoc("classes", c, classes, "Delete the class " + c.data.name + "? Students keep their class name.", function () { renderClasses(); fillClassFilters(); renderOverview(); }); } }))));
  });
}

function teacherName(uid) {
  const found = staff.find(function (s) { return s.id === uid; });
  return found ? (found.data.name || found.data.email || "") : "";
}

function editClass(c) {
  openEditor("Edit class", [
    { key: "name", label: "Class name", value: c.data.name, required: true },
    { key: "level", label: "Level", type: "select", value: c.data.level, options: LEVELS.slice(1) },
    { key: "formTeacherUid", label: "Form teacher", type: "select", value: c.data.formTeacherUid || "", options: [["", "None yet"]].concat(activeTeachers().map(function (t) { return [t.id, t.data.name || t.data.email || "Teacher"]; })) }
  ], async function (v) {
    v.formTeacherName = teacherName(v.formTeacherUid);
    await updateDoc(doc(db, "classes", c.id), v);
    Object.assign(c.data, v);
    renderClasses(); fillClassFilters(); renderOverview();
  });
}

async function removeDoc(collectionName, row, array, question, after) {
  if (!confirm(question)) return;
  try {
    await deleteDoc(doc(db, collectionName, row.id));
    array.splice(array.indexOf(row), 1);
  } catch (error) { alert(friendly(error)); }
  after();
}

$("class-form").addEventListener("submit", async function (event) {
  event.preventDefault();
  const box = $("cl-msg");
  const name = $("cl-name").value.trim();
  if (classes.some(function (c) { return norm(c.data.name) === norm(name); })) { say(box, "That class already exists.", false); return; }
  const uid = $("cl-teacher").value;
  const data = { name: name, level: $("cl-level").value, formTeacherUid: uid, formTeacherName: teacherName(uid), createdAt: serverTimestamp() };
  try {
    const ref = await addDoc(collection(db, "classes"), data);
    classes.push({ id: ref.id, data: data });
    classes.sort(function (a, b) { return a.data.name.localeCompare(b.data.name, undefined, { numeric: true }); });
    event.target.reset();
    say(box, name + " added.", true);
    renderClasses(); fillClassFilters(); renderOverview();
  } catch (error) { say(box, friendly(error), false); }
});

// ---------- SUBJECTS ----------
function renderSubjects() {
  $("subject-count").textContent = subjects.length;
  const list = $("subject-list");
  list.innerHTML = "";
  if (!subjects.length) list.appendChild(h("p", { class: "empty", text: "No subjects yet." }));
  LEVELS.forEach(function (level) {
    const group = subjects.filter(function (s) { return (s.data.level || "all") === level[0]; });
    if (!group.length) return;
    list.appendChild(h("div", { class: "groupname", text: level[1] + " (" + group.length + ")" }));
    group.forEach(function (s) {
      list.appendChild(h("div", { class: "item" },
        h("div", { class: "main" }, h("strong", { text: s.data.name })),
        h("div", { class: "actions" },
          h("button", { class: "btn small ghost", type: "button", text: "Edit", onclick: function () { editSubject(s); } }),
          h("button", { class: "btn small danger", type: "button", text: "Delete", onclick: function () { removeDoc("subjects", s, subjects, "Delete " + s.data.name + "?", function () { renderSubjects(); renderOverview(); }); } }))));
    });
  });
}

function editSubject(s) {
  openEditor("Edit subject", [
    { key: "name", label: "Subject name", value: s.data.name, required: true },
    { key: "level", label: "Level", type: "select", value: s.data.level || "all", options: LEVELS }
  ], async function (v) {
    await updateDoc(doc(db, "subjects", s.id), v);
    Object.assign(s.data, v);
    renderSubjects();
  });
}

function hasSubject(name, level) {
  return subjects.some(function (s) { return norm(s.data.name) === norm(name) && (s.data.level || "all") === level; });
}

async function createSubject(name, level) {
  const data = { name: name, level: level, createdAt: serverTimestamp() };
  const ref = await addDoc(collection(db, "subjects"), data);
  subjects.push({ id: ref.id, data: data });
}

$("subject-form").addEventListener("submit", async function (event) {
  event.preventDefault();
  const box = $("sb-msg");
  const name = $("sb-name").value.trim();
  const level = $("sb-level").value;
  if (hasSubject(name, level)) { say(box, "That subject is already in this level.", false); return; }
  try {
    await createSubject(name, level);
    subjects.sort(byName);
    event.target.reset();
    say(box, name + " added.", true);
    renderSubjects(); renderOverview();
  } catch (error) { say(box, friendly(error), false); }
});

$("seed-btn").addEventListener("click", async function () {
  const box = $("seed-msg");
  const level = $("seed-level").value;
  const lists = window.SUBJECT_LISTS || {};
  const source = { nursery: lists.nursery, primary: (lists.primaryLower || []).concat(lists.primaryUpper || []), junior: lists.junior, senior: lists.senior }[level] || [];
  const button = this;
  button.disabled = true;
  let added = 0;
  try {
    for (let i = 0; i < source.length; i++) {
      if (hasSubject(source[i], level)) continue;
      await createSubject(source[i], level);
      added++;
    }
    subjects.sort(byName);
    say(box, added + " subject" + (added === 1 ? "" : "s") + " added to " + levelName(level) + ".", true);
    renderSubjects(); renderOverview();
  } catch (error) { say(box, friendly(error), false); }
  button.disabled = false;
});

// ---------- SESSIONS ----------
function renderSessions() {
  const list = $("session-list");
  list.innerHTML = "";
  if (!sessions.length) list.appendChild(h("p", { class: "empty", text: "No sessions yet. Add the current one above." }));
  sessions.forEach(function (s) {
    const isCurrent = s.data.name === academic.currentSession;
    list.appendChild(h("div", { class: "item" },
      h("div", { class: "main" }, h("strong", { text: s.data.name })),
      isCurrent ? h("span", { class: "pill", text: "Current: " + currentTerm() }) : null,
      isCurrent ? null : h("div", { class: "actions" },
        h("button", { class: "btn small danger", type: "button", text: "Delete", onclick: function () { removeDoc("sessions", s, sessions, "Delete the session " + s.data.name + "?", function () { renderSessions(); fillAcademic(); }); } }))));
  });
}

function fillAcademic() {
  fillOptions($("ac-session"), sessions.length ? sessions.map(function (s) { return [s.data.name, s.data.name]; }) : [["", "Add a session first"]], true);
  if (academic.currentSession) $("ac-session").value = academic.currentSession;
  if (academic.currentTerm) $("ac-term").value = academic.currentTerm;
  $("ac-next").value = academic.nextTermBegins || "";
}

$("session-form").addEventListener("submit", async function (event) {
  event.preventDefault();
  const box = $("ss-msg");
  const name = $("ss-name").value.trim();
  const years = name.split("/").map(Number);
  if (years[1] !== years[0] + 1) { say(box, "The second year must be one more than the first, like 2026/2027.", false); return; }
  if (sessions.some(function (s) { return s.data.name === name; })) { say(box, "That session already exists.", false); return; }
  try {
    const data = { name: name, createdAt: serverTimestamp() };
    const ref = await addDoc(collection(db, "sessions"), data);
    sessions.push({ id: ref.id, data: data });
    sessions.sort(function (a, b) { return b.data.name.localeCompare(a.data.name); });
    event.target.reset();
    say(box, name + " added.", true);
    renderSessions(); fillAcademic();
  } catch (error) { say(box, friendly(error), false); }
});

$("academic-form").addEventListener("submit", async function (event) {
  event.preventDefault();
  const box = $("ac-msg");
  if (!$("ac-session").value) { say(box, "Add a session first.", false); return; }
  const data = { currentSession: $("ac-session").value, currentTerm: $("ac-term").value, nextTermBegins: $("ac-next").value, updatedAt: serverTimestamp() };
  try {
    await setDoc(doc(db, "settings", "academic"), data, { merge: true });
    Object.assign(academic, data);
    say(box, "Saved. " + data.currentSession + ", " + data.currentTerm + ".", true);
    renderSessions(); renderOverview(); fillReportDefaults();
  } catch (error) { say(box, friendly(error), false); }
});

// ---------- REPORT CARDS ----------
function fillReportStudents() {
  const old = $("rc-student").value;
  fillOptions($("rc-student"), [["", "Choose a student"]].concat(activeStudents().map(function (s) {
    return [s.id, (s.data.name || "No name") + (s.data.class ? " (" + s.data.class + ")" : "")];
  })), false);
  $("rc-student").value = old;
}
function fillReportDefaults() {
  $("rc-session").value = currentSession();
  $("rc-term").value = currentTerm();
}
$("rc-form").addEventListener("submit", function (event) {
  event.preventDefault();
  window.location.href = "report-card.html?student=" + encodeURIComponent($("rc-student").value) +
    "&term=" + encodeURIComponent($("rc-term").value) +
    "&session=" + encodeURIComponent($("rc-session").value.trim());
});

// ---------- MY ACCOUNT ----------
$("pw-form").addEventListener("submit", async function (event) {
  event.preventDefault();
  const box = $("pw-msg");
  if ($("pw-new").value !== $("pw-confirm").value) { say(box, "The two new passwords do not match.", false); return; }
  try {
    await changePassword($("pw-current").value, $("pw-new").value);
    event.target.reset();
    say(box, "Password changed.", true);
  } catch (error) { say(box, passwordErrorMessage(error), false); }
});

// ---------- START ----------
$("logout").addEventListener("click", logout);

requireRole("admin", async function (user, profile) {
  me = { uid: user.uid, profile: profile };
  $("welcome").textContent = "Admin: " + (profile.name || "");
  try {
    await loadAll();
  } catch (error) {
    $("loading").textContent = friendly(error);
    return;
  }
  fillOptions($("cl-level"), LEVELS.slice(1));
  fillOptions($("sb-level"), LEVELS);
  fillOptions($("seed-level"), LEVELS.slice(1));
  fillTeacherSelect();
  fillClassFilters();
  fillAcademic();
  fillReportStudents();
  fillReportDefaults();
  $("ss-name").value = academic.currentSession ? "" : guessSession();
  renderOverview(); renderStaff(); renderStudents(); renderClasses(); renderSubjects(); renderSessions();
  $("loading").hidden = true;
  showView();
});
// ---------- many students: sex and phone ----------
function cleanSex(text) {
  const t = String(text || "").trim().toLowerCase();
  if (t === "m" || t === "male") return "Male";
  if (t === "f" || t === "female") return "Female";
  return "";
}
function cleanPhone(text) {
  const t = String(text || "").trim();
  return /^[789]\d{9}$/.test(t) ? "0" + t : t; // spreadsheets drop the first 0
}

// ---------- delete a student for good ----------
import { query, where } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { logActivity } from "./activity.js";

async function deleteStudent(s) {
  const name = s.data.name || "this student";
  const typed = prompt("This permanently deletes " + name + " with ALL report cards, fee and payment records.\n" +
    "It cannot be undone. (If money was paid, \"Left school\" is safer.)\n\nType DELETE to confirm:");
  if (typed === null || typed.trim() !== "DELETE") return;

  // same key that fees and photos are saved under
  const key = String(s.data.studentId || "").trim().toLowerCase().replace(/\//g, "-") || s.id;
  try {
    const cards = await getDocs(query(collection(db, "reportCards"), where("studentUid", "==", s.id)));
    for (const card of cards.docs) await deleteDoc(card.ref);
    await deleteDoc(doc(db, "fees", key));
    await deleteDoc(doc(db, "photos", key));

    // take the child off any parent's account
    const parents = await getDocs(query(collection(db, "users"), where("role", "==", "parent")));
    for (const item of parents.docs) {
      const children = item.data().children || [];
      const kept = children.filter(function (c) { return c.key !== key; });
      if (kept.length === children.length) continue;
      await updateDoc(doc(db, "users", item.id), {
        children: kept,
        childUids: kept.map(function (c) { return c.uid; }),
        childKeys: kept.map(function (c) { return c.key; })
      });
    }

    await deleteDoc(doc(db, "users", s.id)); // last, so a failed delete can be tried again
    students.splice(students.indexOf(s), 1);
    logActivity("Student DELETED: " + name, (s.data.studentId || "") + " · " + (s.data.class || ""));
    refreshStudentViews();
    alert(name + " was deleted. To use this Student ID again, also delete the login in Firebase > Authentication > Users.");
  } catch (error) {
    alert("Could not delete everything. Check your internet and try again.");
  }
}
