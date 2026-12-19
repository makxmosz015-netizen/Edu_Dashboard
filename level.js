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
})();
