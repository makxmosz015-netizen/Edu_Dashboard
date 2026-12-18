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
 
