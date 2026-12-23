// =========================================================
// idcards.js - admin only: photos and printable ID cards
// =========================================================
import { requireRole } from "./auth.js";
import { db } from "./firebase-config.js";
import { feeKey, classKey } from "./fee-tools.js";
import qrcode from "https://cdn.jsdelivr.net/npm/qrcode-generator@2.0.4/dist/qrcode.mjs";
import { collection, getDocs, getDoc, doc, setDoc, updateDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = function (id) { return document.getElementById(id); };
const school = window.SCHOOL;
let users = [], session = "", settings = {};
const photos = {};          // key -> picture (as text), "" when none
const ticked = new Set();   // user ids to print
let shownNumber = 0, previewing = null;

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function img(src, className) {
  const node = el("img", "", className);
  node.alt = "";
  if (src) node.src = src;
  return node;
}
function say(text) { $("status").textContent = text; }
function key(u) { return feeKey(u.id, u.data); }
function isStaff(u) { return u.data.role === "teacher" || u.data.role === "admin"; }
function day(text) { return text ? text.split("-").reverse().join("/") : ""; }

async function loadPhoto(u) {
  const k = key(u);
  if (photos[k] !== undefined) return;
  const snapshot = await getDoc(doc(db, "photos", k));
  photos[k] = snapshot.exists() ? snapshot.data().image : "";
}

// Crop to a passport shape and shrink, so it is small enough to save
function shrink(file) {
  return new Promise(function (resolve, reject) {
    const url = URL.createObjectURL(file);
    const picture = new Image();
    picture.onerror = reject;
    picture.onload = function () {
      const canvas = document.createElement("canvas");
      canvas.width = 360; canvas.height = 480;
      const scale = Math.max(360 / picture.width, 480 / picture.height);
      const w = picture.width * scale, h = picture.height * scale;
      canvas.getContext("2d").drawImage(picture, (360 - w) / 2, (480 - h) * 0.25, w, h);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    picture.src = url;
  });
}

// ---------- drawing one card ----------
function qr(u) {
  const data = new URLSearchParams({
    s: window.SCHOOL_CODE,
    r: u.data.role,
    id: (isStaff(u) ? u.data.email : u.data.studentId) || ""
  });
  const code = qrcode(0, "M");
  code.addData(new URL("open.html?" + data, window.location.href).href);
  code.make();
  const box = el("div", "", "qr");
  box.innerHTML = code.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  return box;
}
function head(title, small) {
  const box = el("div", "", "head");
  const words = el("div");
  words.append(el("strong", title), el("span", small));
  box.append(words);
  return box;
}
function fields(title, rows) {
  const info = el("div", "", "info");
  info.append(el("h3", title));
  const list = el("dl");
  rows.forEach(function (r) { list.append(el("dt", r[0]), el("dd", r[1] || "\u00a0")); });
  info.append(list);
  return info;
}
function cards(u) {
  const staff = isStaff(u);
  const d = u.data;
  const kind = staff ? "staff" : "student";
  const foot = function () { return el("div", session.replace("/", " / ") + " ACADEMIC SESSION", "foot"); };

  const front = el("div", "", "idc " + kind);
  const top = head(school.name, settings.motto || "");
  if (school.logo) top.prepend(img(school.logo));
  const body = el("div", "", "body");
  body.append(staff
    ? fields("STAFF IDENTITY CARD", [["Name", d.name], ["Role", d.role === "admin" ? "Administrator" : "Teacher"], ["Join date", day(d.joinDate)]])
    : fields("STUDENT IDENTITY CARD", [["Student name", d.name], ["Student ID", String(d.studentId || "").toUpperCase()], ["Parent / guardian", d.guardianName]]),
    img(photos[key(u)], "photo"));
  front.append(top, body, foot());

  const back = el("div", "", "idc back " + kind);
  const middle = el("div", "", "body");
  if (school.logo) middle.append(img(school.logo, "big"));
  const holder = staff ? middle : el("div");
  holder.append(qr(u), el("p", "SCAN TO OPEN YOUR PORTAL", "caption"));
  if (!staff) middle.append(holder);
  const note = "This card remains the property of " + school.name + ". If found, please return it to the school administration.";
  if (staff && settings.contact) middle.append(el("p", "CONTACT: " + settings.contact, "caption"));
  back.append(head("CARD VERIFICATION", school.name), middle);
  if (!staff) back.append(el("p", note + (settings.contact ? " Tel: " + settings.contact : ""), "note"));
  back.append(foot());

  const pair = el("div", "", "pair");
  pair.append(front, back);
  return pair;
}
async function preview(u) {
  previewing = u;
  await loadPhoto(u);
  $("preview").replaceChildren(cards(u));
  $("preview-box").hidden = false;
}

// ---------- the list of people ----------
function shownPeople() {
  if ($("kind").value === "staff") return users.filter(isStaff);
  const wanted = classKey($("class").value);
  return users.filter(function (u) { return u.data.role === "student" && classKey(u.data.class) === wanted; });
}
async function show() {
  const number = ++shownNumber;
  const staff = $("kind").value === "staff";
  $("class").hidden = $("class-label").hidden = staff;
  const list = $("people");
  list.textContent = "Loading...";
  const people = shownPeople();
  try { await Promise.all(people.map(loadPhoto)); } catch (error) { say("Could not load photos. Publish the new firestore.rules."); }
  if (number !== shownNumber) return;
  list.textContent = people.length ? "" : "Nobody here yet.";
  people.forEach(function (u) { list.append(row(u)); });
}
function row(u) {
  const staff = isStaff(u);
  const field = staff ? "joinDate" : "guardianName";
  const box = el("div", "", "person");
  const tick = el("input");
  tick.type = "checkbox";
  tick.checked = ticked.has(u.id);
  tick.addEventListener("change", function () { if (tick.checked) ticked.add(u.id); else ticked.delete(u.id); });
  const top = el("label", "", "top");
  top.append(tick, img(photos[key(u)]), el("span", u.data.name + (photos[key(u)] ? "" : " (no photo)")));

  const file = el("input");
  file.type = "file";
  file.accept = "image/*";
  const pick = el("label", "", "pick");
  pick.append(el("span", photos[key(u)] ? "Change photo" : "Add photo"), file);
  file.addEventListener("change", async function () {
    if (!file.files[0]) return;
    say("Saving photo...");
    try {
      const image = await shrink(file.files[0]);
      await setDoc(doc(db, "photos", key(u)), { image: image });
      photos[key(u)] = image;
      ticked.add(u.id);
      say("Photo saved.");
      box.replaceWith(row(u));
      preview(u);
    } catch (error) { say("Could not save that photo. Try a JPG or PNG, and check the new rules are published."); }
  });

  const see = el("button", "Preview");
  see.type = "button";
  see.addEventListener("click", async function () { await preview(u); $("preview-box").scrollIntoView(); });

  const label = el("label", staff ? "Join date" : "Parent / guardian");
  const input = el("input");
  input.type = staff ? "date" : "text";
  input.value = u.data[field] || "";
  input.addEventListener("change", async function () {
    const change = {};
    change[field] = input.value.trim();
    try {
      await updateDoc(doc(db, "users", u.id), change);
      u.data[field] = change[field];
      say("Saved.");
      if (previewing === u) preview(u);
    } catch (error) { say("Could not save."); }
  });
  box.append(top, pick, see, label, input);
  return box;
}

$("kind").addEventListener("change", show);
$("class").addEventListener("change", show);
$("all").addEventListener("click", function () {
  shownPeople().forEach(function (u) { ticked.add(u.id); });
  show();
});
$("save-settings").addEventListener("click", async function () {
  const next = { motto: $("motto").value.trim(), contact: $("contact").value.trim() };
  try {
    await setDoc(doc(db, "settings", "idcards"), next);
    settings = next;
    say("Saved.");
    if (previewing) preview(previewing);
  } catch (error) { say("Could not save."); }
});
$("print").addEventListener("click", async function () {
  const people = users.filter(function (u) { return ticked.has(u.id); });
  if (!people.length) { say("Tick at least one person."); return; }
  $("print").disabled = true;
  say("Preparing " + people.length + " card(s)...");
  try {
    await Promise.all(people.map(loadPhoto));
    $("sheet").replaceChildren.apply($("sheet"), people.map(cards));
    await Promise.all(Array.from($("sheet").querySelectorAll("img[src]")).map(function (i) { return i.decode().catch(function () {}); }));
    const missing = people.filter(function (u) { return !photos[key(u)]; }).length;
    say(missing ? missing + " card(s) have no photo." : "In the print screen choose Save as PDF, paper A4.");
    window.print();
  } catch (error) { say("Could not prepare the cards."); }
  $("print").disabled = false;
});

requireRole("admin", async function () {
  try {
    (await getDocs(collection(db, "users"))).forEach(function (item) {
      const u = { id: item.id, data: item.data() };
      if (u.data.active !== false && (isStaff(u) || u.data.role === "student")) users.push(u);
    });
    users.sort(function (a, b) { return (a.data.name || "").localeCompare(b.data.name || ""); });
    const saved = await getDoc(doc(db, "settings", "idcards"));
    settings = saved.exists() ? saved.data() : {};
    const academic = await getDoc(doc(db, "settings", "academic"));
    session = (academic.exists() && academic.data().currentSession) || "";
    const names = {};
    (await getDocs(collection(db, "classes"))).forEach(function (c) { names[classKey(c.data().name)] = c.data().name; });
    users.forEach(function (u) { if (u.data.role === "student" && !names[classKey(u.data.class)]) names[classKey(u.data.class)] = u.data.class || ""; });
    Object.keys(names).sort(function (a, b) { return a.localeCompare(b, undefined, { numeric: true }); })
      .forEach(function (k) { $("class").add(new Option(names[k] || "No class", names[k])); });
    const first = users.find(function (u) { return u.data.role === "student"; });
    if (first) $("class").value = names[classKey(first.data.class)];
  } catch (error) { say("Could not load. Check your internet."); return; }
  if (!session) { say("Set the current session under Sessions first."); return; }
  $("motto").value = settings.motto || "";
  $("contact").value = settings.contact || "";
  say("");
  $("page").hidden = false;
  show();
});
