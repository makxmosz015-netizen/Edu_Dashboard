// Small helpers shared by the register and the report card.

// "JSS 1", "jss1" and "Jss 1" are the same class
export function classKey(name) {
  return String(name || "").toLowerCase().replace(/\s+/g, "");
}

// The Student ID stays the same after a password reset (the account id does not)
export function studentKey(uid, data) {
  return String((data && data.studentId) || uid).trim().toLowerCase();
}

// How many registers the student was on, and how many times present
export function countAttendance(records, key) {
  let opened = 0;
  let present = 0;
  records.forEach(function (record) {
    ["am", "pm"].forEach(function (half) {
      const marks = record[half];
      if (!marks || marks[key] === undefined) return;
      opened += 1;
      if (marks[key] === true) present += 1;
    });
  });
  return { opened: opened, present: present };
}
