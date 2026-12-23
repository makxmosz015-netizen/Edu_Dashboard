// =========================================================
// activity.js - who changed what, and when
//   card.js and fees.js call logActivity(...)
//   admin.html shows the list on the Overview page
// Entries can be added by staff but never edited or deleted
// from the app (see firestore.rules).
// =========================================================
import { db } from "./firebase-config.js";
import {
  collection, addDoc, doc, getDoc, getDocs, query, orderBy, limit, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

let myName = null;

// Write one entry. It never stops the save or payment that called it.
export async function logActivity(what, detail) {
  try {
    const user = getAuth(db.app).currentUser;
    if (!user) return;
    if (myName === null) {
      const me = await getDoc(doc(db, "users", user.uid));
      myName = (me.exists() && me.data().name) || user.email || "Unknown";
    }
    await addDoc(collection(db, "activity"), {
      at: serverTimestamp(), by: user.uid, byName: myName,
      what: what, detail: String(detail).slice(0, 1500)
    });
  } catch (error) {
    console.warn("Activity not logged", error);
  }
}

// ---------- the list on the admin page ----------
const section = document.getElementById("view-overview");

function start() {
  const card = document.createElement("div");
  card.className = "card";
  card.innerHTML =
    '<h3>Activity log</h3>' +
    '<p class="note">Changes to report cards and fees, newest first.</p>' +
    '<input type="search" id="log-search" placeholder="Search a name, subject or receipt number" style="margin-top:8px">' +
    '<div id="log-list" class="list" style="max-height:420px;overflow:auto"></div>' +
    '<p style="display:flex;gap:8px;margin:10px 0 0">' +
    '<button type="button" class="btn small" id="log-show">Show / refresh</button>' +
    '<button type="button" class="btn small ghost" id="log-more" hidden>Show older</button></p>';
  section.appendChild(card);

  const list = card.querySelector("#log-list");
  const search = card.querySelector("#log-search");
  const more = card.querySelector("#log-more");
  let count = 30;
  let entries = [];

  function draw() {
    const wanted = search.value.trim().toLowerCase();
    list.textContent = "";
    const shown = entries.filter(function (e) {
      return !wanted || (e.byName + " " + e.what + " " + e.detail).toLowerCase().indexOf(wanted) >= 0;
    });
    if (!shown.length) list.textContent = "Nothing to show.";
    shown.forEach(function (e) {
      const item = document.createElement("div");
      item.className = "item";
      const main = document.createElement("div");
      main.className = "main";
      const title = document.createElement("strong");
      title.textContent = e.what;
      const detail = document.createElement("span");
      detail.textContent = e.detail;
      detail.style.cssText = "display:block;white-space:pre-line";
      const who = document.createElement("span");
      who.textContent = e.byName + " · " + (e.at ? e.at.toDate().toLocaleString("en-GB") : "just now");
      who.style.cssText = "display:block;color:#14532d";
      main.append(title, detail, who);
      item.appendChild(main);
      list.appendChild(item);
    });
  }

  async function load() {
    list.textContent = "Loading...";
    try {
      const found = await getDocs(query(collection(db, "activity"), orderBy("at", "desc"), limit(count)));
      entries = [];
      found.forEach(function (item) { entries.push(item.data()); });
      more.hidden = entries.length < count;
      draw();
    } catch (error) {
      list.textContent = "Could not load. Check your internet and that the new rules are published.";
    }
  }

  search.addEventListener("input", draw);
  card.querySelector("#log-show").addEventListener("click", load);
  more.addEventListener("click", function () { count += 50; load(); });
  onAuthStateChanged(getAuth(db.app), function (user) { if (user) load(); });
}

if (section) start();
