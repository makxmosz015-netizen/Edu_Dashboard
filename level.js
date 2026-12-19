// =========================================================
// level.js - changes the report card heading to match the Class
//   JSS 1-3  -> Junior Secondary     SS 1-3  -> Senior Secondary
//   PRI 1-6  -> Primary              anything else -> Nursery
// =========================================================
(function () {
  var heading = document.getElementById("level-title");
  var classBox = document.getElementById("class");
  if (!heading || !classBox) return;

  var defaults = {
    junior: "Continuous Assessment Record for Junior Secondary Schools",
    senior: "Continuous Assessment Record for Senior Secondary Schools",
    primary: "Continuous Assessment Record for Primary Schools",
    nursery: "Continuous Assessment Record for Nursery Schools"
  };

  // Work out the level from what was typed in Class, e.g. "SS 2A", "jss1", "Pri.4", "Basic 5"
  function levelOf(className) {
    var text = className.toUpperCase().replace(/[^A-Z0-9]/g, ""); // "SS 2A" -> "SS2A"
    if (text === "") return "none"; // nothing typed yet: show the plain heading

    // JSS / JS / JUNIOR  (but not "JUNIORKG"-type names, which are rare)
    if (/^(JSS|JS|JUNIOR)/.test(text)) return "junior";

    // SS / SSS / SENIOR
    if (/^(SSS|SS|SENIOR)/.test(text)) return "senior";

    // PRI, PRIMARY, P1..P6
    if (/^(PRI|PRIMARY|P[1-6]($|[A-Z]))/.test(text)) return "primary";

    // BASIC 1-6 = primary, BASIC 7-9 = junior secondary
    var basic = text.match(/^BASIC([0-9])/);
    if (basic) return Number(basic[1]) >= 7 ? "junior" : "primary";

    // Everything else (Nursery 1, KG, Creche, Pre-Nursery ...)
    return "nursery";
  }


  // ---------- Which SUBJECT LIST fits this class? (see subject-lists.js) ----------
  function subjectKeyOf(className) {
    var level = levelOf(className);
    if (level === "none") return null;
    if (level !== "primary") return level; // junior, senior or nursery

    // Primary 1-3 and Primary 4-6 have different lists
    var text = className.toUpperCase().replace(/[^A-Z0-9]/g, "");
    var digit = text.match(/([0-9])/);
    return digit && Number(digit[1]) >= 4 ? "primaryUpper" : "primaryLower";
  }

  // Replace the subjects on the card with this class's list.
  // Scores already typed are kept, even for subjects that are not on the list.
  function loadSubjectsForClass() {
    var lists = window.SUBJECT_LISTS;
    var tools = window.reportCard;
    var key = subjectKeyOf(classBox.value);
    if (!lists || !tools || !key || !lists[key]) return false;

    // 1. remember what is on the card now
    var old = {};
    tools.subjectList.querySelectorAll("tr").forEach(function (row) {
      var values = [];
      row.querySelectorAll("input").forEach(function (input) { values.push(input.value); });
      old[row.querySelector("th").textContent] = values;
    });

    // 2. start fresh with the class list
    tools.subjectList.innerHTML = "";
    var names = lists[key].slice();
    Object.keys(old).forEach(function (name) {
      var hasScores = old[name].slice(0, 2).some(function (v) { return v !== ""; });
      if (hasScores && names.indexOf(name) === -1) names.push(name);
    });
    names.forEach(function (name) { tools.addSubject(name); });

    // 3. put the old scores back
    tools.subjectList.querySelectorAll("tr").forEach(function (row) {
      var values = old[row.querySelector("th").textContent];
      if (!values) return;
      row.querySelectorAll("input").forEach(function (input, index) {
        if (values[index] !== undefined) input.value = values[index];
      });
    });

    tools.calculateTotals();
    document.dispatchEvent(new Event("card-changed"));
    return true;
  }

  function update() {
    var titles = (window.SCHOOL && window.SCHOOL.levelTitles) || defaults;
    var level = levelOf(classBox.value);
    heading.textContent = level === "none"
      ? "Continuous Assessment Record"
      : (titles[level] || defaults[level]);
  }

  classBox.addEventListener("input", update);
  classBox.addEventListener("change", update);
  document.addEventListener("card-changed", update); // after a saved card loads
  update();

  window.levelOf = levelOf; // handy for testing
  window.subjectKeyOf = subjectKeyOf;
  window.loadSubjectsForClass = loadSubjectsForClass;
})();
