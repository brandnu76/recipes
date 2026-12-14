// Tests for leftover eat-by days and Use it up (leftover-nights.js).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const fs = require("fs");
const ROOT = path.join(__dirname, "..");
const left = require(path.join(ROOT, "leftover-nights.js"));
const wk = require(path.join(ROOT, "week-template.js"));
const sl = require(path.join(ROOT, "shopping-list.js"));

const zuppa = { id: "tue", date: "2026-11-24", slot: "Dinner", slug: "zuppa-toscana", title: "Zuppa Toscana", x: 2 };
const pasta = { id: "thu", date: "2026-11-26", slot: "Dinner", slug: "cajun-chicken-pasta", title: "Cajun Chicken Pasta", x: 2 };

test("eat-by is the cook day plus 3, including across the new year", () => {
  assert.equal(left.KEEP_DAYS, 3);
  assert.equal(left.eatBy("2026-11-24"), "2026-11-27");
  assert.equal(left.weekdayName("2026-11-24"), "Tuesday");
  assert.equal(left.eatBy("2026-12-31"), "2027-01-03");
  assert.equal(left.shortWhen("2027-01-03"), "Sunday, Jan 3, 2027");
  assert.equal(left.eatBy("nope"), "");
  assert.equal(left.eatByLine("2026-11-24", "2026-11-23"), "Eat leftovers by Friday, Nov 27, 2026");
  assert.equal(left.eatByLine("2026-11-24", "2026-11-27"), "Eat leftovers by today, Friday, Nov 27, 2026");
  assert.equal(left.eatByLine("2026-11-24", "2026-11-28"), "Usual fridge window ended Friday, Nov 27, 2026");
});

test("a week-template leftover night covers its double batch and drops out of Use it up", () => {
  const w = wk.weekOf("2026-11-23");
  const plan = wk.planWeek([], w, {
    tue: { slug: "zuppa-toscana", title: "Zuppa Toscana" },
    thu: { slug: "cajun-chicken-pasta", title: "Cajun Chicken Pasta" },
  });
  const entries = plan.add.map((e, i) => Object.assign({ id: "p" + i }, e));
  const covered = left.coveredIds(entries);
  entries.filter((e) => e.x === 2).forEach((e) => assert.ok(covered[e.id], e.title));
  assert.equal(left.ideas(entries, "2026-11-23").length, 0);
  const wed = entries.find((e) => e.date === "2026-11-25");
  assert.match(left.noteLine(wed, entries), /From Tuesday's Zuppa Toscana/);
  assert.match(left.noteLine(wed, entries), /Eat by Friday, Nov 27, 2026/);
});

test("Use it up suggests the next night and writes a Week template leftover note", () => {
  const open = left.ideas([zuppa], "2026-11-23");
  assert.equal(open.length, 1);
  assert.equal(open[0].night, "2026-11-25");
  assert.equal(open[0].eatBy, "2026-11-27");
  assert.equal(open[0].nightBusy, false);
  assert.equal(open[0].slot, "Dinner");
  assert.equal(left.nightLine(open[0]), "Leftover dinner on Wednesday, Nov 25, 2026.");
  assert.equal(left.nightLine(Object.assign({}, open[0], { nightBusy: true })), "Wednesday already has dinner. This adds leftovers beside it.");
  const note = left.leftoverEntry(open[0]);
  assert.deepEqual(note, { date: "2026-11-25", slot: "Dinner", title: "Leftovers: Zuppa Toscana (from Tuesday)" });
  const covered = left.coveredIds([zuppa, Object.assign({ id: "n1" }, note)]);
  assert.equal(covered.tue, "n1");
  assert.equal(left.ideas([zuppa, Object.assign({ id: "n1" }, note)], "2026-11-23").length, 0);
});

test("a busy suggested night is still offered, and a past night moves up to today", () => {
  const busy = left.ideas([zuppa, { id: "w", date: "2026-11-25", slot: "Dinner", title: "Eating out" }], "2026-11-23");
  assert.equal(busy[0].night, "2026-11-25");
  assert.equal(busy[0].nightBusy, true);
  const later = left.ideas([zuppa], "2026-11-26");
  assert.equal(later[0].night, "2026-11-26");
  assert.equal(left.ideas([zuppa], "2026-11-28").length, 0);
});

test("one leftover note covers one cook, and a different dish does not", () => {
  const generic = { id: "g", date: "2026-11-27", slot: "Dinner", title: "Leftovers" };
  const covered = left.coveredIds([zuppa, pasta, generic]);
  assert.equal(covered.thu, "g");
  assert.equal(covered.tue, undefined);
  const other = { id: "o", date: "2026-11-25", slot: "Dinner", title: "Leftovers: Cajun Chicken Pasta (from Tuesday)" };
  assert.equal(left.coveredIds([zuppa, other]).tue, undefined);
  const fromDay = { id: "f", date: "2026-11-25", slot: "Dinner", title: "Leftovers from Tuesday" };
  assert.equal(left.coveredIds([zuppa, fromDay]).tue, "f");
  const aside = { id: "a", date: "2026-11-25", slot: "Dinner", title: "Leftovers, eating out" };
  assert.equal(left.coveredIds([zuppa, aside]).tue, undefined);
  assert.equal(left.noteLine(aside, [zuppa, aside]), "");
});

test("a leftover night after the fridge window is named and does not count as covered", () => {
  const late = { id: "late", date: "2026-11-28", slot: "Dinner", title: "Leftovers: Zuppa Toscana (from Tuesday)" };
  assert.equal(left.coveredIds([zuppa, late]).tue, undefined);
  const src = left.sourceOf(late, [zuppa, late]);
  assert.equal(src.late, true);
  assert.equal(src.cook.id, "tue");
  assert.match(left.noteLine(late, [zuppa]), /after the usual fridge window/);
  assert.match(left.noteLine(late, [zuppa]), /Friday, Nov 27, 2026/);
});

test("a long dish name keeps the from-weekday ending inside 140 characters", () => {
  const title = left.leftoverTitle("A".repeat(180), "2026-11-24");
  assert.ok(title.length <= 140);
  assert.match(title, /\(from Tuesday\)$/);
  assert.match(title, /^Leftovers: /);
});

test("leftover notes stay off the shopping list", () => {
  const data = { "zuppa-toscana": { n: "Zuppa Toscana", i: ["1 lb Italian sausage"] } };
  const note = left.leftoverEntry(left.ideas([zuppa], "2026-11-23")[0]);
  const list = sl.buildList([zuppa, note], data, { pantry: [], hideStaples: false });
  assert.equal(list.recipes.length, 1);
  assert.equal(list.recipes[0].slug, "zuppa-toscana");
  assert.equal(list.recipes[0].x, 2);
});

test("calendar, help, and the service worker wire Use it up", () => {
  const html = fs.readFileSync(path.join(ROOT, "calendar.html"), "utf8");
  const js = fs.readFileSync(path.join(ROOT, "leftover-nights.js"), "utf8");
  const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  const help = fs.readFileSync(path.join(ROOT, "help.html"), "utf8");
  const css = fs.readFileSync(path.join(ROOT, "styles.css"), "utf8");
  const cal = fs.readFileSync(path.join(ROOT, "meal-calendar.js"), "utf8");

  assert.match(html, /data-left-card hidden/);
  assert.match(html, /id="left-h"/);
  assert.match(html, /data-left-list/);
  assert.match(html, /<script src="leftover-nights\.js" defer><\/script>/);
  assert.ok(html.indexOf("meal-calendar.js") < html.indexOf("leftover-nights.js"));
  assert.ok(html.indexOf("week-template.js") < html.indexOf("leftover-nights.js"));
  assert.match(html, /tabindex="-1"/);
  assert.match(html, /© 2026 Brandon Carroll/);
  assert.doesNotMatch(html, /shop\.html/);

  assert.match(cal, /data-cal-id/);
  assert.match(js, /textContent/);
  assert.doesNotMatch(js, /innerHTML/);
  assert.doesNotMatch(js, /localStorage\.setItem/);
  assert.match(js, /clt-meal-calendar-v1/);

  assert.match(sw, /CACHE = "carroll-lowcountry-v95"/);
  assert.match(sw, /"\.\/leftover-nights\.js"/);

  assert.match(help, /Eat-by day/);
  assert.match(help, /Use it up/);
  assert.match(help, /this device only/i);
  assert.match(help, /shopping list/i);
  assert.doesNotMatch(help, /shop\.html|bakery/i);

  assert.match(css, /\.left-by \{/);
  assert.match(css, /\.left-card \{ display: none !important; \}/);
  const leftAt = css.lastIndexOf("Leftover eat-by and Use it up");
  const fridgeAt = css.lastIndexOf("Fridge menu");
  assert.ok(leftAt > fridgeAt, "leftover rules should be appended after earlier sections");
});
