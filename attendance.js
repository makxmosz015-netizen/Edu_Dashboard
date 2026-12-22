// =========================================================
// attendance.js - morning and afternoon register
// Only the class's FORM TEACHER can save. Admins can look.
// One record per class per day:  attendance / classId_YYYY-MM-DD
// =========================================================
import { requireLogin } from "./auth.js";
import { db } from "./firebase-config.js";
import { classKey, studentKey } from "./attendance-tools.js";
import { copyMarks } from "./parent-tools.js";
import {
  collection, getDocs, getDoc, doc, setDoc, query, where, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = function (id) { return document.getElementById(id); };
const classSelect = $("class"), dateBox = $("date"), halfSelect = $("half");
const list = $("list"), saveButton = $("save"), status = $("status");

let user = null, isAdmin = false, classes = [], students = [], academic = {};
let record = null; // what is already saved for this class and day
let loadNumber = 0; // ignores a slow answer for a class or date no longer chosen

function today() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function updateCount() {
  const boxes = list.querySelectorAll("input");
  const present = list.querySelectorAll("input:checked").length;
  $("count").textContent = boxes.length ? present + " present, " + (boxes.length - present) + " absent" : "";
}

function chosenClass() {
  return classes.find(function (c) { return c.id === classSelect.value; });
}

async function show() {
  const number = ++loadNumber;
  list.innerHTML = "";
  updateCount();
  saveButton.hidden = true;
  record = null;
  const chosen = chosenClass();
  const date = dateBox.value;
  if (!chosen || !date) return;
  if (date > today()) { status.textContent = "You cannot mark a future date."; return; }

  status.textContent = "Loading...";
  try {
    const snapshot = await getDoc(doc(db, "attendance", chosen.id + "_" + date));
    if (number !== loadNumber) return;
    record = snapshot.exists() ? snapshot.data() : null;
  } catch (error) {
    if (number === loadNumber) status.textContent = "Could not load the register. Check your internet.";
    return;
  }

  const session = (record && record.session) || academic.currentSession;
  const term = (record && record.term) || academic.currentTerm;
  $("term").textContent = "Counts for: " + session + ", " + term;

  const marks = record && record[halfSelect.value];
  const inClass = students.filter(function (s) { return classKey(s.data.class) === classKey(chosen.data.name); });
  inClass.forEach(function (s) {
    const key = studentKey(s.id, s.data);
    const box = document.createElement("input");
    box.type = "checkbox";
    box.value = key;
    // new register: everyone starts as present, so only untick the absent ones
    box.checked = marks ? marks[key] === true : !isAdmin;
    box.disabled = isAdmin;
    box.addEventListener("change", updateCount);
    const name = document.createElement("span");
    name.textContent = s.data.name || key;
    const label = document.createElement("label");
    label.append(name, box);
    const item = document.createElement("li");
    item.append(label);
    list.append(item);
  });

  if (!inClass.length) { status.textContent = "No students in this class yet."; return; }
  status.textContent = marks ? "Saved register" : (isAdmin ? "Not marked yet" : "Not saved yet. Ticked = present.");
  if (isAdmin && !marks) list.innerHTML = "";
  updateCount();
  saveButton.hidden = isAdmin;
}

saveButton.addEventListener("click", async function () {
  const chosen = chosenClass();
  const date = dateBox.value;
  const half = halfSelect.value;
  const marks = {};
  list.querySelectorAll("input").forEach(function (box) { marks[box.value] = box.checked; });

  const data = {
    classId: chosen.id,
    classKey: classKey(chosen.data.name),
    date: date,
    session: (record && record.session) || academic.currentSession,
    term: (record && record.term) || academic.currentTerm,
    updatedBy: user.uid,
    updatedAt: serverTimestamp()
  };
  data[half] = marks;

  saveButton.disabled = classSelect.disabled = dateBox.disabled = halfSelect.disabled = true;
  status.textContent = "Saving...";
  try {
    // merge: saving the afternoon keeps the morning
    await setDoc(doc(db, "attendance", chosen.id + "_" + date), data, { merge: true });
    record = Object.assign({}, record, data);
    status.textContent = "Saved at " + new Date().toLocaleTimeString();
    // a copy of each student's own marks, for the parent portal
    const entries = students.filter(function (s) { return marks[studentKey(s.id, s.data)] !== undefined; })
      .map(function (s) {
        const day = { session: data.session, term: data.term };
        day[half] = marks[studentKey(s.id, s.data)];
        const entry = { uid: s.id, data: s.data, marks: {} };
        entry.marks[date] = day;
        return entry;
      });
    copyMarks(chosen.id, chosen.data.name, entries).catch(function () {
      status.textContent = "Register saved, but parents' copy failed. Tap save again.";
    });
  } catch (error) {
    status.textContent = "Could not save. Check your internet and that you are this class's form teacher.";
  }
  saveButton.disabled = classSelect.disabled = dateBox.disabled = halfSelect.disabled = false;
});

requireLogin(async function (signedIn, profile) {
  user = signedIn;
  isAdmin = profile.role === "admin";
  if (!isAdmin && profile.role !== "teacher") { window.location.href = "student.html"; return; }
  if (isAdmin) $("back").href = "admin.html";

  try {
    (await getDocs(collection(db, "classes"))).forEach(function (item) {
      const data = item.data();
      if (isAdmin || data.formTeacherUid === user.uid) classes.push({ id: item.id, data: data });
    });
    (await getDocs(query(collection(db, "users"), where("role", "==", "student")))).forEach(function (item) {
      if (item.data().active !== false) students.push({ id: item.id, data: item.data() });
    });
    const settings = await getDoc(doc(db, "settings", "academic"));
    academic = settings.exists() ? settings.data() : {};
  } catch (error) {
    status.textContent = "Could not load. Check your internet.";
    return;
  }

  if (!academic.currentSession || !academic.currentTerm) {
    status.textContent = "The admin must set the current session and term first.";
    return;
  }
  if (!classes.length) {
    status.textContent = isAdmin ? "No classes yet." : "You are not a form teacher yet. Ask the admin to set you under Classes.";
    return;
  }

  classes.sort(function (a, b) { return a.data.name.localeCompare(b.data.name, undefined, { numeric: true }); });
  students.sort(function (a, b) { return (a.data.name || "").localeCompare(b.data.name || ""); });
  classes.forEach(function (c) { classSelect.add(new Option(c.data.name, c.id)); });
  dateBox.value = dateBox.max = today();
  halfSelect.value = new Date().getHours() >= 12 ? "pm" : "am";
  [classSelect, dateBox, halfSelect].forEach(function (control) { control.addEventListener("change", show); });
  show();
});
