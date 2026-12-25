// =========================================================
// theme.js - light / dark mode for every page.
// The button is on the home page; the choice applies everywhere.
// Starts with the phone's own setting, then remembers the
// visitor's choice on that phone.
// =========================================================
(function () {
  if (window.themeLoaded) return;
  window.themeLoaded = true;
  const root = document.documentElement;
  let saved = null;
  try { saved = localStorage.getItem("theme"); } catch (e) {}
  let dark = saved ? saved === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
  root.classList.toggle("dark", dark);

  const style = document.createElement("style");
  style.textContent = `
    #theme-btn { position: fixed; top: 12px; right: 12px; z-index: 10; display: flex;
      align-items: center; gap: 6px; padding: 9px 14px; border: 2px solid #14532d;
      border-radius: 999px; background: #fff; color: #14532d; font: bold 13px Arial, sans-serif;
      cursor: pointer; }

    /* screen only: printing and PDFs stay as before */
    @media screen {
    html.dark { color-scheme: dark; }
    html.dark body { background: #0e1711; color: #e6efe6; --ink: #e6efe6; }
    html.dark body::before { opacity: 0.07; }
    html.dark :is(h1, h2, h3, h4, label, legend, summary, dialog a.help, a.link, header a, footer a,
      footer p:first-child, .msg, #status, .stat b, .pill):not(article:not(#bulk-output) *, .idc, .idc *) { color: #8fd6a5; }
    html.dark :is(p.note, .note, header p, main p, dialog p, footer, footer p:last-child, small, .show,
      .empty, .groupname, .stat span, .centre span, .bar small, .item .main span, #count, #term,
      fieldset label, .check, .person .top):not(article:not(#bulk-output) *, .idc, .idc *, li a small) { color: #b5c7b8; }
    html.dark :is(section, main > .card, .card:has(h3), .stat, dialog, nav#menu, body:has(#open-login) main,
      body:has(#login-button) main, main:has(#summary)):not(article:not(#bulk-output) *, .idc, .idc *, article section) {
      background: #172419; border-color: #3f8f5c; color: #e6efe6; }
    html.dark :is(main section, dialog):not(article:not(#bulk-output) *, .idc, .idc *) { border-top-color: #f5c518; }
    html.dark :is(input, select, textarea):not(article:not(#bulk-output) *, .idc, .idc *, [type="checkbox"], [type="radio"]) {
      background: #0e1711; color: #e6efe6; border-color: #3f8f5c; }
    html.dark :is(main a, dialog button, dialog a.button)#login-link,
    html.dark dialog :is(button, a.button) { background: #1f7a44; color: #fff; }
    html.dark main a#login-link:hover { background: #248c4f; }
    html.dark :is(aside a, #theme-btn, dialog button.quiet, nav#menu a, .btn.ghost) {
      background: #172419; color: #8fd6a5; border-color: #3f8f5c; }
    html.dark nav#menu a.active { background: #1f7a44; color: #fff; }
    html.dark :is(.msg.err, .owing, .card small.owing, #message, #add-message, #manage-message,
      #class-message, #bulk-message, #reset-message, #pw-message, dialog .message) { color: #ff9b93; }
    html.dark :is(.msg.ok, dialog .message.good) { color: #8fd6a5; }
    html.dark :is(.pill, .track, pre, #check li, main:has(#summary) li) { background: #22332a; color: #e6efe6; }
    html.dark .fill:not(.track) { background: #3fae6a; }
    html.dark .alert, html.dark #role-note { background: #33290f; color: #ffe2a3; }
    html.dark .plot text { fill: #b5c7b8; }
    html.dark :is(.item, .line, .card, li label, td, th):not(article:not(#bulk-output) *, .idc, .idc *) { border-color: #2c4636; }
    html.dark .activity strong, html.dark main strong[style] { color: #8fd6a5 !important; }
    html.dark label[style] { color: #e6efe6 !important; }
    html.dark article:not(#bulk-output) { color: #111; color-scheme: light; }
    html.dark section a[style], html.dark #loading { color: #8fd6a5 !important; }
    html.dark #quick-entry { background: #172419; border-color: #3f8f5c; color: #e6efe6; }
    html.dark #quick-summary { background: #33290f; color: #ffe2a3; }
    html.dark #quick-entry :is(legend, label, output) { color: #8fd6a5; }
    html.dark #quick-entry fieldset { border-color: #2c4636; }
    html.dark #quick-entry fieldset p:not(.quick-pair) { color: #b5c7b8 !important; }
    /* ---------- glowing buttons ---------- */
    html.dark :where(button, .btn, .pick, a.button, a#login-link):not(article:not(#bulk-output) *) {
      background: #2ee66b !important; color: #04200d !important; border: 1px solid #8dffb4 !important;
      box-shadow: 0 0 6px #2ee66b, 0 0 16px rgba(46, 230, 107, 0.65) !important; }
    /* red: log out, delete, block */
    html.dark :is(.danger, .red, #logout):not(article:not(#bulk-output) *) {
      background: #ff5a52 !important; color: #2b0300 !important; border-color: #ffb0ab !important;
      box-shadow: 0 0 6px #ff5a52, 0 0 16px rgba(255, 90, 82, 0.65) !important; }
    /* second-choice buttons */
    html.dark :is(.grey, .alt, .secondary, .quiet, .ghost):not(article:not(#bulk-output) *) {
      background: #d7fbe3 !important; color: #04200d !important; border-color: #fff !important;
      box-shadow: 0 0 6px #b9f8cf, 0 0 14px rgba(185, 248, 207, 0.55) !important; }
    /* yellow buttons above the report card */
    html.dark #toolbar button {
      background: #ffd633 !important; color: #241c00 !important; border-color: #fff0a6 !important;
      box-shadow: 0 0 6px #ffd633, 0 0 16px rgba(255, 214, 51, 0.65) !important; }
    /* rounded menu links and the WhatsApp button */
    html.dark :is(nav#menu a, aside a) { border-color: #5dffa0 !important;
      box-shadow: 0 0 6px #2ee66b, 0 0 12px rgba(46, 230, 107, 0.45) !important; }
    html.dark nav#menu a.active { background: #2ee66b !important; color: #04200d !important; }
    html.dark nav#menu { padding-top: 14px; padding-bottom: 14px; }
    html.dark input::file-selector-button { background: #2ee66b; color: #04200d; border: 0; padding: 6px 10px;
      border-radius: 4px; box-shadow: 0 0 10px rgba(46, 230, 107, 0.7); }
    html.dark :is(button, .btn):disabled { box-shadow: none !important; opacity: 0.45; }
    /* light patch so the logo stays readable */
    html.dark .logo-wrap { background: #fff; border-radius: 20px; padding: 10px; box-sizing: border-box; }
    html.dark .logo-wrap::after { display: none; }
    }
  `;
  document.head.appendChild(style);

  // the button: home page only
  function addButton() {
    if (!root.hasAttribute("data-home")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.id = "theme-btn";
    const label = function () { button.textContent = dark ? "☀️ Light" : "🌙 Dark"; };
    label();
    button.addEventListener("click", function () {
      dark = !dark;
      root.classList.toggle("dark", dark);
      try { localStorage.setItem("theme", dark ? "dark" : "light"); } catch (e) {}
      label();
    });
    document.body.appendChild(button);
  }
  if (document.body) addButton();
  else document.addEventListener("DOMContentLoaded", addButton);

  // follow a change made in another tab or with the Back button
  function refresh() {
    try { saved = localStorage.getItem("theme"); } catch (e) {}
    if (saved) { dark = saved === "dark"; root.classList.toggle("dark", dark); }
    const b = document.getElementById("theme-btn");
    if (b) b.textContent = dark ? "☀️ Light" : "🌙 Dark";
  }
  window.addEventListener("pageshow", refresh);
  window.addEventListener("storage", refresh);
})();
