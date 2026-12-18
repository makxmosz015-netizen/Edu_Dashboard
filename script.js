// =========================================================
// NWIS Terminal Report - script.js
// 1. Settings you can change
// 2. Grab parts of the page
// 3. Score cells -> input boxes
// 4. Rating cells -> A-E radio buttons
// 5. Automatic calculations
// 6. Add / delete subjects
// =========================================================

// ---------- 1. SETTINGS YOU CAN CHANGE ----------

// Grade scale: checked from top to bottom. "min" = lowest mark for that grade.
const GRADE_SCALE = [
  { min: 80, grade: "A", remark: "Excellent" },
  { min: 60, grade: "B", remark: "Very Good" },
  { min: 50, grade: "C", remark: "Good" },
  { min: 40, grade: "D", remark: "Fair" },
  { min: 0,  grade: "E", remark: "Poor" }
];

// Student passes if their average is at least this number
const PASS_MARK = 40;

// ---------- 2. Grab the parts of the page we need ----------
const subjectList = document.getElementById("subject-list");
const addForm = document.getElementById("add-subject-form");
const newSubjectInput = document.getElementById("new-subject");
const studentAverage = document.getElementById("student-average");
const passRadio = document.getElementById("pass");
const failRadio = document.getElementById("fail");

// Marks the student averages can't be edited by hand
studentAverage.readOnly = true;

// ---------- 3. Score cells -> input boxes ----------
const cellLabels = [
  "Class Work",          // 0
  "Exam",                // 1
  "Total Score",         // 2  (automatic)
  "Class Average",       // 3
  "T Score",             // 4
  "Grade",               // 5  (automatic)
  "Position",            // 6
  "Remarks",             // 7  (automatic, but you can edit it)
  "Teacher's Signature"  // 8
];

function makeScoreInputs(row) {
  const subjectName = row.querySelector("th").textContent;
  const cells = row.querySelectorAll("td");

  cells.forEach(function (cell, index) {
    if (index >= cellLabels.length) return;
    if (cell.querySelector("input")) return;

    const input = document.createElement("input");

    if (index <= 4) {
      input.type = "number";
      input.min = 0;
      input.step = "any";
      if (index === 0) input.max = 30;  // Class Work is out of 30
      if (index === 1) input.max = 70;  // Exam is out of 70
      if (index === 2) input.max = 100; // Total is out of 100
    } else {
      input.type = "text";
    }

    // Total, Class Average, T Score, Grade and Position are worked out by the
    // computer (Class Average, T Score and Position come from the teacher
    // page > Class results), so nobody types them by hand.
    if ([2, 3, 4, 5, 6].includes(index)) input.readOnly = true;

    input.setAttribute("aria-label", subjectName + " " + cellLabels[index]);
    cell.appendChild(input);
  });
}

// ---------- 4. Rating cells -> A-E radio buttons ----------
function makeRatingRadios(table) {
  const grades = ["A", "B", "C", "D", "E"];

  table.querySelectorAll("tbody tr").forEach(function (row) {
    const behaviour = row.querySelector("th").textContent.trim();

    row.querySelectorAll("td").forEach(function (cell, index) {
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = behaviour;
      radio.value = grades[index];
      radio.setAttribute("aria-label", behaviour + " " + grades[index]);
      cell.appendChild(radio);
    });
  });
}

document
  .querySelectorAll("aside section:nth-child(-n+2) table")
  .forEach(makeRatingRadios);

// ---------- 5. AUTOMATIC CALCULATIONS ----------

// Round to 1 decimal place (74.256 -> 74.3)
function round1(number) {
  return Math.round(number * 10) / 10;
}

// Find the grade + remark for a total score
function getGrade(total) {
  for (const level of GRADE_SCALE) {
    if (total >= level.min) return level;
  }
  return GRADE_SCALE[GRADE_SCALE.length - 1];
}

// Work out Total, Grade and Remarks for ONE subject row
function calculateRow(row) {
  const inputs = row.querySelectorAll("input");
  const classWork = inputs[0];
  const exam = inputs[1];
  const total = inputs[2];
  const grade = inputs[5];
  const remarks = inputs[7];

  // Stop scores going above the limit or below 0
  [classWork, exam].forEach(function (box) {
    if (box.value === "") return;
    if (Number(box.value) > Number(box.max)) box.value = box.max;
    if (Number(box.value) < 0) box.value = 0;
  });

  // Both boxes empty -> clear the automatic cells
  if (classWork.value === "" && exam.value === "") {
    total.value = "";
    grade.value = "";
    remarks.value = "";
    return;
  }

  const sum = Number(classWork.value) + Number(exam.value);
  const result = getGrade(sum);

  total.value = round1(sum);
  grade.value = result.grade;
  remarks.value = result.remark;
}

// Work out the TOTAL row, student's average and Pass/Fail
function calculateTotals() {
  let sumClassWork = 0;
  let sumExam = 0;
  let sumTotal = 0;
  let count = 0; // how many subjects have scores

  subjectList.querySelectorAll("tr").forEach(function (row) {
    const inputs = row.querySelectorAll("input");
    if (inputs[2].value === "") return; // no scores yet, skip

    sumClassWork += Number(inputs[0].value);
    sumExam += Number(inputs[1].value);
    sumTotal += Number(inputs[2].value);
    count++;
  });

  // Gold TOTAL row at the bottom of the table
  const totalCells = document.querySelectorAll("tfoot td");
  totalCells[0].textContent = count ? round1(sumClassWork) : "";
  totalCells[1].textContent = count ? round1(sumExam) : "";
  totalCells[2].textContent = count ? round1(sumTotal) : "";

  // No scores at all -> clear average and decision
  if (count === 0) {
    studentAverage.value = "";
    passRadio.checked = false;
    failRadio.checked = false;
    return;
  }

  const average = round1(sumTotal / count);
  studentAverage.value = average;

  if (average >= PASS_MARK) {
    passRadio.checked = true;
  } else {
    failRadio.checked = true;
  }
}

// Whenever someone types in the score table, recalculate
subjectList.addEventListener("input", function (event) {
  if (event.target.tagName !== "INPUT") return;
  calculateRow(event.target.closest("tr"));
  calculateTotals();
});

// ---------- 6. Add / delete subjects ----------
function addDeleteButton(row) {
  const cell = document.createElement("td");
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Delete";
  button.className = "delete-btn";
  cell.appendChild(button);
  row.appendChild(cell);
}

function addSubject(name) {
  const row = document.createElement("tr");

  const heading = document.createElement("th");
  heading.scope = "row";
  heading.textContent = name;
  row.appendChild(heading);

  for (let i = 0; i < 9; i++) {
    row.appendChild(document.createElement("td"));
  }

  subjectList.appendChild(row);
  makeScoreInputs(row);
  addDeleteButton(row);
}

// When the page loads: prepare every existing subject row
subjectList.querySelectorAll("tr").forEach(function (row) {
  makeScoreInputs(row);
  addDeleteButton(row);
});

calculateTotals();

// Share these helpers so card.js can load and save report cards
window.reportCard = {
  subjectList: subjectList,
  addSubject: addSubject,
  calculateRow: calculateRow,
  calculateTotals: calculateTotals
};

// "Add Subject" button
addForm.addEventListener("submit", function (event) {
  event.preventDefault();
  const name = newSubjectInput.value.trim();
  if (name === "") return;
  addSubject(name);
  newSubjectInput.value = "";
  document.dispatchEvent(new Event("card-changed")); // refresh Quick entry
});

// "Delete" buttons
subjectList.addEventListener("click", function (event) {
  if (event.target.classList.contains("delete-btn")) {
    if (confirm("Delete this subject?")) {
      event.target.closest("tr").remove();
      calculateTotals(); // totals change when a subject is removed
      document.dispatchEvent(new Event("card-changed")); // refresh Quick entry
    }
  }
});
