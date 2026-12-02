// Made it log: device-local cooks (clt:made:<slug>), Cook again, week template wiring.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const made = require(path.join(ROOT, "made-log.js"));

function mem() {
  const m = {};
  return {
    getItem: (k) => (k in m ? m[k] : null),
    setItem: (k, v) => { m[k] = String(v); },
    removeItem: (k) => { delete m[k]; },
    key: (i) => Object.keys(m)[i] || null,
    get length() { return Object.keys(m).length; },
    raw: m,
  };
}

test("keys are clt:made:<slug> and a cook stores the date plus a rating", () => {
  assert.equal(made.PREFIX, "clt:made:");
  assert.equal(made.key("lowcountry-shrimp-and-grits"), "clt:made:lowcountry-shrimp-and-grits");
  const s = mem();
  const added = made.log(s, "shrimp-and-grits", "keep", "2026-11-30");
  assert.equal(added.action, "added");
  assert.deepEqual(added.entries, [{ d: "2026-11-30", r: "keep" }]);
  const raw = JSON.parse(s.getItem("clt:made:shrimp-and-grits"));
  assert.equal(raw.v, 1);
  assert.equal(made.sentence(1, "November 30, 2026"), "Made 1 time, last on November 30, 2026.");
  assert.equal(made.sentence(3, "November 30, 2026"), "Made 3 times, last on November 30, 2026.");
  assert.equal(made.sentence(0, ""), "Not made yet on this device.");
});

test("the same day changes the rating, a new day adds a cook, remove last undoes it", () => {
  const s = mem();
  assert.equal(made.log(s, "soup", "fine", "2026-11-30").action, "added");
  const updated = made.log(s, "soup", "keep", "2026-11-30");
  assert.equal(updated.action, "updated");
  assert.equal(updated.entries.length, 1);
  assert.equal(updated.entries[0].r, "keep");
  const next = made.log(s, "soup", "fine", "2026-12-01");
  assert.equal(next.action, "added");
  assert.equal(next.entries.length, 2);
  const changed = made.setLastRating(s, "soup", "drop", "2026-12-02");
  assert.equal(changed.action, "updated");
  assert.equal(changed.entries.length, 2);
  assert.equal(changed.entries[1].d, "2026-12-01");
  assert.equal(changed.entries[1].r, "drop");
  assert.equal(made.removeLast(s, "soup").action, "removed");
  assert.equal(made.read(s, "soup").length, 1);
  assert.equal(made.read(s, "soup")[0].r, "keep");
  assert.equal(made.removeLast(s, "soup").action, "removed");
  assert.equal(s.getItem(made.key("soup")), null);
  assert.equal(made.removeLast(s, "soup").action, "empty");
});

test("Cook again is the last rating of keep, and bad storage or data does not throw", () => {
  const s = mem();
  made.log(s, "a-dish", "keep", "2026-11-01");
  made.log(s, "b-dish", "fine", "2026-11-01");
  made.log(s, "c-dish", "drop", "2026-11-01");
  made.log(s, "d-dish", "keep", "2026-11-01");
  made.log(s, "d-dish", "drop", "2026-11-02");
  assert.deepEqual(made.keeps(s).sort(), ["a-dish"]);
  assert.equal(made.ratingMap(s)["d-dish"], "drop");
  assert.equal(made.log(s, "soup", "love", "2026-11-30"), null);
  assert.equal(made.log(s, "../x", "keep", "2026-11-30"), null);
  assert.equal(made.log(s, "soup", "keep", "yesterday"), null);
  s.setItem("clt:made:soup", "{");
  assert.deepEqual(made.read(s, "soup"), []);
  const bad = {
    getItem() { throw new Error("private"); },
    setItem() { throw new Error("private"); },
    removeItem() { throw new Error("private"); },
    key() { return null; },
    get length() { return 0; },
  };
  assert.deepEqual(made.read(bad, "soup"), []);
  assert.equal(made.log(bad, "soup", "keep", "2026-11-30"), null);
  assert.deepEqual(made.index(bad), {});
});

test("recipe pages load the log before recipe.js and the button stays out of the recipe markup", () => {
  const pages = fs.readdirSync(ROOT).filter((n) => n.endsWith(".html"));
  let wired = 0;
  for (const name of pages) {
    const html = fs.readFileSync(path.join(ROOT, name), "utf8");
    if (!html.includes('<script src="recipe.js" defer></script>')) continue;
    wired += 1;
    const madeAt = html.indexOf('<script src="made-log.js" defer></script>');
    const recipeAt = html.indexOf('<script src="recipe.js" defer></script>');
    assert.ok(madeAt > -1 && madeAt < recipeAt, name + " should load made-log.js before recipe.js");
    assert.equal((html.match(/application\/ld\+json/g) || []).length >= 1, true);
  }
  assert.ok(wired >= 150, "expected the log on every recipe page, got " + wired);
  const js = fs.readFileSync(path.join(ROOT, "recipe.js"), "utf8");
  assert.match(js, /data-action", "made-it"/);
  assert.match(js, /Made it/);
  assert.match(js, /Remove last/);
  assert.match(js, /aria-pressed/);
  assert.match(js, /aria-live", "polite"/);
  assert.match(js, /className = "made-log no-print"/);
  assert.match(js, /toolbar\.appendChild\(box\)/);
  const block = js.slice(js.indexOf("Made it: date"), js.indexOf("My notes:"));
  assert.doesNotMatch(block, /setAttribute\("itemprop"/);
  assert.doesNotMatch(block, /recipeIngredient|recipeInstructions/);
  const shop = fs.readFileSync(path.join(ROOT, "shop.html"), "utf8");
  const order = fs.readFileSync(path.join(ROOT, "shop-order.html"), "utf8");
  assert.doesNotMatch(shop, /made-log\.js/);
  assert.doesNotMatch(order, /made-log\.js/);
});

test("All recipes offers Cook again, help explains the log, and the calendar can read ratings", () => {
  const site = fs.readFileSync(path.join(ROOT, "site.js"), "utf8");
  assert.match(site, /data-filter-again/);
  assert.match(site, /Cook again/);
  assert.match(site, /aria-pressed/);
  assert.match(site, /againOk\(a\)/);
  assert.match(site, /card-made/);
  assert.match(site, /CLTMade/);
  const recipes = fs.readFileSync(path.join(ROOT, "recipes.html"), "utf8");
  assert.ok(recipes.indexOf("made-log.js") < recipes.indexOf("site.js"));
  const help = fs.readFileSync(path.join(ROOT, "help.html"), "utf8");
  assert.match(help, /id="made"/);
  assert.match(help, /Made it/);
  assert.match(help, /Cook again/);
  assert.match(help, /this device only/);
  assert.doesNotMatch(help, /shop\.html|bakery/i);
  const cal = fs.readFileSync(path.join(ROOT, "calendar.html"), "utf8");
  assert.ok(cal.indexOf("made-log.js") < cal.indexOf("week-template.js"));
  const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  assert.match(sw, /carroll-lowcountry-v93/);
  assert.match(sw, /"\.\/made-log\.js"/);
  const css = fs.readFileSync(path.join(ROOT, "styles.css"), "utf8");
  assert.match(css, /\.made-log \{/);
  assert.match(css, /body\.cook-mode \.made-log/);
  const one = fs.readFileSync(path.join(ROOT, "lowcountry-shrimp-and-grits.html"), "utf8");
  const ld = one.match(/<script type="application\/ld\+json">(.*?)<\/script>/s);
  const data = JSON.parse(ld[1]);
  assert.equal(data["@type"], "Recipe");
  assert.equal(data.author.name, "Brandon Carroll");
  assert.ok(Array.isArray(data.recipeIngredient) && data.recipeIngredient.length > 0);
});
