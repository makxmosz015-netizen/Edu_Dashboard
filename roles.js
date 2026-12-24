// =========================================================
// roles.js - who may do what
//   Form teacher : edits and saves results of their own class
//   Other teacher: views results only
//   Admin        : principal's remark, stamp, publishing
// The real protection is in firestore.rules. This file tidies
// the pages to match, and gives the admin some extra tools.
// =========================================================
import { db, STUDENT_EMAIL_DOMAIN } from "./firebase-config.js";
import {
  doc, getDoc, getDocs, setDoc, deleteDoc, collection, query, where, writeBatch, onSnapshot
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { logActivity } from "./activity.js";

// Must match classKeyOf() in firestore.rules
const key = function (name) { return String(name || "").toLowerCase().replace(/\s+/g, "").replace(/\//g, "-"); };
const $ = function (id) { return document.getElementById(id); };

const page = {
  card: !!$("toolbar") && !!$("published"),
  teacher: !!$("class-select"),
  fees: !!$("pay-box"),
  admin: !!$("view-results")
};

const style = document.createElement("style");
style.textContent =
  // the stamp only shows on a published report card
  "body.not-published article footer figure{visibility:hidden}" +
  "body.checking #save-btn,body.checking #quick-entry{display:none!important}" +
  "body.teacher #publish-label{display:none!important}" +
  "body.teacher #principal-comments{pointer-events:none;background:#eee}" +
  "body.locked article{pointer-events:none}" +
  "body.locked #save-btn,body.locked #quick-entry,body.locked #subjects-btn{display:none!important}" +
  // teachers cannot block or unblock
  "body.teacher #students button{display:none}" +
  "#role-note{margin:8px;padding:10px;background:#fff4ce;color:#5c4400;font-weight:bold;text-align:center}" +
  "@media print{#role-note{display:none}}";
document.head.appendChild(style);

let role = "";
let formClasses = []; // class keys this teacher is form teacher of
let myStudent = false;

// ---------- REPORT CARD page ----------
function applyCard() {
  const published = $("published").checked;
  document.body.classList.toggle("not-published", !published);
  if (role !== "teacher") return;
  const locked = !myStudent || published;
  document.body.classList.toggle("locked", locked);
  $("principal-comments").readOnly = true;
  let note = $("role-note");
  if (!note) {
    note = document.createElement("p");
    note.id = "role-note";
    $("toolbar").after(note);
  }
  note.hidden = !locked;
  note.textContent = !myStudent
    ? "View only. Only this class's form teacher can edit these results."
    : "View only. The admin has published this result.";
}
if (page.card) {
  document.body.classList.add("not-published", "checking");
  document.addEventListener("card-changed", applyCard);
  $("published").addEventListener("change", applyCard);
}

async function startCardTeacher() {
  const student = new URLSearchParams(location.search).get("student");
  if (!student) return;
  const found = await getDoc(doc(db, "users", student));
  myStudent = found.exists() && formClasses.indexOf(key(found.data().class)) >= 0;
}

// ---------- TEACHER page ----------
function startTeacherPage() {
  // student accounts are managed by the admin
  ["add-student-form", "add-form", "bulk-form", "manage-form", "reset-form"].forEach(function (id) {
    const form = $(id);
    if (form && form.closest("section")) form.closest("section").hidden = true;
  });
  // Class results: only the form teacher's own class
  const select = $("class-select");
  const tidy = function () {
    Array.from(select.options).forEach(function (o) {
      if (o.value && formClasses.indexOf(key(o.value)) < 0) o.remove();
    });
  };
  new MutationObserver(tidy).observe(select, { childList: true });
  tidy();
  if (!formClasses.length) select.closest("section").hidden = true;
}

// ---------- ADMIN page ----------
// The rules need to know each class's form teacher by class NAME
function keepFormClasses() {
  onSnapshot(collection(db, "classes"), async function (classes) {
    try {
      const wanted = {};
      classes.forEach(function (c) {
        const d = c.data();
        if (d.formTeacherUid && key(d.name)) wanted[key(d.name)] = d.formTeacherUid;
      });
      const now = {};
      (await getDocs(collection(db, "formClasses"))).forEach(function (f) { now[f.id] = f.data().uid; });
      for (const k of Object.keys(wanted)) {
        if (now[k] !== wanted[k]) await setDoc(doc(db, "formClasses", k), { uid: wanted[k] });
      }
      for (const k of Object.keys(now)) {
        if (!wanted[k]) await deleteDoc(doc(db, "formClasses", k));
      }
    } catch (error) { console.warn("Form teachers not updated", error); }
  });
}

function box(view, title, html) {
  const card = document.createElement("div");
  card.className = "card";
  card.innerHTML = "<h3>" + title + "</h3>" + html;
  $(view).appendChild(card);
  return card;
}
function message(card, text, ok) {
  const p = card.querySelector(".msg");
  p.textContent = text;
  p.className = "msg " + (ok ? "ok" : "err");
}
async function readStudents() {
  const list = [];
  (await getDocs(query(collection(db, "users"), where("role", "==", "student")))).forEach(function (s) {
    if (s.data().active !== false) list.push({ id: s.id, data: s.data() });
  });
  return list.sort(function (a, b) { return String(a.data.name).localeCompare(String(b.data.name)); });
}

function publishBox() {
  const card = box("view-results", "Publish class results",
    '<p class="note">Do this after the form teacher has saved the results and worked out positions. ' +
    'Students and parents see only published results.</p>' +
    '<div class="row2">' +
    '<div><label for="pub-class">Class</label><select id="pub-class"></select></div>' +
    '<div><label for="pub-term">Term</label><select id="pub-term"><option>First Term</option><option>Second Term</option><option>Third Term</option></select></div>' +
    '<div><label for="pub-session">Session</label><input id="pub-session" placeholder="2026/2027"></div>' +
    '</div>' +
    '<p style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 0">' +
    '<button type="button" class="btn" data-publish="yes">Publish</button>' +
    '<button type="button" class="btn ghost" data-publish="">Unpublish</button></p>' +
    '<p class="msg" role="status"></p>');

  async function fill() {
    const names = {};
    (await getDocs(collection(db, "classes"))).forEach(function (c) { names[key(c.data().name)] = c.data().name; });
    const select = $("pub-class"), before = select.value;
    select.textContent = "";
    select.add(new Option("Choose a class", ""));
    Object.keys(names).sort().forEach(function (k) { select.add(new Option(names[k], k)); });
    select.value = before;
    const academic = await getDoc(doc(db, "settings", "academic"));
    if (academic.exists() && !$("pub-session").value) {
      $("pub-session").value = academic.data().currentSession || "";
      $("pub-term").value = academic.data().currentTerm || "First Term";
    }
  }
  fill().catch(function () {});
  $("pub-class").addEventListener("focus", function () { fill().catch(function () {}); });

  card.querySelectorAll("button[data-publish]").forEach(function (button) {
    button.addEventListener("click", async function () {
      const yes = button.dataset.publish === "yes";
      const cls = $("pub-class").value, term = $("pub-term").value, session = $("pub-session").value.trim();
      if (!cls || !session) return message(card, "Choose the class and session.", false);
      try {
        const students = (await readStudents()).filter(function (s) { return key(s.data.class) === cls; });
        const ids = students.map(function (s) { return s.id; });
        const found = await getDocs(query(collection(db, "reportCards"),
          where("term", "==", term), where("session", "==", session)));
        const cards = [];
        found.forEach(function (c) { if (ids.indexOf(c.data().studentUid) >= 0) cards.push(c.id); });
        if (!cards.length) return message(card, "No saved report cards for that class and term.", false);
        const what = (yes ? "Publish " : "Unpublish ") + cards.length + " result(s)";
        const missing = students.length - cards.length;
        if (!confirm(what + "?" + (missing > 0 ? "\n\n" + missing + " student(s) have no saved result yet." : ""))) return;
        for (let i = 0; i < cards.length; i += 400) {
          const batch = writeBatch(db);
          cards.slice(i, i + 400).forEach(function (id) { batch.update(doc(db, "reportCards", id), { published: yes }); });
          await batch.commit();
        }
        const name = $("pub-class").selectedOptions[0].text;
        logActivity(what + ": " + name, term + " " + session);
        message(card, cards.length + " result(s) " + (yes ? "published." : "unpublished."), true);
      } catch (error) {
        message(card, "Could not do that. Check your internet.", false);
      }
    });
  });
}

function resetBox() {
  const card = box("view-students", "Reset a student's password",
    '<p class="note">First delete the old login in Firebase &gt; Authentication &gt; Users ' +
    '(Student ID, then @' + STUDENT_EMAIL_DOMAIN + '). A new 6-digit password is then made here.</p>' +
    '<label for="rp-student">Student</label><select id="rp-student"></select>' +
    '<p style="margin:10px 0 0"><button type="button" class="btn" id="rp-go">Make new password</button></p>' +
    '<p class="msg" role="status"></p>');
  const select = card.querySelector("#rp-student");
  let students = [];
  async function fill() {
    students = await readStudents();
    const before = select.value;
    select.textContent = "";
    select.add(new Option("Choose a student", ""));
    students.forEach(function (s) {
      select.add(new Option(s.data.name + " · " + String(s.data.studentId || "").toUpperCase(), s.id));
    });
    select.value = before;
  }
  fill().catch(function () {});
  select.addEventListener("focus", function () { fill().catch(function () {}); });

  card.querySelector("#rp-go").addEventListener("click", async function () {
    const student = students.find(function (s) { return s.id === select.value; });
    if (!student || !student.data.studentId) return message(card, "Choose a student.", false);
    const email = String(student.data.studentId).toLowerCase() + "@" + STUDENT_EMAIL_DOMAIN;
    if (!confirm("Have you already deleted this login in Firebase?\n\n" + email)) return;

    // keep the same password if an earlier try stopped half way
    const n = new Uint32Array(1);
    crypto.getRandomValues(n);
    const password = sessionStorage.getItem("rp-" + student.id) || String(n[0] % 1000000).padStart(6, "0");
    sessionStorage.setItem("rp-" + student.id, password);
    message(card, "Working...", true);
    try {
      const app = getApps().find(function (a) { return a.name === "reset-helper"; }) ||
        initializeApp(window.SCHOOL.firebase, "reset-helper");
      const helper = getAuth(app);
      let account;
      try {
        account = await createUserWithEmailAndPassword(helper, email, password);
      } catch (error) {
        if (error.code !== "auth/email-already-in-use") throw error;
        account = await signInWithEmailAndPassword(helper, email, password);
      }
      const newId = account.user.uid;
      await signOut(helper);
      if (newId === student.id) throw new Error("old login still there");

      await setDoc(doc(db, "users", newId), student.data);
      const cards = await getDocs(query(collection(db, "reportCards"), where("studentUid", "==", student.id)));
      for (const c of cards.docs) {
        await setDoc(doc(db, "reportCards", c.id.replace(student.id, newId)),
          Object.assign({}, c.data(), { studentUid: newId }));
        await deleteDoc(c.ref);
      }
      await deleteDoc(doc(db, "users", student.id));
      sessionStorage.removeItem("rp-" + student.id);
      logActivity("Student password reset: " + student.data.name, String(student.data.studentId).toUpperCase());
      await fill();
      select.value = "";
      message(card, "Done. New password for " + student.data.name + ": " + password +
        " (copy it now, then reload the page)", true);
    } catch (error) {
      message(card, "Not finished. Check that the old login is deleted in Firebase, then try again.", false);
    }
  });
}

// ---------- start ----------
onAuthStateChanged(getAuth(db.app), async function (user) {
  if (!user || role) return;
  try {
    const me = await getDoc(doc(db, "users", user.uid));
    role = (me.exists() && me.data().role) || "none";
    if (role === "teacher") {
      (await getDocs(collection(db, "formClasses"))).forEach(function (f) {
        if (f.data().uid === user.uid) formClasses.push(f.id);
      });
      if (page.card || page.teacher || page.fees) document.body.classList.add("teacher");
      if (page.card) await startCardTeacher();
      if (page.teacher) startTeacherPage();
    }
    if (role === "admin" && page.admin) {
      keepFormClasses();
      publishBox();
      resetBox();
    }
  } catch (error) {
    console.warn("roles.js", error);
  }
  document.body.classList.remove("checking");
  if (page.card) applyCard();
});
