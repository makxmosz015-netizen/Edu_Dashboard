// =========================================================
// card.js - loads, saves and shows ONE report card
//
// Teacher opens:  report-card.html?student=UID&term=First Term&session=2026/2027
// Student opens:  report-card.html?card=CARD_ID   (view only)
// =========================================================
import { requireLogin } from "./auth.js";
import { logActivity } from "./activity.js";
import { db } from "./firebase-config.js";
import { classKey, studentKey, countAttendance } from "./attendance-tools.js";
import {
  doc,
  getDoc,
  getDocs,
  collection,
  query,
  where,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const params = new URLSearchParams(window.location.search);

const status = document.getElementById("status");
const saveButton = document.getElementById("save-btn");
const publishLabel = document.getElementById("publish-label");
const publishedBox = document.getElementById("published");
const backLink = document.getElementById("back-link");

// Helpers shared by script.js
const tools = window.reportCard;

// Position, No. in Class and Class Average are worked out for the whole class
// (teacher page > Class results), so nobody types them by hand.
["position", "no-in-class", "class-average"].forEach(function (id) {
  document.getElementById(id).readOnly = true;
});

// The ids of the boxes in the student information area
const infoIds = [
  "name", "class", "no-in-class", "sex", "position",
  "term", "next-term", "student-average", "date", "class-average",
  "times-opened", "times-present"
];

// The 9 cells in every subject row, in order
const cellKeys = [
  "classWork", "exam", "total", "classAverage", "tScore",
  "grade", "position", "remarks", "signature"
];

// ---------- READ everything on the card into one object ----------
function collectCard() {
  const info = {};
  infoIds.forEach(function (id) {
    info[id] = document.getElementById(id).value;
  });

  const subjects = [];
  tools.subjectList.querySelectorAll("tr").forEach(function (row) {
    const subject = { name: row.querySelector("th").textContent };
    const inputs = row.querySelectorAll("input");
    cellKeys.forEach(function (key, index) {
      subject[key] = inputs[index].value;
    });
    subjects.push(subject);
  });

  // Behaviour + activity ratings: { "Honesty": "A", "Games": "B", ... }
  const ratings = {};
  document
    .querySelectorAll('aside input[type="radio"]:checked')
    .forEach(function (radio) {
      ratings[radio.name] = radio.value;
    });

  const decisionBox = document.querySelector('input[name="decision"]:checked');

  return {
    // the school name and address as shown on this card (teachers can edit them)
    header: {
      name: document.getElementById("school-name").textContent.trim(),
      line1: document.getElementById("school-line1").textContent.trim(),
      line2: document.getElementById("school-line2").textContent.trim()
    },
    info: info,
    subjects: subjects,
    ratings: ratings,
    decision: decisionBox ? decisionBox.value : "",
    teacherRemarks: document.getElementById("teacher-remarks").value,
    principalComments: document.getElementById("principal-comments").value
  };
}

// ---------- PUT a saved object back onto the card ----------
function fillCard(data) {
  // 0. School name and address saved on this card (older cards have none,
  //    so they keep the settings from school-config.js)
  if (data.header) {
    if (data.header.name) document.getElementById("school-name").textContent = data.header.name;
    if (data.header.line1 !== undefined) document.getElementById("school-line1").textContent = data.header.line1;
    if (data.header.line2 !== undefined) document.getElementById("school-line2").textContent = data.header.line2;
  }

  // 1. Student information
  const info = data.info || {};
  infoIds.forEach(function (id) {
    if (info[id] !== undefined) {
      document.getElementById(id).value = info[id];
    }
  });

  // 2. Subjects: remove ones that were deleted, add new ones, fill scores
  const savedSubjects = data.subjects || [];
  const savedNames = savedSubjects.map(function (subject) {
    return subject.name;
  });

  const rowsByName = {};
  tools.subjectList.querySelectorAll("tr").forEach(function (row) {
    rowsByName[row.querySelector("th").textContent] = row;
  });

  Object.keys(rowsByName).forEach(function (name) {
    if (!savedNames.includes(name)) rowsByName[name].remove();
  });

  savedSubjects.forEach(function (subject) {
    let row = rowsByName[subject.name];
    if (!row) {
      tools.addSubject(subject.name);
      row = tools.subjectList.lastElementChild;
    }
    const inputs = row.querySelectorAll("input");
    cellKeys.forEach(function (key, index) {
      inputs[index].value = subject[key] !== undefined ? subject[key] : "";
    });
  });

  // 3. Ratings
  const ratings = data.ratings || {};
  document
    .querySelectorAll('aside input[type="radio"]')
    .forEach(function (radio) {
      radio.checked = ratings[radio.name] === radio.value;
    });

  // 4. Remarks
  document.getElementById("teacher-remarks").value = data.teacherRemarks || "";
  document.getElementById("principal-comments").value = data.principalComments || "";

  // 5. Recalculate totals, then restore the saved Pass/Fail choice
  tools.calculateTotals();
  if (data.decision === "pass") document.getElementById("pass").checked = true;
  if (data.decision === "fail") document.getElementById("fail").checked = true;

  publishedBox.checked = data.published === true;

  // The browser uses the page title as the PDF file name
  document.title = ("Report Card - " + (info.name || "") + " - " + (info.term || "")).trim();

  // Tell Quick entry to rebuild itself from this card
  document.dispatchEvent(new Event("card-changed"));
}

// ---------- VIEW ONLY mode (students) ----------
function makeReadOnly() {
  document.body.classList.add("view-only");
  document
    .querySelectorAll("article input, article textarea")
    .forEach(function (box) {
      if (box.type !== "radio") box.readOnly = true;
    });
}

// Shrink the A4 card to fit a narrow phone screen (students can pinch to zoom)
function fitToScreen() {
  const card = document.querySelector("article");
  card.style.zoom = ""; // reset first, then measure
  const available = document.documentElement.clientWidth - 32;
  const needed = card.offsetWidth;
  if (available < needed) card.style.zoom = available / needed;
}

// ---------- ATTENDANCE totals from the class registers ----------
async function fillAttendance(studentUid, termName, session) {
  try {
    const key = classKey(document.getElementById("class").value);
    const student = await getDoc(doc(db, "users", studentUid));
    if (!key || !student.exists()) return;
    const found = await getDocs(query(collection(db, "attendance"),
      where("classKey", "==", key), where("session", "==", session), where("term", "==", termName)));
    const records = [];
    found.forEach(function (item) { records.push(item.data()); });
    const totals = countAttendance(records, studentKey(studentUid, student.data()));
    if (!totals.opened) return; // nothing marked: keep what is on the card
    document.getElementById("times-opened").value = totals.opened;
    document.getElementById("times-present").value = totals.present;
  } catch (error) {
    // attendance is extra: the card still works without it
  }
}

// ---------- what changed, for the activity log ----------
function cardChanges(before, after) {
  if (before === undefined) return "Saved (the old card could not be read)";
  const lines = [];
  const show = function (v) { return v === "" || v === undefined ? "blank" : v; };
  const old = {};
  ((before && before.subjects) || []).forEach(function (s) { old[s.name] = s; });

  after.subjects.forEach(function (s) {
    const o = old[s.name] || {};
    const parts = [];
    if ((o.classWork || "") !== s.classWork) parts.push("CA " + show(o.classWork) + " to " + show(s.classWork));
    if ((o.exam || "") !== s.exam) parts.push("Exam " + show(o.exam) + " to " + show(s.exam));
    if (parts.length) lines.push(s.name + ": " + parts.join(", "));
    delete old[s.name];
  });
  Object.keys(old).forEach(function (name) {
    if (old[name].classWork || old[name].exam) lines.push(name + ": removed from the card");
  });

  const wasPublished = !!(before && before.published);
  if (wasPublished !== after.published) lines.push(after.published ? "Published" : "Unpublished");
  if (((before && before.teacherRemarks) || "") !== after.teacherRemarks) lines.push("Teacher's remark changed");
  if (((before && before.principalComments) || "") !== after.principalComments) lines.push("Principal's comment changed");
  if (before && JSON.stringify(Object.entries(before.ratings || {}).sort()) !==
      JSON.stringify(Object.entries(after.ratings).sort())) lines.push("Ratings changed");
  return lines.join("\n");
}

// ---------- TEACHER mode ----------
async function startTeacher(user) {
  // Button: load the subject list for the class typed on the card
  const subjectsButton = document.getElementById("subjects-btn");
  subjectsButton.hidden = false;
  subjectsButton.addEventListener("click", function () {
    if (!window.subjectKeyOf || !window.subjectKeyOf(document.getElementById("class").value)) {
      alert("Type the student's Class first (for example SS 2A, JSS 1, Pri 4 or Nursery 2).");
      return;
    }
    if (confirm("Replace the subjects with the list for this class? Scores already typed are kept.")) {
      window.loadSubjectsForClass();
    }
  });

  // Teachers can tap the school name and address on the card and change them
  ["school-name", "school-line1", "school-line2"].forEach(function (id) {
    const line = document.getElementById(id);
    line.contentEditable = "plaintext-only";
    line.classList.add("editable-line");
    line.addEventListener("keydown", function (event) {
      if (event.key === "Enter") event.preventDefault(); // keep it on one line
    });
  });

  const studentUid = params.get("student");
  const termName = params.get("term");
  const session = params.get("session");

  if (!studentUid || !termName || !session) {
    status.textContent = "Go back and choose a student first.";
    saveButton.disabled = true;
    return;
  }

  // One card per student, per term, per session
  const cardId =
    studentUid + "_" +
    session.replace("/", "-") + "_" +
    termName.replace(/\s+/g, "-").toLowerCase();

  try {
    const cardSnapshot = await getDoc(doc(db, "reportCards", cardId));

    if (cardSnapshot.exists()) {
      fillCard(cardSnapshot.data());
      status.textContent = termName + " " + session + " (saved card)";
    } else {
      // New card: copy the student's name from their profile
      const studentSnapshot = await getDoc(doc(db, "users", studentUid));
      const student = studentSnapshot.exists() ? studentSnapshot.data() : {};

      document.getElementById("name").value = student.name || "";
      if (student.class) document.getElementById("class").value = student.class;
      document.getElementById("term").value = termName + " " + session;
      status.textContent = termName + " " + session + " (new card)";

      // A NEW card starts with the subjects for the student's class
      if (window.loadSubjectsForClass) window.loadSubjectsForClass();
      document.dispatchEvent(new Event("card-changed"));
    }
  } catch (error) {
    status.textContent = "Could not load this card. Check your internet.";
    saveButton.disabled = true;
    return;
  }

  await fillAttendance(studentUid, termName, session);

  // SAVE button
  saveButton.addEventListener("click", async function () {
    saveButton.disabled = true;
    status.textContent = "Saving...";

    try {
      const data = collectCard();
      data.studentUid = studentUid;
      data.term = termName;
      data.session = session;
      data.published = publishedBox.checked;
      data.updatedBy = user.uid;
      data.updatedAt = serverTimestamp();

      // read the saved card first, so the activity log can show what changed
      let before;
      try {
        const old = await getDoc(doc(db, "reportCards", cardId));
        before = old.exists() ? old.data() : null;
      } catch (error) { before = undefined; }

      await setDoc(doc(db, "reportCards", cardId), data);
      status.textContent = "Saved at " + new Date().toLocaleTimeString();

      const changes = cardChanges(before, data);
      if (changes) {
        logActivity("Report card: " + (data.info.name || "student"), termName + " " + session + "\n" + changes);
      }
    } catch (error) {
      status.textContent = "Could not save. Check your internet and try again.";
    }

    saveButton.disabled = false;
  });
}

// ---------- STUDENT mode ----------
async function startStudent() {
  publishLabel.hidden = true;
  saveButton.hidden = true;
  backLink.href = "student.html";
  makeReadOnly();
  document.getElementById("quick-entry").hidden = true; // students have no Quick entry

  const cardId = params.get("card");
  if (!cardId) {
    status.textContent = "No report card selected.";
    return;
  }

  try {
    const cardSnapshot = await getDoc(doc(db, "reportCards", cardId));
    if (!cardSnapshot.exists()) {
      status.textContent = "Report card not found.";
      return;
    }
    fillCard(cardSnapshot.data());
    status.textContent = "Your report card";
  } catch (error) {
    status.textContent = "You cannot open this report card.";
  }
}

// ---------- DOWNLOAD PDF ----------
// Opens the phone's print screen. Choose "Save as PDF" there.
// The print rules in style.css make the PDF look exactly like the card.
document.getElementById("download-btn").addEventListener("click", function () {
  const oldStatus = status.textContent;
  status.textContent = "In the print screen, choose Save as PDF.";

  window.addEventListener(
    "afterprint",
    function () {
      status.textContent = oldStatus;
    },
    { once: true }
  );

  window.print();
});

// ---------- START: see who is logged in ----------
requireLogin(function (user, profile) {
  // Shrink the A4 card to fit the phone screen (pinch to zoom in)
  fitToScreen();
  window.addEventListener("resize", fitToScreen);

  if (profile.role === "teacher" || profile.role === "admin") {
    if (profile.role === "admin") backLink.href = "admin.html";
    startTeacher(user);
  } else {
    startStudent();
    if (profile.role === "parent") backLink.href = "parent.html";
  }
});
