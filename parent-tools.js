// Small helpers for parent accounts.
import { db } from "./firebase-config.js";
import { feeKey } from "./fee-tools.js";
import { doc, writeBatch } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// "0816 784 8232" and "+2348167848232" become "2348167848232"
export function phoneDigits(text) {
  let n = String(text || "").replace(/\D/g, "");
  if (n.length === 11 && n.startsWith("0")) n = "234" + n.slice(1);
  return n;
}

// Parents have no own attendance record to read in the class register
// (it holds the whole class), so each child gets a copy of just their marks:
//   childAttendance / studentKey_classId
export async function copyMarks(classId, className, entries) {
  // entries: [{ uid, data, marks: { "2026-12-22": { am, pm, session, term } } }]
  for (let start = 0; start < entries.length; start += 400) {
    const batch = writeBatch(db);
    entries.slice(start, start + 400).forEach(function (e) {
      const key = feeKey(e.uid, e.data);
      batch.set(doc(db, "childAttendance", key + "_" + classId),
        { studentKey: key, classId: classId, className: className, marks: e.marks }, { merge: true });
    });
    await batch.commit();
  }
}
