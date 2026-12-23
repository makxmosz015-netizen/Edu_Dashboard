// charts.js - small animated charts (no library). Used by analytics.js
const SVG = "http://www.w3.org/2000/svg";
export const GREEN = "#1e7a46", ORANGE = "#eb6834", GREY = "#9aa59c";

export function add(box, tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  box.append(node);
  return node;
}
function svg(box, tag, attrs) {
  const node = document.createElementNS(SVG, tag);
  for (const key in attrs) node.setAttribute(key, attrs[key]);
  box.append(node);
  return node;
}

// ---------- tap or hover any mark to see its value ----------
const tip = add(document.body, "div", "", "tip");
tip.hidden = true;
export function hint(node, text) {
  node.setAttribute("tabindex", "0");
  const show = function () {
    tip.textContent = text;
    tip.hidden = false;
    const r = node.getBoundingClientRect();
    const left = r.left + r.width / 2 - tip.offsetWidth / 2;
    tip.style.left = Math.max(8, Math.min(left, document.documentElement.clientWidth - tip.offsetWidth - 8)) + "px";
    tip.style.top = Math.max(8, r.top - tip.offsetHeight - 8) + window.scrollY + "px";
  };
  const hide = function () { tip.hidden = true; };
  node.addEventListener("pointerenter", show);
  node.addEventListener("focus", show);
  node.addEventListener("click", show);
  node.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") hide(); });
  node.addEventListener("blur", hide);
}
document.addEventListener("scroll", function () { tip.hidden = true; }, { passive: true });

// ---------- animate a chart when it scrolls into view ----------
const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const watcher = "IntersectionObserver" in window && !calm ? new IntersectionObserver(function (entries) {
  entries.forEach(function (e) {
    if (!e.isIntersecting) return;
    watcher.unobserve(e.target);
    start(e.target);
  });
}, { threshold: 0.15 }) : null;
function start(box) {
  box.classList.add("on");
  box.querySelectorAll("[data-count]").forEach(countUp);
}
export function animate(box) {
  box.classList.remove("on");
  if (watcher) { watcher.unobserve(box); watcher.observe(box); } else { box.classList.add("on"); }
}

// number that counts up; "format" turns the number into text
function countUp(node) {
  if (calm) return;
  const end = Number(node.dataset.count), began = performance.now();
  (function step(now) {
    const t = Math.min(1, Math.max(0, (now - began) / 900));
    node.textContent = node.format(end * (1 - Math.pow(1 - t, 3)));
    if (t < 1) requestAnimationFrame(step);
  })(began);
}
export function number(box, tag, value, format, className) {
  const node = add(box, tag, format(value), className);
  node.dataset.count = value;
  node.format = format;
  return node;
}
export function stats(box, list) {
  const grid = add(box, "div", undefined, "stats");
  list.forEach(function (s) {
    const card = add(grid, "div", undefined, "stat");
    number(card, "b", s[1], s[2] || function (v) { return String(Math.round(v)); });
    add(card, "span", s[0]);
  });
}

// ---------- the same numbers as a table ----------
export function table(box, rows) {
  const details = add(box, "details");
  add(details, "summary", "Show numbers");
  const t = add(details, "table");
  rows.forEach(function (row) {
    const tr = add(t, "tr");
    row.forEach(function (cell) { add(tr, "td", String(cell)); });
  });
}

// ---------- donut: parts = [[label, value, colour]] ----------
export function donut(box, parts, centre, caption, format) {
  const show = format || String;
  const total = parts.reduce(function (t, p) { return t + p[1]; }, 0);
  const wrap = add(box, "div", undefined, "donut");
  const holder = add(wrap, "div", undefined, "ring");
  const chart = svg(holder, "svg", { viewBox: "0 0 120 120", role: "img", "aria-label": caption + " " + centre });
  svg(chart, "circle", { cx: 60, cy: 60, r: 48, fill: "none", stroke: "#e3ebe3", "stroke-width": 16 });
  const length = 2 * Math.PI * 48;
  const shown = parts.filter(function (p) { return p[1] > 0; });
  let used = 0;
  shown.forEach(function (p, i) {
    const size = p[1] / total * length;
    const arc = svg(chart, "circle", { cx: 60, cy: 60, r: 48, fill: "none", stroke: p[2], "stroke-width": 16,
      transform: "rotate(" + (used / length * 360 - 90) + " 60 60)", class: "arc" });
    arc.style.setProperty("--size", Math.max(0.1, size - (shown.length > 1 ? 2 : 0)) + "px");
    arc.style.setProperty("--all", length + "px");
    arc.style.transitionDelay = i * 0.15 + "s";
    hint(arc, p[0] + ": " + show(p[1]) + " (" + Math.round(p[1] / total * 100) + "%)");
    used += size;
  });
  const middle = add(holder, "div", undefined, "centre");
  add(middle, "strong", centre);
  add(middle, "span", caption);
  const legend = add(wrap, "ul", undefined, "legend");
  parts.forEach(function (p) {
    const li = add(legend, "li");
    add(li, "i").style.background = p[2];
    add(li, "span", p[0]);
    add(li, "strong", show(p[1]));
  });
}

// ---------- horizontal bars: rows = [{label, value, text, note}] ----------
export function bars(box, rows, max) {
  const list = add(box, "div", undefined, "bars");
  rows.forEach(function (r, i) {
    const row = add(list, "div", undefined, "bar");
    const line = add(row, "div", undefined, "barline");
    add(line, "span", r.label);
    add(line, "strong", r.text);
    const track = add(row, "div", undefined, "track");
    const fill = add(track, "div", undefined, "fill");
    fill.style.setProperty("--w", (max > 0 ? Math.min(100, r.value / max * 100) : 0) + "%");
    fill.style.transitionDelay = Math.min(i, 12) * 0.06 + "s";
    hint(row, r.label + ": " + r.text + (r.note ? " · " + r.note : ""));
    if (r.note) add(row, "small", r.note);
  });
}

// ---------- columns: rows = [[label, value]] ----------
export function columns(box, rows, unit) {
  const most = Math.max.apply(null, rows.map(function (r) { return r[1]; }).concat(1));
  const chart = add(box, "div", undefined, "columns");
  rows.forEach(function (r, i) {
    const col = add(chart, "div", undefined, "column");
    add(col, "strong", String(r[1]));
    const area = add(col, "div", undefined, "area");
    const fill = add(area, "div", undefined, "rise");
    fill.style.setProperty("--h", r[1] / most * 100 + "%");
    fill.style.transitionDelay = i * 0.08 + "s";
    add(col, "span", r[0]);
    hint(col, r[0] + ": " + r[1] + " " + unit);
  });
}

// ---------- line over time: points = [[label, value]] ----------
export function line(box, points, max, format) {
  const holder = add(box, "div", undefined, "plot");
  const draw = function () {
    const W = Math.max(240, holder.clientWidth), H = 180, L = 44, R = 10, T = 12, B = 24;
    holder.textContent = "";
    const chart = svg(holder, "svg", { width: W, height: H, viewBox: "0 0 " + W + " " + H, role: "img" });
    const x = function (i) { return points.length > 1 ? L + i * (W - L - R) / (points.length - 1) : (L + W - R) / 2; };
    const y = function (v) { return T + (1 - v / (max || 1)) * (H - T - B); };
    [0, 0.5, 1].forEach(function (f) {
      svg(chart, "line", { x1: L, x2: W - R, y1: y(max * f), y2: y(max * f), stroke: "#e3ebe3" });
      svg(chart, "text", { x: L - 6, y: y(max * f) + 4, "text-anchor": "end" }).textContent = format(max * f, true);
    });
    const path = points.map(function (p, i) { return (i ? "L" : "M") + x(i) + " " + y(p[1]); }).join(" ");
    svg(chart, "path", { d: path + " L" + x(points.length - 1) + " " + y(0) + " L" + x(0) + " " + y(0) + " Z", class: "wash" });
    svg(chart, "path", { d: path, class: "trace", pathLength: 1 });
    points.forEach(function (p, i) {
      const g = svg(chart, "g", { class: "point" });
      svg(g, "circle", { cx: x(i), cy: y(p[1]), r: 12, fill: "transparent" });
      if (points.length < 25 || i === points.length - 1) svg(g, "circle", { cx: x(i), cy: y(p[1]), r: 4, class: "dot" });
      hint(g, p[0] + ": " + format(p[1]));
    });
    svg(chart, "text", { x: L, y: H - 6 }).textContent = points[0][0];
    if (points.length > 1) svg(chart, "text", { x: W - R, y: H - 6, "text-anchor": "end" }).textContent = points[points.length - 1][0];
  };
  draw();
  let width = holder.clientWidth;
  new ResizeObserver(function () {
    if (!holder.isConnected || holder.clientWidth === width) return;
    width = holder.clientWidth;
    draw();
  }).observe(holder);
}
