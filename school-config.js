// =========================================================
// school-config.js - THE ONE PLACE TO CHANGE THE SCHOOL
// For a new school, edit ONLY the lines inside SCHOOL below.
// (Also change firebase-config.js to that school's own Firebase.)
// =========================================================
window.SCHOOL = {
  name: "New World International School",     // big name on every page
  shortName: "NWIS",                           // used in page titles
  addressLine1: "Nung Ukot Itam, Itu L.G.A",   // first line under the name
  addressLine2: "Akwa Ibom State",             // second line under the name
  logo: "NWISlogo.png",                            // the school logo file
  signature: "principal-signature.png",        // principal's signature picture ("" = none)
  stamp: "school-stamp.png",                   // school stamp picture ("" = none)
  // The heading on the report card depends on the student's Class.
  // JSS1-3 = junior, SS1-3 = senior, PRI 1-6 = primary, anything else = nursery.
  levelTitles: {
    junior: "Continuous Assessment Record for Junior Secondary Schools",
    senior: "Continuous Assessment Record for Senior Secondary Schools",
    primary: "Continuous Assessment Record for Primary Schools",
    nursery: "Continuous Assessment Record for Nursery Schools"
  },
  poweredBy: "Eskx Software",                  // small line at the bottom of the home page
  tagline: "Powering digital school experiences"
};

// ---------------------------------------------------------
// Do not change anything below this line.
// It puts the settings above onto the page.
// ---------------------------------------------------------
(function () {
  var s = window.SCHOOL;

  // Text: <h1 data-school="name"> becomes the school name
  document.querySelectorAll("[data-school]").forEach(function (element) {
    var value = s[element.getAttribute("data-school")];
    if (value !== undefined) element.textContent = value;
  });

  // Page title: <title data-school-title="{shortName} Login">
  var title = document.querySelector("title[data-school-title]");
  if (title) {
    document.title = title
      .getAttribute("data-school-title")
      .replace("{shortName}", s.shortName)
      .replace("{name}", s.name);
  }

  // Logo pictures
  document.querySelectorAll("img[data-school-logo]").forEach(function (image) {
    image.src = s.logo;
    image.alt = s.name + " logo";
  });

  // Signature and stamp pictures on the report card.
  // If the setting is empty, or the picture file is not uploaded, they stay hidden.
  document.querySelectorAll("img[data-school-image]").forEach(function (image) {
    var file = s[image.getAttribute("data-school-image")];
    image.hidden = true;
    if (!file) return;
    image.onload = function () { image.hidden = false; };
    image.src = file;
  });
})();
