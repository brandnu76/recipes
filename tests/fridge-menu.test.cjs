// Fridge menu: one line per day from the device-only meal calendar.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const menu = require(path.join(ROOT, "fridge-menu.js"));

test("week containing Monday Dec 7 2026 starts the Sunday before", () => {
  const w = menu.weekOf("2026-12-07");
  assert.equal(w.sun, "2026-12-06");
  assert.equal(w.sat, "2026-12-12");
  assert.deepEqual(w.days, [
    "2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09",
    "2026-12-10", "2026-12-11", "2026-12-12",
  ]);
  assert.equal(menu.rangeLabel(w.sun), "December 6\u201312, 2026");
  assert.equal(menu.weekOf("nope"), null);
  assert.equal(menu.menu([], "nope"), null);
});

test("range label crosses months and years", () => {
  assert.equal(menu.rangeLabel("2026-11-29"), "November 29 \u2013 December 5, 2026");
  assert.equal(menu.rangeLabel("2026-12-27"), "December 27, 2026 \u2013 January 2, 2027");
});

test("one line per day, dinner first, double batch marked, other weeks ignored", () => {
  const entries = [
    { date: "2026-12-08", slot: "Lunch", title: "Garden Salad" },
    { date: "2026-12-08", slot: "Dinner", title: "Lowcountry Shrimp and Grits" },
    { date: "2026-12-08", slot: "Breakfast", title: "Cottage Cheese Pancakes" },
    { date: "2026-12-07", slot: "Dinner", slug: "cheddar-cottage-pie", title: "Cheddar Cottage Pie", x: 2 },
    { date: "2026-12-09", slot: "Dinner", title: "Leftovers: Cheddar Cottage Pie (from Tuesday)" },
    { date: "2026-12-10", slot: "Breakfast", title: "Doctored Buttermilk Pancakes" },
    { date: "2026-12-11", slot: "Dinner", title: "Egg Roll in a Bowl" },
    { date: "2026-12-11", slot: "Dinner", title: "Sesame Broccoli" },
    { date: "2026-12-20", slot: "Dinner", title: "Next week, leave it off" },
    { date: "2026-12-06", slot: "Other", title: "<img src=x onerror=alert(1)>" },
  ];
  const week = menu.menu(entries, "2026-12-07");
  assert.equal(week.days.length, 7);
  assert.equal(week.openWeek, false);
  assert.equal(week.days[0].weekday, "Sunday");
  assert.equal(week.days[0].line, "Other: <img src=x onerror=alert(1)>");
  assert.equal(week.days[1].line, "Cheddar Cottage Pie \u00d72");
  assert.equal(week.days[2].line, "Dinner: Lowcountry Shrimp and Grits \u00b7 Breakfast: Cottage Cheese Pancakes \u00b7 Lunch: Garden Salad");
  assert.equal(week.days[3].line, "Leftovers: Cheddar Cottage Pie (from Tuesday)");
  assert.equal(week.days[4].line, "Breakfast: Doctored Buttermilk Pancakes");
  assert.equal(week.days[5].line, "Egg Roll in a Bowl \u00b7 Sesame Broccoli");
  assert.equal(week.days[6].open, true);
  assert.equal(week.days[6].line, "");
  const text = menu.plainText(week);
  const dayLines = text.split("\n").filter((l) => l.includes(" \u2014 "));
  assert.equal(dayLines.length, 7);
  assert.match(dayLines[6], /Saturday, Dec 12 \u2014 Open night/);
  assert.doesNotMatch(text, /Next week/);
  assert.equal(menu.dayLine([]), "");
  assert.equal(menu.dayLine(null), "");
});

test("an empty week is seven open nights and plain text stays on one line per day", () => {
  const week = menu.menu([], "2026-12-07");
  assert.equal(week.openWeek, true);
  assert.equal(week.label, "December 6\u201312, 2026");
  week.days.forEach((d) => assert.equal(d.open, true));
  const lines = menu.plainText(week).split("\n");
  assert.equal(lines[0], "Carroll Lowcountry Table");
  assert.equal(lines[1], week.label);
  assert.equal(lines.filter((l) => l.endsWith("Open night")).length, 7);
});

test("page, help, home, calendar, and service worker wire the fridge menu", () => {
  const html = fs.readFileSync(path.join(ROOT, "fridge-menu.html"), "utf8");
  const js = fs.readFileSync(path.join(ROOT, "fridge-menu.js"), "utf8");
  const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  const help = fs.readFileSync(path.join(ROOT, "help.html"), "utf8");
  const home = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const cal = fs.readFileSync(path.join(ROOT, "calendar.html"), "utf8");
  const css = fs.readFileSync(path.join(ROOT, "styles.css"), "utf8");

  assert.match(html, /id="main"/);
  assert.match(html, /data-fridge-app/);
  assert.match(html, /data-fridge-print/);
  assert.match(html, /data-fridge-days/);
  assert.match(html, /<table class="fridge-table">/);
  assert.match(html, /© 2026 Brandon Carroll/);
  assert.match(html, /href="calendar\.html"/);
  assert.doesNotMatch(html, /shop\.html/);
  assert.ok(html.indexOf("meal-calendar.js") < html.indexOf("fridge-menu.js"));
  assert.match(html, /data-goatcounter="https:\/\/carrolllowcountry\.goatcounter\.com\/count"/);

  assert.match(js, /textContent/);
  assert.doesNotMatch(js, /innerHTML/);
  assert.doesNotMatch(js, /localStorage\.setItem/);
  assert.match(js, /window\.print/);

  assert.match(sw, /CACHE = "carroll-lowcountry-v94"/);
  assert.match(sw, /"\.\/fridge-menu\.html"/);
  assert.match(sw, /"\.\/fridge-menu\.js"/);

  assert.match(help, /id="fridge"/);
  assert.match(help, /href="fridge-menu\.html"/);
  assert.match(help, /one line per day/);
  assert.match(help, /this device only/i);
  assert.doesNotMatch(help, /shop\.html|bakery/i);

  assert.match(home, /href="fridge-menu\.html"/);
  assert.match(cal, /href="fridge-menu\.html"/);

  assert.ok(css.indexOf(".made-log {") < css.indexOf(".fridge-sheet"));
  assert.match(css, /\.fridge-line \{/);
  assert.match(css, /font-size:\s*20pt/);
  assert.match(css, /@media print[\s\S]*\.fridge-line/);
});
