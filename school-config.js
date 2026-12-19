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
})();
