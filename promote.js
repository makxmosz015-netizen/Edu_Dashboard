// =========================================================
// promote.js - move a whole class up (admin page > Classes)
// Untick anyone who is repeating. "Undo" reverses the last move.
// =========================================================
import { db } from "./firebase-config.js";
import { classKey } from "./attendance-tools.js";
import { collection, getDocs, doc, writeBatch } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const FINISHED = "__finished";
const UNDO = "edu-promote-undo-" + (db.app.options.projectId || "");
const section = document.getElementById("view-classes");

function start() {
  const card = document.createElement("div");
  card.className = "card";
  card.innerHTML =
    '<h3>Promote a class</h3>' +
    '<p class="note">Do this once, after the Third Term results. Start with the <b>highest</b> class ' +
    '(for example SS 3 first, then SS 2, then SS 1), so two classes do not get mixed.</p>' +
    '<div class="row2">' +
    '<div><label for="promo-from">Move from</label><select id="promo-from"></select></div>' +
    '<div><label for="promo-to">Move to</label><select id="promo-to"></select></div>' +
    '</div>' +
    '<p class="note">Untick students who are repeating.</p>' +
    '<div id="promo-list" style="max-height:320px;overflow:auto"></div>' +
    '<p style="display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 0">' +
    '<button type="button" class="btn" id="promo-go">Move ticked students</button>' +
    '<button type="button" class="btn ghost" id="promo-undo" hidden>Undo last move</button></p>' +
    '<p class="msg" id="promo-msg" role="status"></p>';
  section.appendChild(card);

  const get = function (id) { return card.querySelector("#" + id); };
  const from = get("promo-from"), to = get("promo-to"), list = get("promo-list");
  let students = [];
  let busy = false;

  function say(text, ok) {
    get("promo-msg").textContent = text;
    get("promo-msg").className = "msg " + (ok ? "ok" : "err");
  }
  function inClass(key) {
    return students.filter(function (s) { return s.active !== false && classKey(s.class) === key; });
  }
  function lastMove() {
    try { return JSON.parse(localStorage.getItem(UNDO)); } catch (e) { return null; }
  }
  function remember(move) {
    try {
      if (move) localStorage.setItem(UNDO, JSON.stringify(move));
      else localStorage.removeItem(UNDO);
    } catch (e) { /* the move still works without undo */ }
  }

  function showList() {
    list.textContent = "";
    const found = inClass(from.value).sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
    if (!found.length) list.textContent = "No students in this class.";
    found.forEach(function (s) {
      const label = document.createElement("label");
      label.style.cssText = "display:flex;align-items:center;gap:10px;margin:0;padding:8px 0;border-bottom:1px solid #dde7dd;font-weight:normal;color:#1c1c1c";
      const tick = document.createElement("input");
      tick.type = "checkbox";
      tick.checked = true;
      tick.value = s.id;
      tick.style.cssText = "width:22px;height:22px";
      label.append(tick, (s.name || "No name") + " · " + (s.studentId || ""));
      list.appendChild(label);
    });
  }

  async function load() {
    const users = await getDocs(collection(db, "users"));
    const classes = await getDocs(collection(db, "classes"));
    students = [];
    users.forEach(function (item) {
      if (item.data().role === "student") students.push(Object.assign({ id: item.id }, item.data()));
    });

    const names = {};
    classes.forEach(function (item) { names[classKey(item.data().name)] = item.data().name; });
    const targets = Object.assign({}, names);
    students.forEach(function (s) {
      const key = classKey(s.class);
      if (key && !names[key]) names[key] = s.class;
    });

    function fill(select, map, first) {
      const before = select.value;
      select.textContent = "";
      select.add(new Option(first, ""));
      Object.keys(map).sort(function (a, b) { return map[a].localeCompare(map[b]); })
        .forEach(function (key) { select.add(new Option(map[key], key)); });
      select.value = before;
      if (select.selectedIndex < 0) select.value = "";
    }
    fill(from, names, "Choose a class");
    fill(to, targets, "Choose a class");
    to.add(new Option("Finished school (graduated)", FINISHED));

    get("promo-undo").hidden = !lastMove();
    showList();
  }

  // Write the changes, 400 at a time (Firestore allows 500)
  async function save(changes) {
    for (let i = 0; i < changes.length; i += 400) {
      const batch = writeBatch(db);
      changes.slice(i, i + 400).forEach(function (c) { batch.update(doc(db, "users", c.id), c.data); });
      await batch.commit();
    }
  }

  from.addEventListener("change", showList);

  get("promo-go").addEventListener("click", async function () {
    if (busy) return;
    const ids = Array.from(list.querySelectorAll("input:checked")).map(function (t) { return t.value; });
    if (!from.value || !to.value) return say("Choose both classes.", false);
    if (from.value === to.value) return say("The two classes are the same.", false);
    if (!ids.length) return say("Tick at least one student.", false);

    const finished = to.value === FINISHED;
    const toName = finished ? "" : to.options[to.selectedIndex].text;
    let question = finished
      ? "Mark " + ids.length + " student(s) as finished school? They will no longer be able to log in."
      : "Move " + ids.length + " student(s) to " + toName + "?";
    const there = finished ? 0 : inClass(to.value).length;
    if (there) question += "\n\nWARNING: " + toName + " already has " + there + " student(s). The two groups will be mixed.";
    if (!confirm(question)) return;

    const moving = students.filter(function (s) { return ids.indexOf(s.id) >= 0; });
    const changes = moving.map(function (s) {
      return { id: s.id, data: finished ? { active: false } : { class: toName } };
    });
    const undo = moving.map(function (s) {
      return { id: s.id, data: finished ? { active: true } : { class: s.class || "" } };
    });

    busy = true;
    say("Moving...", true);
    remember(undo); // saved first, so a half-finished move can be undone
    try {
      await save(changes);
      await load();
      say(ids.length + " student(s) moved. Reload the page to see the new lists everywhere.", true);
    } catch (error) {
      get("promo-undo").hidden = false;
      say("Not finished. Check your internet, then tap Undo last move.", false);
    }
    busy = false;
  });

  get("promo-undo").addEventListener("click", async function () {
    const move = lastMove();
    if (busy || !move || !confirm("Put the " + move.length + " student(s) from the last move back?")) return;
    busy = true;
    try {
      await save(move);
      remember(null);
      await load();
      say("Undone. Reload the page to see the lists.", true);
    } catch (error) {
      say("Could not undo. Check your internet and try again.", false);
    }
    busy = false;
  });

  const refresh = function () {
    load().catch(function () { say("Could not read the students. Check your internet.", false); });
  };
  onAuthStateChanged(getAuth(db.app), function (user) { if (user) refresh(); });
  window.addEventListener("hashchange", function () { if (location.hash === "#classes") refresh(); });
}

if (section) start();
