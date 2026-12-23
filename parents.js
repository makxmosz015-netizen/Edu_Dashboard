// =========================================================
// parents.js - admin only: parent logins and announcements
// =========================================================
import { requireRole } from "./auth.js";
import { db, STUDENT_EMAIL_DOMAIN } from "./firebase-config.js";
import { feeKey } from "./fee-tools.js";
import { studentKey, classKey } from "./attendance-tools.js";
import { phoneDigits, copyMarks } from "./parent-tools.js";
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection, getDocs, doc, setDoc, addDoc, updateDoc, deleteDoc, query, where
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = window.SCHOOL.firebase;
const PARENT_EMAIL_DOMAIN = "parents." + STUDENT_EMAIL_DOMAIN;
const $ = function (id) { return document.getElementById(id); };
let adminId = "", students = [], parents = [], news = [], classes = [];
let editing = null;          // parent being edited
const picked = new Set();    // ids of the ticked children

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
function link(text, href) {
  const a = el("a", text, "button");
  a.href = href;
  a.target = "_blank";
  a.rel = "noopener";
  return a;
}
function say(text) { $("status").textContent = text; }

async function load() {
  const read = async function (q) {
    const rows = [];
    (await getDocs(q)).forEach(function (item) { rows.push({ id: item.id, data: item.data() }); });
    return rows;
  };
  students = (await read(query(collection(db, "users"), where("role", "==", "student"))))
    .filter(function (s) { return s.data.active !== false; });
  parents = await read(query(collection(db, "users"), where("role", "==", "parent")));
  news = await read(collection(db, "announcements"));
  classes = await read(collection(db, "classes"));
  students.sort(function (a, b) { return (a.data.name || "").localeCompare(b.data.name || ""); });
  parents.sort(function (a, b) { return (a.data.name || "").localeCompare(b.data.name || ""); });
  news.sort(function (a, b) { return b.data.createdAt - a.data.createdAt; });
  await relink();
}

// A password reset gives a student a new account id. Follow them by Student ID.
async function relink() {
  for (const parent of parents) {
    const old = parent.data.children || [];
    const now = old.map(function (child) {
      const s = students.find(function (x) { return feeKey(x.id, x.data) === child.key; });
      return s ? { uid: s.id, key: child.key, name: s.data.name || "" } : child;
    });
    if (JSON.stringify(now) === JSON.stringify(old)) continue;
    const change = { children: now, childUids: now.map(function (c) { return c.uid; }) };
    await updateDoc(doc(db, "users", parent.id), change);
    Object.assign(parent.data, change);
  }
}

// Copy registers marked before the parent was added
async function copyOldAttendance(children) {
  for (const student of children) {
    for (const c of classes) {
      if (classKey(c.data.name) !== classKey(student.data.class)) continue;
      const marks = {};
      (await getDocs(query(collection(db, "attendance"), where("classKey", "==", classKey(c.data.name)))))
        .forEach(function (item) {
          const r = item.data();
          const key = studentKey(student.id, student.data);
          ["am", "pm"].forEach(function (half) {
            if (!r[half] || r[half][key] === undefined) return;
            marks[r.date] = marks[r.date] || { session: r.session, term: r.term };
            marks[r.date][half] = r[half][key];
          });
        });
      if (Object.keys(marks).length) await copyMarks(c.id, c.data.name, [{ uid: student.id, data: student.data, marks: marks }]);
    }
  }
}

// ---------- add or edit a parent ----------
function showChildren() {
  const box = $("children");
  box.innerHTML = "";
  const words = $("search").value.trim().toLowerCase();
  students.forEach(function (s) {
    const text = (s.data.name || "") + " · " + (s.data.class || "") + " · " + (s.data.studentId || "");
    if (words && !picked.has(s.id) && text.toLowerCase().indexOf(words) < 0) return;
    const tick = el("input");
    tick.type = "checkbox";
    tick.checked = picked.has(s.id);
    tick.addEventListener("change", function () { if (tick.checked) picked.add(s.id); else picked.delete(s.id); });
    const label = el("label", "", "check");
    label.append(tick, el("span", text));
    box.append(label);
  });
}
function startForm(parent) {
  editing = parent;
  picked.clear();
  const d = parent ? parent.data : {};
  (d.childUids || []).forEach(function (id) { picked.add(id); });
  $("name").value = d.name || "";
  $("phone").value = d.phone || "";
  $("phone").disabled = !!parent;
  $("whatsapp").checked = d.whatsapp !== false;
  $("password").value = "";
  $("search").value = "";
  $("password-box").hidden = !!parent;
  $("form-title").textContent = parent ? "Edit " + d.name : "Add a parent";
  $("save").textContent = parent ? "Save changes" : "Add parent";
  $("cancel").hidden = !parent;
  showChildren();
}

$("save").addEventListener("click", async function () {
  const name = $("name").value.trim();
  const phone = phoneDigits($("phone").value);
  const password = $("password").value;
  const chosen = students.filter(function (s) { return picked.has(s.id); });
  if (!name) { say("Type the parent's name."); return; }
  if (!editing && (phone.length < 10 || password.length < 6)) { say("Type a full phone number and a password of 6 or more."); return; }
  if (!chosen.length) { say("Tick at least one child."); return; }

  const children = chosen.map(function (s) { return { uid: s.id, key: feeKey(s.id, s.data), name: s.data.name || "" }; });
  const data = {
    name: name, whatsapp: $("whatsapp").checked, children: children,
    childUids: children.map(function (c) { return c.uid; }),
    childKeys: children.map(function (c) { return c.key; })
  };
  $("save").disabled = true;
  say("Saving...");
  try {
    if (editing) {
      await updateDoc(doc(db, "users", editing.id), data);
    } else {
      // a second connection, so the admin stays logged in
      const app = getApps().find(function (a) { return a.name === "parent-helper"; }) || initializeApp(firebaseConfig, "parent-helper");
      const helper = getAuth(app);
      const created = await createUserWithEmailAndPassword(helper, phone + "@" + PARENT_EMAIL_DOMAIN, password);
      await signOut(helper);
      await setDoc(doc(db, "users", created.user.uid), Object.assign({ role: "parent", active: true, phone: phone }, data));
    }
    let note = "Saved.";
    try { await copyOldAttendance(chosen); } catch (error) { note = "Saved, but old attendance was not copied."; }
    await load();
    startForm(null);
    showParents();
    say(note);
  } catch (error) {
    say(error.code === "auth/email-already-in-use"
      ? "That phone number already has a login. Edit the parent below."
      : "Could not save. Check your internet and that the new rules are published.");
  }
  $("save").disabled = false;
});

function showParents() {
  const list = $("parents");
  list.innerHTML = "";
  parents.forEach(function (parent) {
    const d = parent.data;
    const card = el("div", "", "card");
    card.append(el("strong", d.name + (d.active === false ? " (switched off)" : "")));
    card.append(el("small", "+" + d.phone + " · " + (d.children || []).map(function (c) { return c.name; }).join(", ")));
    card.append(button("Edit", "", function () { startForm(parent); $("form-title").scrollIntoView(); }), el("span", " "),
      button(d.active === false ? "Switch on" : "Switch off", "grey", async function (b) {
        b.disabled = true;
        try {
          await updateDoc(doc(db, "users", parent.id), { active: d.active === false });
          d.active = d.active === false;
          showParents();
        } catch (error) { say("Could not change that."); b.disabled = false; }
      }));
    card.append(el("span", " "), button("Reset password", "grey", function () { resetPassword(parent); }));
    list.append(card);
  });
  if (!parents.length) list.append(el("p", "No parents yet."));
}

// ---------- announcements ----------
function showSend(item) {
  const text = item.data.title + "\n\n" + item.data.message;
  const active = parents.filter(function (p) { return p.data.active !== false; });
  $("send").hidden = false;
  $("send-title").textContent = "Send: " + item.data.title;
  const list = $("send-list");
  list.innerHTML = "";
  if (!active.length) { list.append(el("p", "Add parents first.")); return; }
  list.append(link("SMS to all " + active.length + " parent(s)",
    "sms:" + active.map(function (p) { return "+" + p.data.phone; }).join(",") + "?body=" + encodeURIComponent(text)));
  active.forEach(function (p) {
    const card = el("div", "", "card");
    card.append(el("strong", p.data.name));
    card.append(link("SMS", "sms:+" + p.data.phone + "?body=" + encodeURIComponent(text)));
    if (p.data.whatsapp !== false) {
      card.append(link("WhatsApp", "https://wa.me/" + p.data.phone + "?text=" + encodeURIComponent(text)));
    }
    list.append(card);
  });
  $("send").scrollIntoView();
}
function showNews() {
  const list = $("news");
  list.innerHTML = "";
  news.forEach(function (item) {
    const card = el("div", "", "card");
    card.append(el("strong", item.data.title), el("small", new Date(item.data.createdAt).toLocaleDateString()), el("small", item.data.message));
    card.append(button("Send by SMS / WhatsApp", "", function () { showSend(item); }), el("span", " "),
      button("Delete", "red", async function () {
        if (!confirm("Delete this announcement?")) return;
        try {
          await deleteDoc(doc(db, "announcements", item.id));
          news = news.filter(function (n) { return n.id !== item.id; });
          $("send").hidden = true;
          showNews();
        } catch (error) { say("Could not delete."); }
      }));
    list.append(card);
  });
  if (!news.length) list.append(el("p", "No announcements yet."));
}
$("post").addEventListener("click", async function () {
  const data = { title: $("title").value.trim(), message: $("text").value.trim(), createdAt: Date.now(), by: adminId };
  if (!data.title || !data.message) { say("Type a title and a message."); return; }
  $("post").disabled = true;
  try {
    const ref = await addDoc(collection(db, "announcements"), data);
    news.unshift({ id: ref.id, data: data });
    $("title").value = $("text").value = "";
    showNews();
    say("Posted.");
    showSend(news[0]);
  } catch (error) { say("Could not post. Check that the new rules are published."); }
  $("post").disabled = false;
});

$("search").addEventListener("input", showChildren);
$("cancel").addEventListener("click", function () { startForm(null); });

requireRole("admin", async function (user) {
  adminId = user.uid;
  try { await load(); } catch (error) { say("Could not load. Check your internet and that the new rules are published."); return; }
  say("");
  $("page").hidden = false;
  startForm(null);
  showParents();
  showNews();
});

// ---------- reset a parent's forgotten password ----------
import { signInWithEmailAndPassword } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { logActivity } from "./activity.js";

async function resetPassword(parent) {
  const email = parent.data.phone + "@" + PARENT_EMAIL_DOMAIN;
  if (!confirm("FIRST delete this login in Firebase > Authentication > Users:\n\n" + email +
      "\n\nHave you deleted it?")) return;
  const password = prompt("New password for " + parent.data.name + " (at least 6 characters)");
  if (password === null) return;
  if (password.length < 6) { say("The password needs 6 or more characters."); return; }

  say("Working...");
  try {
    // a second connection, so the admin stays logged in
    const app = getApps().find(function (a) { return a.name === "parent-helper"; }) || initializeApp(firebaseConfig, "parent-helper");
    const helper = getAuth(app);
    let account;
    try {
      account = await createUserWithEmailAndPassword(helper, email, password);
    } catch (error) {
      if (error.code !== "auth/email-already-in-use") throw error;
      // an earlier try may have stopped half way: carry on if the new password fits
      account = await signInWithEmailAndPassword(helper, email, password);
    }
    const newId = account.user.uid;
    await signOut(helper);
    if (newId === parent.id) {
      say("The old login is still there. Delete it in Firebase first, then try again.");
      return;
    }
    await setDoc(doc(db, "users", newId), parent.data);
    await deleteDoc(doc(db, "users", parent.id));
    logActivity("Parent password reset: " + parent.data.name, "+" + parent.data.phone);
    await load();
    startForm(null);
    showParents();
    say("Done. Give " + parent.data.name + " the new password.");
  } catch (error) {
    say(error.code === "auth/invalid-credential" || error.code === "auth/wrong-password"
      ? "The old login is still there. Delete it in Firebase first, then try again."
      : "Could not reset the password. Check your internet and try again.");
  }
}