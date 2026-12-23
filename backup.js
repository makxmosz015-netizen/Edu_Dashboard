// =========================================================
// backup.js - backup box on the admin page (Overview)
//   Full backup file : everything, used to put records back
//   Excel files      : students and staff, results, fees (to read)
// "Put back" only adds records that are MISSING. It never
// changes or replaces a record that is still in the school.
// =========================================================
import { db } from "./firebase-config.js";
import { collection, getDocs, doc, setDoc, Timestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const COLLECTIONS = [
  "users", "classes", "subjects", "sessions", "settings", "reportCards",
  "attendance", "childAttendance", "feeStructures", "fees", "announcements", "photos"
];

const section = document.getElementById("view-overview");

// ---------- read and convert ----------
// Firestore dates become {"__time": number} so they survive inside a file
function pack(value) {
  if (value && typeof value.toMillis === "function") return { __time: value.toMillis() };
  if (Array.isArray(value)) return value.map(pack);
  if (value && typeof value === "object") {
    const out = {};
    Object.keys(value).forEach(function (k) { out[k] = pack(value[k]); });
    return out;
  }
  return value;
}
function unpack(value) {
  if (Array.isArray(value)) return value.map(unpack);
  if (value && typeof value === "object") {
    if (typeof value.__time === "number") return Timestamp.fromMillis(value.__time);
    const out = {};
    Object.keys(value).forEach(function (k) { out[k] = unpack(value[k]); });
    return out;
  }
  return value;
}

async function read(name) {
  const found = await getDocs(collection(db, name));
  const records = {};
  found.forEach(function (item) { records[item.id] = pack(item.data()); });
  return records;
}

// ---------- save a file on the phone ----------
function today() {
  const d = new Date();
  const two = function (n) { return String(n).padStart(2, "0"); };
  return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate());
}
function download(name, text, type) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type: type }));
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
}
function csv(rows) {
  return "\ufeff" + rows.map(function (row) {
    return row.map(function (value) {
      let text = value === undefined || value === null ? "" : String(value);
      if (/^[=+\-@]/.test(text)) text = "'" + text; // stop Excel running it as a formula
      return '"' + text.replace(/"/g, '""') + '"';
    }).join(",");
  }).join("\r\n");
}

// ---------- the three Excel files ----------
const MAKE = {
  people: async function () {
    const users = Object.values(await read("users"));
    const rows = [["Role", "Name", "Student ID", "Class", "Gender", "Phone", "Guardian", "Guardian phone", "Active"]];
    users.sort(function (a, b) {
      return String(a.role + a.class + a.name).localeCompare(String(b.role + b.class + b.name));
    });
    users.forEach(function (u) {
      rows.push([u.role, u.name, u.studentId, u.class, u.gender, u.phone, u.guardianName, u.guardianPhone, u.active === false ? "No" : "Yes"]);
    });
    return rows;
  },
  results: async function () {
    const users = await read("users");
    const rows = [["Session", "Term", "Class", "Name", "Student ID", "Subject", "CA", "Exam", "Total", "Grade", "Position", "Published"]];
    Object.values(await read("reportCards")).forEach(function (card) {
      const info = card.info || {};
      const student = users[card.studentUid] || {};
      (card.subjects || []).forEach(function (s) {
        if (s.total === "" || s.total === undefined) return;
        rows.push([card.session, card.term, info.class, info.name, student.studentId, s.name,
          s.classWork, s.exam, s.total, s.grade, s.position, card.published ? "Yes" : "No"]);
      });
    });
    return rows;
  },
  fees: async function () {
    const rows = [["Name", "Student ID", "Class", "Owing now", "Blocked", "Receipt no", "Date", "Amount paid", "Method", "Session", "Term", "Balance after"]];
    Object.values(await read("fees")).forEach(function (f) {
      const start = [f.name, f.studentId, f.className, f.owing, f.blocked ? "Yes" : "No"];
      const payments = f.payments || [];
      if (!payments.length) rows.push(start);
      payments.forEach(function (p) {
        rows.push(start.concat([p.receiptNo, p.date, p.amount, p.method, p.session, p.term, p.balanceAfter]));
      });
    });
    return rows;
  }
};

// ---------- the box on the page ----------
function start() {
  const card = document.createElement("div");
  card.className = "card";
  card.innerHTML =
    '<h3>Backup</h3>' +
    '<p class="note">Save a copy at least once a week and at the end of every term. ' +
    'The files hold private school records, so keep them safe.</p>' +
    '<p style="display:flex;flex-wrap:wrap;gap:8px;margin:10px 0">' +
    '<button type="button" class="btn small" data-make="full">Full backup</button>' +
    '<button type="button" class="btn small ghost" data-make="people">People (Excel)</button>' +
    '<button type="button" class="btn small ghost" data-make="results">Results (Excel)</button>' +
    '<button type="button" class="btn small ghost" data-make="fees">Fees (Excel)</button>' +
    '</p>' +
    '<label for="backup-file">Put back deleted records from a full backup</label>' +
    '<input type="file" id="backup-file" accept=".json,application/json">' +
    '<p class="msg" id="backup-msg" role="status"></p>';
  section.appendChild(card);

  const message = card.querySelector("#backup-msg");
  const fileBox = card.querySelector("#backup-file");
  function say(text, ok) {
    message.textContent = text;
    message.className = "msg " + (ok ? "ok" : "err");
  }
  function busy(yes) {
    card.querySelectorAll("button, input").forEach(function (b) { b.disabled = yes; });
  }

  card.querySelectorAll("button[data-make]").forEach(function (button) {
    button.addEventListener("click", async function () {
      const kind = button.dataset.make;
      busy(true);
      say("Collecting records...", true);
      try {
        if (kind === "full") {
          const data = {};
          for (const name of COLLECTIONS) data[name] = await read(name);
          download("school-backup-" + today() + ".json",
            JSON.stringify({ school: db.app.options.projectId, made: today(), data: data }),
            "application/json");
        } else {
          download(kind + "-" + today() + ".csv", csv(await MAKE[kind]()), "text/csv");
        }
        say("Done. Look in your Downloads folder.", true);
      } catch (error) {
        say("Could not make the file. Check your internet and try again.", false);
      }
      busy(false);
    });
  });

  fileBox.addEventListener("change", async function () {
    const file = fileBox.files[0];
    fileBox.value = "";
    if (!file) return;
    busy(true);
    try {
      const backup = JSON.parse(await file.text());
      if (!backup.data) throw new Error("not a backup");
      if (backup.school !== db.app.options.projectId) {
        say("This backup belongs to another school. Nothing was changed.", false);
        busy(false);
        return;
      }

      say("Comparing with the school records...", true);
      const missing = [];
      for (const name of COLLECTIONS) {
        const now = await read(name);
        Object.keys(backup.data[name] || {}).forEach(function (id) {
          if (!Object.prototype.hasOwnProperty.call(now, id)) missing.push([name, id, backup.data[name][id]]);
        });
      }
      if (!missing.length) {
        say("Nothing is missing. Nothing was changed.", true);
      } else if (!confirm(missing.length + " record(s) in the backup of " + backup.made +
          " are not in the school now. Put them back? This includes anything you deleted on purpose.")) {
        say("Cancelled. Nothing was changed.", true);
      } else {
        let done = 0;
        const failed = {};
        for (const item of missing) {
          try {
            await setDoc(doc(db, item[0], item[1]), unpack(item[2]));
            done++;
          } catch (error) {
            failed[item[0]] = (failed[item[0]] || 0) + 1;
          }
        }
        const left = Object.keys(failed).map(function (k) { return k + " " + failed[k]; }).join(", ");
        say(done + " record(s) put back." + (left ? " Not allowed or failed: " + left + "." : " Reload the page."), !left);
      }
    } catch (error) {
      say("Could not read that backup. Nothing more was changed.", false);
    }
    busy(false);
  });
}

if (section) start();
