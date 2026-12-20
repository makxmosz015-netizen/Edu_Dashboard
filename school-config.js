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
  // Help / feedback link shown on the home page (your WhatsApp). "" hides it.
  supportWhatsapp: "https://wa.me/2348167848232?text=Hello!%20Thanks%20for%20contacting%20us.%20Please%20let%20us%20know%20how%20we%20can%20assist%20you.%F0%9F%91%8D",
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

  // Links: <a data-school-link="supportWhatsapp"> gets its address from the settings.
  // If the setting is empty the link is hidden.
  document.querySelectorAll("a[data-school-link]").forEach(function (link) {
    var url = s[link.getAttribute("data-school-link")];
    if (url) { link.href = url; } else { link.hidden = true; }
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
