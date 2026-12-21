// =========================================================
// school-config.js - BRAND, SCHOOLS and the automatic switch
//
//  * BRAND   = your company (shown on the home page).
//  * SCHOOLS = one entry per school. Each school has its OWN Firebase,
//              so the data of one school never mixes with another.
//              The owner tool (owner-tool.html) writes the entry for you.
//  * When a school types its PIN on the home page, the site remembers
//    the school code and every page then shows THAT school's name and logo
//    and uses THAT school's database.
//
// To add a school: paste the entry the owner tool gives you just above the
// line "ADD NEW SCHOOLS ABOVE THIS LINE" (keep the comma at its end).
// =========================================================
(function () {
  // ---------- Your brand (home page) ----------
  var BRAND = {
    name: "Eskx Software",
    portalName: "School Portals",
    tagline: "Powering digital school experiences",
    logo: "eskx-logo.svg", // replace this file with your own logo (same name), or change the name here
    supportWhatsapp: "https://wa.me/2348167848232?text=Hello!%20Thanks%20for%20contacting%20us.%20Please%20let%20us%20know%20how%20we%20can%20assist%20you.%F0%9F%91%8D"
  };

  // ---------- Settings every school gets (a school entry can override them) ----------
  var DEFAULTS = {
    signature: "",
    stamp: "",
    levelTitles: {
      junior: "Continuous Assessment Record for Junior Secondary Schools",
      senior: "Continuous Assessment Record for Senior Secondary Schools",
      primary: "Continuous Assessment Record for Primary Schools",
      nursery: "Continuous Assessment Record for Nursery Schools"
    },
    supportWhatsapp: BRAND.supportWhatsapp,
    poweredBy: BRAND.name,
    tagline: BRAND.tagline
  };

  // ---------- The schools ----------
  var SCHOOLS = {
    "nwis": {
      name: "New World International School",
      shortName: "NWIS",
      addressLine1: "Nung Ukot Itam, Itu L.G.A",
      addressLine2: "Akwa Ibom State",
      logo: "NWISlogo.png",
      signature: "principal-signature.png",
      stamp: "school-stamp.png",
      studentEmailDomain: "students.nwis.school",
      firebase: {
        apiKey: "AIzaSyC1snNPhdqyAGYc5DmcLCXbkMwKy_uldYA",
        authDomain: "school-results-7f5f1.firebaseapp.com",
        projectId: "school-results-7f5f1",
        storageBucket: "school-results-7f5f1.firebasestorage.app",
        messagingSenderId: "327579584222",
        appId: "1:327579584222:web:878fe1cc6aa022574c244f"
      }
    },

    "bfs": {
      "name": "Bright Future Schools",
      "shortName": "BFS",
      "addressLine1": "7 iwok close, Ekit itam 2",
      "addressLine2": "Akwa Ibom State",
      "logo": "BFSlogo.png",
      "studentEmailDomain": "students.bfs.school",
      "firebase": {
        "apiKey": "AIzaSyBg0ZjuzGzqs-DZC7bRkIFLopxkDT7lL0g",
        "authDomain": "bfss-477b8.firebaseapp.com",
        "projectId": "bfss-477b8",
        "storageBucket": "bfss-477b8.firebasestorage.app",
        "messagingSenderId": "196515700267",
        "appId": "1:196515700267:web:76d2e2e57ac081c1fb146e"
      }
    },

    // ===== ADD NEW SCHOOLS ABOVE THIS LINE =====
  };

  // ---------------------------------------------------------
  // Do not change anything below this line.
  // ---------------------------------------------------------
  var isHome = document.documentElement.hasAttribute("data-home");

  var code = "";
  try { code = (localStorage.getItem("school-code") || "").toLowerCase(); } catch (error) { /* ignore */ }
  if (!SCHOOLS[code]) code = "";

  var school;
  if (isHome) {
    // Home page: only your brand. No school yet (the PIN has not been typed).
    school = {
      name: BRAND.portalName,
      shortName: "Eskx",
      addressLine1: "by " + BRAND.name,
      addressLine2: "",
      logo: BRAND.logo
    };
  } else {
    school = SCHOOLS[code] || {};
  }

  var merged = {};
  Object.keys(DEFAULTS).forEach(function (key) { merged[key] = DEFAULTS[key]; });
  Object.keys(school).forEach(function (key) { merged[key] = school[key]; });

  window.BRAND = BRAND;
  window.SCHOOLS = SCHOOLS;
  window.SCHOOL_CODE = code; // the school this browser is using ("" = none yet)
  window.SCHOOL = merged;

  var s = merged;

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
      .replace("{shortName}", s.shortName || "")
      .replace("{name}", s.name || "")
      .trim();
  }

  // Logo pictures
  document.querySelectorAll("img[data-school-logo]").forEach(function (image) {
    if (!s.logo) { image.hidden = true; return; }
    image.src = s.logo;
    image.alt = (s.name || "School") + " logo";
  });

  // Links: <a data-school-link="supportWhatsapp"> gets its address from the settings.
  document.querySelectorAll("a[data-school-link]").forEach(function (link) {
    var url = s[link.getAttribute("data-school-link")];
    if (url) { link.href = url; } else { link.hidden = true; }
  });

  // Signature and stamp pictures on the report card (hidden if not uploaded).
  document.querySelectorAll("img[data-school-image]").forEach(function (image) {
    var file = s[image.getAttribute("data-school-image")];
    image.hidden = true;
    if (!file) return;
    image.onload = function () { image.hidden = false; };
    image.src = file;
  });

  // ---------- Faint logo behind the page and the report card ----------
  // Takes the logo, turns its white background see-through, and gives it to
  // watermark.css as --wm-logo (one logo) and --wm-tile (a repeating pattern).
  // Works for any school's logo automatically.
  if (s.logo && !isHome) { // not on the home page (that is your brand, not a school)
    var picture = new Image();
    picture.onload = function () {
      var root = document.documentElement;
      try {
        var size = 500;
        var canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        var ctx = canvas.getContext("2d");
        var scale = Math.min(size / picture.width, size / picture.height);
        var w = picture.width * scale;
        var h = picture.height * scale;
        ctx.drawImage(picture, (size - w) / 2, (size - h) / 2, w, h);
        var image = ctx.getImageData(0, 0, size, size);
        var px = image.data;
        for (var i = 0; i < px.length; i += 4) {
          var a0 = px[i + 3];
          if (!a0) continue;
          var m = Math.min(px[i], px[i + 1], px[i + 2]);
          var wa = Math.min(255, (255 - m) * 1.6);
          if (wa < 1) { px[i + 3] = 0; continue; }
          for (var c = 0; c < 3; c++) {
            px[i + c] = Math.max(0, Math.min(255, 255 - (255 - px[i + c]) * 255 / wa));
          }
          px[i + 3] = a0 * wa / 255;
        }
        ctx.putImageData(image, 0, 0);
        root.style.setProperty("--wm-logo", 'url("' + canvas.toDataURL("image/png") + '")');

        // A repeating pattern tile: two tilted logos, one in each corner-to-corner
        // position, so repeating the tile covers the whole page like a stamp pattern.
        var tile = document.createElement("canvas");
        tile.width = 600;
        tile.height = 600;
        var tctx = tile.getContext("2d");
        [[150, 150], [450, 450]].forEach(function (spot) {
          tctx.save();
          tctx.translate(spot[0], spot[1]);
          tctx.rotate(-20 * Math.PI / 180);
          tctx.drawImage(canvas, -115, -115, 230, 230);
          tctx.restore();
        });
        root.style.setProperty("--wm-tile", 'url("' + tile.toDataURL("image/png") + '")');
      } catch (error) {
        root.style.setProperty("--wm-logo", 'url("' + s.logo + '")'); // fallback: the plain logo
        root.style.setProperty("--wm-tile", 'url("' + s.logo + '")');
      }
    };
    picture.src = s.logo;
  }
})();