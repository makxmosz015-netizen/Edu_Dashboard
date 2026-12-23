// =========================================================
// entry.js - the "Quick entry" panel (for teachers, on a phone)
//
// The A4 report card is too wide to type on comfortably on a phone.
// This panel shows the same things as big, easy boxes. Every box
// copies what you type into the matching box on the card, then the
// card does the maths (script.js) and saving (card.js) as usual.
//
// Everything is wrapped in ( function () { ... } )() so its names
// cannot clash with the names in script.js.
// =========================================================
(function () {
  const body = document.getElementById("quick-body");
  const subjectList = document.getElementById("subject-list");
  const card = document.querySelector("article");

  // Remember which quick box belongs to which card box
  let subjectLinks = [];
  let ratingLinks = [];
  let infoLinks = [];
  let summary = null;

  // ---------- small helpers ----------

  // Put a value into a box on the card and tell the page it changed
  function send(cardBox, value) {
    cardBox.value = value;
    cardBox.dispatchEvent(new Event("input", { bubbles: true }));
    cardBox.dispatchEvent(new Event("change", { bubbles: true }));
  }

  // <fieldset><legend>Title</legend> ... </fieldset>
  function makeFieldset(title, extraClass) {
    const set = document.createElement("fieldset");
    if (extraClass) set.className = extraClass;

    const legend = document.createElement("legend");
    legend.textContent = title;
    set.appendChild(legend);
    return set;
  }

  // <label>Text <input></label>
  function makeLabel(text, control) {
    const label = document.createElement("label");
    label.append(text, control);
    return label;
  }

  function makeNumberBox(max) {
    const box = document.createElement("input");
    box.type = "number";
    box.setAttribute("inputmode", "decimal");
    box.min = 0;
    box.max = max;
    box.step = "any";
    return box;
  }

  // A quick box that mirrors one box on the card (text, date, select, textarea)
  function addMirrorField(set, id, text) {
    const cardBox = document.getElementById(id);
    let quickBox;

    if (cardBox.tagName === "SELECT") {
      quickBox = document.createElement("select");
      Array.from(cardBox.options).forEach(function (option) {
        quickBox.appendChild(new Option(option.text, option.value));
      });
    } else if (cardBox.tagName === "TEXTAREA") {
      quickBox = document.createElement("textarea");
      quickBox.rows = 3;
    } else {
      quickBox = document.createElement("input");
      quickBox.type = cardBox.type;
    }

    quickBox.addEventListener("input", function () {
      send(cardBox, quickBox.value);
    });

    set.appendChild(makeLabel(text, quickBox));
    infoLinks.push({ cardBox: cardBox, quickBox: quickBox });
  }

  // ---------- build the panel ----------

  function addSubjectBlock(row) {
    const inputs = row.querySelectorAll("input");
    const name = row.querySelector("th").textContent;
    const set = makeFieldset(name, "quick-subject");

    const workBox = makeNumberBox(30);
    const examBox = makeNumberBox(70);

    workBox.addEventListener("input", function () {
      send(inputs[0], workBox.value);
    });
    examBox.addEventListener("input", function () {
      send(inputs[1], examBox.value);
    });

    // When you leave a box, show the corrected value (e.g. 35 becomes 30)
    workBox.addEventListener("change", function () { refresh(true); });
    examBox.addEventListener("change", function () { refresh(true); });

    const pair = document.createElement("p");
    pair.className = "quick-pair";
    pair.append(
      makeLabel("Class Work (out of 30)", workBox),
      makeLabel("Exam (out of 70)", examBox)
    );

    const result = document.createElement("output");

    set.append(pair, result);
    body.appendChild(set);
    subjectLinks.push({ row: row, workBox: workBox, examBox: examBox, result: result });
  }

  function addRatingGroup(title, table) {
    const set = makeFieldset(title, "quick-grid");

    table.querySelectorAll("tbody tr").forEach(function (row) {
      const radios = Array.from(row.querySelectorAll('input[type="radio"]'));

      const select = document.createElement("select");
      select.appendChild(new Option("-", ""));
      ["A", "B", "C", "D", "E"].forEach(function (grade) {
        select.appendChild(new Option(grade, grade));
      });

      select.addEventListener("change", function () {
        radios.forEach(function (radio) {
          radio.checked = radio.value === select.value;
        });
      });

      set.appendChild(makeLabel(row.querySelector("th").textContent, select));
      ratingLinks.push({ radios: radios, select: select });
    });

    body.appendChild(set);
  }

  function build() {
    body.replaceChildren();
    subjectLinks = [];
    ratingLinks = [];
    infoLinks = [];

    // Average + Pass/Fail line at the top
    summary = document.createElement("p");
    summary.id = "quick-summary";
    summary.setAttribute("role", "status");
    body.appendChild(summary);

    // Student details
    const details = makeFieldset("Student details");
    addMirrorField(details, "sex", "Sex");
    addMirrorField(details, "next-term", "Next term begins");
    addMirrorField(details, "date", "Date");
    body.appendChild(details);

    // One block per subject
    subjectList.querySelectorAll("tr").forEach(addSubjectBlock);

    // Behaviour and activity ratings (A to E)
    const tables = document.querySelectorAll("aside section:nth-child(-n+2) table");
    if (tables[0]) addRatingGroup("Behaviour (Affective Domain)", tables[0]);
    if (tables[1]) addRatingGroup("Activities (Psychomotor Domain)", tables[1]);

    // Remarks
    const remarks = makeFieldset("Remarks");
    addMirrorField(remarks, "teacher-remarks", "Class Teacher's Remarks");
    addMirrorField(remarks, "principal-comments", "Principal's Comments");
    body.appendChild(remarks);

    refresh(true);
  }

  // ---------- keep the panel in step with the card ----------
  // force = true also updates the box you are currently typing in
  function refresh(force) {
    const active = force === true ? null : document.activeElement;

    subjectLinks.forEach(function (link) {
      const inputs = link.row.querySelectorAll("input");

      if (link.workBox !== active) link.workBox.value = inputs[0].value;
      if (link.examBox !== active) link.examBox.value = inputs[1].value;

      if (inputs[2].value === "") {
        link.result.value = "Total: not entered yet";
      } else {
        let text =
          "Total " + inputs[2].value +
          " | Grade " + inputs[5].value +
          " | " + inputs[7].value;
        if (inputs[6].value) text += " | Position " + inputs[6].value;
        link.result.value = text;
      }
    });

    ratingLinks.forEach(function (link) {
      if (link.select === active) return;
      const checked = link.radios.find(function (radio) {
        return radio.checked;
      });
      link.select.value = checked ? checked.value : "";
    });

    infoLinks.forEach(function (link) {
      if (link.quickBox !== active) link.quickBox.value = link.cardBox.value;
    });

    const average = document.getElementById("student-average").value;
    const decision = document.querySelector('input[name="decision"]:checked');

    if (average) {
      summary.textContent =
        "Average: " + average +
        (decision ? " | " + (decision.value === "pass" ? "PASS" : "FAIL") : "");
    } else {
      summary.textContent = "Type the scores below. Totals and grades appear by themselves.";
    }
  }

  // Anything typed on the card itself also updates the panel
  card.addEventListener("input", function () { refresh(); });
  card.addEventListener("change", function () { refresh(); });

  // card.js and script.js say "card-changed" after loading a card or
  // adding / deleting a subject, so the panel is rebuilt
  document.addEventListener("card-changed", build);

  build();
})();
// =========================================================
// CSV entry: type or paste all of one student's scores at once
// One subject per line:  Subject, CA, Exam
// =========================================================
(function () {
  const panel = document.getElementById("quick-entry");
  const list = document.getElementById("subject-list");
  if (!panel || !list) return;

  const box = document.createElement("fieldset");
  box.innerHTML =
    '<legend>Enter all scores at once (CSV)</legend>' +
    '<p>One subject per line: <b>Subject, CA, Exam</b></p>' +
    '<textarea id="csv-text" rows="10" style="width:100%;box-sizing:border-box;font-size:16px" ' +
    'placeholder="Mathematics, 25, 60&#10;English Language, 22, 55"></textarea>' +
    '<p><button type="button" id="csv-names">List the subjects</button> ' +
    '<button type="button" id="csv-add">Add these scores</button></p>' +
    '<label>Or choose a CSV file <input type="file" id="csv-file" accept=".csv,.txt,text/csv"></label>' +
    '<p id="csv-result" role="status" style="white-space:pre-line;font-weight:bold"></p>';
  panel.insertBefore(box, document.getElementById("quick-body"));

  box.querySelectorAll("button").forEach(function (b) {
    b.style.cssText = "width:100%;margin-bottom:8px;padding:12px;border:0;background:#14532d;color:#fff;font-size:16px;font-weight:bold";
  });

  const text = box.querySelector("#csv-text");
  const result = box.querySelector("#csv-result");

  // Short names a teacher may type
  const SHORT = {
    maths: "mathematics", math: "mathematics", english: "englishlanguage",
    furthermaths: "furthermath", agric: "agricscience", govt: "government",
    civic: "civicedu", civiceducation: "civicedu", literature: "litinenglish",
    accounting: "financialacc", td: "technicaldrawing"
  };
  const plain = function (s) { return s.toLowerCase().replace(/[^a-z0-9]/g, ""); };
  const rows = function () { return Array.from(list.querySelectorAll("tr")); };
  const nameOf = function (row) { return row.querySelector("th").textContent; };

  function findRow(name) {
    let key = plain(name);
    if (!key) return null;
    let found = rows().find(function (r) { return plain(nameOf(r)) === key; });
    if (found) return found;
    key = SHORT[key] || key;
    found = rows().find(function (r) { return plain(nameOf(r)) === key; });
    if (found) return found;
    // the start of a name, only if just one subject starts that way
    const close = rows().filter(function (r) { return plain(nameOf(r)).indexOf(key) === 0; });
    return close.length === 1 ? close[0] : null;
  }

  box.querySelector("#csv-names").addEventListener("click", function () {
    if (text.value.trim() && !confirm("Replace what is in the box?")) return;
    text.value = rows().map(function (row) {
      const inputs = row.querySelectorAll("input");
      return nameOf(row) + ", " + inputs[0].value + ", " + inputs[1].value;
    }).join("\n");
  });

  box.querySelector("#csv-file").addEventListener("change", function () {
    const file = this.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      text.value = String(reader.result).trim();
      result.textContent = "File loaded. Check it, then tap Add these scores.";
    };
    reader.readAsText(file);
    this.value = "";
  });

  box.querySelector("#csv-add").addEventListener("click", function () {
    let done = 0;
    const problems = [];
    const seen = [];

    text.value.split(/\r?\n/).forEach(function (line, i) {
      const parts = line.split(/[,;\t]/).map(function (p) {
        return p.replace(/"/g, "").trim();
      });
      // Excel may add empty columns at the end
      while (parts.length > 3 && parts[parts.length - 1] === "") parts.pop();
      if (parts.join("") === "") return;                 // empty line
      if (plain(parts[0]).indexOf("subject") === 0) return; // heading line

      const where = "Line " + (i + 1) + " (" + (parts[0] || "no name") + "): ";
      if (parts.length !== 3) { problems.push(where + "write Subject, CA, Exam"); return; }

      const ca = parts[1], exam = parts[2];
      if (ca === "" && exam === "") return;              // subject not taken

      const bad = function (v, max) { return v !== "" && !(Number(v) >= 0 && Number(v) <= max); };
      if (bad(ca, 30)) { problems.push(where + "CA must be 0 to 30"); return; }
      if (bad(exam, 70)) { problems.push(where + "Exam must be 0 to 70"); return; }

      const row = findRow(parts[0]);
      if (!row) { problems.push(where + "subject not on this card"); return; }
      if (seen.indexOf(row) >= 0) { problems.push(where + "subject typed twice, first one kept"); return; }
      seen.push(row);

      const inputs = row.querySelectorAll("input");
      [ca, exam].forEach(function (value, n) {
        if (value === "") return;
        inputs[n].value = Number(value);
        inputs[n].dispatchEvent(new Event("input", { bubbles: true }));
      });
      done++;
    });

    result.textContent =
      done + " subject(s) added." +
      (done ? " Check them, then tap Save report card." : "") +
      (problems.length ? "\nNot added:\n" + problems.join("\n") : "");
  });
})();