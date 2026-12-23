// =========================================================
// stamp.js - the school stamp (with the principal's signature)
// and the term's closing date printed on it.
//
// admin.html       : adds a "School stamp" box under Sessions
// report-card.html : puts the stamp and date on the card
// Saved in Firestore: settings/stamp  { image, datePos, dates }
// =========================================================
import { db } from "./firebase-config.js";
import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const stampRef = function () { return doc(db, "settings", "stamp"); };
const dateKey = function (session, term) { return session.replace("/", "-") + "_" + term; };

// 2026-12-18  ->  18 Dec 2026
function niceDate(value) {
  if (!value) return "";
  const p = value.split("-").map(Number);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return p[2] + " " + months[p[1] - 1] + " " + p[0];
}

// The stamp picture with the date written across it
function drawStamp(holder, image, date, datePos, height) {
  holder.textContent = "";
  holder.style.cssText = "position:relative;display:inline-block;line-height:0";

  const picture = document.createElement("img");
  picture.src = image;
  picture.alt = "School stamp and principal's signature";
  picture.style.cssText = "height:" + height + "px;max-height:none;width:auto;max-width:100%;object-fit:contain";
  holder.appendChild(picture);

  const text = document.createElement("span");
  text.textContent = niceDate(date);
  text.style.cssText =
    "position:absolute;left:50%;top:" + datePos + "%;transform:translate(-50%,-50%);" +
    "white-space:nowrap;line-height:1.2;font:bold " + Math.round(height / 8) + "px Arial,sans-serif;color:#0b2a6f";
  holder.appendChild(text);
}

// Make the white paper around the stamp see-through, and cut off the empty edges
function cleanPicture(file) {
  return new Promise(function (resolve, reject) {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = reject;
    img.onload = function () {
      const scale = Math.min(1, 500 / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const pen = canvas.getContext("2d");
      pen.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);

      const picture = pen.getImageData(0, 0, canvas.width, canvas.height);
      const d = picture.data;

      // how bright is the paper? (photos of white paper often look grey)
      const light = [];
      for (let i = 0; i < d.length; i += 16) {
        if (d[i + 3] > 0) light.push((d[i] + d[i + 1] + d[i + 2]) / 3);
      }
      light.sort(function (a, b) { return a - b; });
      const paper = light[Math.floor(light.length * 0.9)] || 255;

      let left = canvas.width, top = canvas.height, right = 0, bottom = 0;
      for (let y = 0; y < canvas.height; y++) {
        for (let x = 0; x < canvas.width; x++) {
          const i = (y * canvas.width + x) * 4;
          const bright = (d[i] + d[i + 1] + d[i + 2]) / 3;
          const colour = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);
          let ink = (paper * 0.85 - bright) / (paper * 0.2); // dark ink
          ink = Math.max(ink, (colour - 30) / 40);           // coloured ink
          ink = Math.max(0, Math.min(1, ink));
          d[i + 3] = Math.round(d[i + 3] * ink);
          if (d[i + 3] > 60) {
            left = Math.min(left, x); right = Math.max(right, x);
            top = Math.min(top, y); bottom = Math.max(bottom, y);
          }
        }
      }
      if (right <= left || bottom <= top) { reject(new Error("empty")); return; }
      pen.putImageData(picture, 0, 0);

      const cut = document.createElement("canvas");
      cut.width = right - left + 1;
      cut.height = bottom - top + 1;
      cut.getContext("2d").drawImage(canvas, left, top, cut.width, cut.height, 0, 0, cut.width, cut.height);
      resolve(cut.toDataURL("image/png"));
    };
    img.src = url;
  });
}

// ---------- ADMIN page ----------
function startAdmin(section) {
  const card = document.createElement("div");
  card.className = "card";
  card.innerHTML =
    '<h3>School stamp and closing date</h3>' +
    '<p class="note">Upload a clear photo of the stamp, already signed by the principal, on plain white paper. ' +
    'The closing date of the term is written on it.</p>' +
    '<form id="stamp-form">' +
    '<div class="row2">' +
    '<div><label for="st-session">Session</label><input id="st-session" placeholder="2026/2027" pattern="[0-9]{4}/[0-9]{4}" required></div>' +
    '<div><label for="st-term">Term</label><select id="st-term"><option>First Term</option><option>Second Term</option><option>Third Term</option></select></div>' +
    '<div><label for="st-date">Closing date</label><input id="st-date" type="date" required></div>' +
    '<div><label for="st-file">Stamp picture</label><input id="st-file" type="file" accept="image/*"></div>' +
    '</div>' +
    '<label for="st-pos">Move the date up or down</label><input id="st-pos" type="range" min="10" max="95" value="50">' +
    '<div style="text-align:center;margin-top:8px"><div id="st-preview"></div></div>' +
    '<button class="btn" type="submit">Save stamp and date</button>' +
    '<p class="msg" id="st-msg" role="alert"></p>' +
    '</form>';
  section.appendChild(card);

  const get = function (id) { return card.querySelector("#" + id); };
  let saved = { dates: {} };
  let image = "";

  function say(text, ok) {
    get("st-msg").textContent = text;
    get("st-msg").className = "msg " + (ok ? "ok" : "err");
  }
  function preview() {
    if (image) drawStamp(get("st-preview"), image, get("st-date").value, get("st-pos").value, 140);
  }
  function showDate() {
    get("st-date").value = (saved.dates || {})[dateKey(get("st-session").value, get("st-term").value)] || "";
    preview();
  }

  get("st-session").addEventListener("change", showDate);
  get("st-term").addEventListener("change", showDate);
  get("st-date").addEventListener("input", preview);
  get("st-pos").addEventListener("input", preview);
  get("st-file").addEventListener("change", async function () {
    if (!this.files[0]) return;
    try {
      image = await cleanPicture(this.files[0]);
      say("Check the picture, then tap Save.", true);
      preview();
    } catch (error) {
      say("Could not read that picture. Try another photo.", false);
    }
  });

  get("stamp-form").addEventListener("submit", async function (event) {
    event.preventDefault();
    if (!image) { say("Choose the stamp picture first.", false); return; }
    const data = { image: image, datePos: Number(get("st-pos").value), dates: {} };
    data.dates[dateKey(get("st-session").value, get("st-term").value)] = get("st-date").value;
    try {
      await setDoc(stampRef(), data, { merge: true });
      saved = { dates: Object.assign({}, saved.dates, data.dates) };
      say("Saved. It now shows on report cards for that term.", true);
    } catch (error) {
      say("Could not save. Check your internet and the Firestore rules.", false);
    }
  });

  onAuthStateChanged(getAuth(db.app), async function (user) {
    if (!user) return;
    try {
      const academic = await getDoc(doc(db, "settings", "academic"));
      if (academic.exists()) {
        get("st-session").value = academic.data().currentSession || "";
        get("st-term").value = academic.data().currentTerm || "First Term";
      }
      const found = await getDoc(stampRef());
      if (found.exists()) {
        saved = found.data();
        image = saved.image || "";
        get("st-pos").value = saved.datePos || 50;
      }
      showDate();
    } catch (error) {
      // admin.js already shows a message when the school cannot be read
    }
  });
}

// ---------- REPORT CARD page ----------
function startCard(figure) {
  let loading = null;
  const holder = document.createElement("div");
  figure.insertBefore(holder, figure.querySelector("figcaption"));

  document.addEventListener("card-changed", async function () {
    const found = document.getElementById("term").value.match(/(First|Second|Third) Term\s+(\d{4}\/\d{4})/i);
    if (!loading) loading = getDoc(stampRef());
    try {
      const snapshot = await loading;
      if (!snapshot.exists() || !snapshot.data().image) return;
      const stamp = snapshot.data();
      const date = found ? (stamp.dates || {})[dateKey(found[2], found[1] + " Term")] : "";
      drawStamp(holder, stamp.image, date, stamp.datePos || 50, 72);
      figure.querySelectorAll("img[data-school-image]").forEach(function (old) { old.hidden = true; });
    } catch (error) {
      loading = null; // try again next time
    }
  });
}

const sessions = document.getElementById("view-sessions");
const figure = document.querySelector("article footer figure");
if (sessions) startAdmin(sessions);
if (figure) startCard(figure);
