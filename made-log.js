/* Carroll Lowcountry Table — "Made it" log
   One device only. Each recipe keeps a list of cooks under clt:made:<slug>
   ({v:1, entries:[{d:"YYYY-MM-DD", r:"keep"|"fine"|"drop"}]}).
   Nothing is sent anywhere. A bad or private localStorage just turns the log off. */
"use strict";
(function (root) {
  const PREFIX = "clt:made:";
  const RATINGS = { keep: 1, fine: 1, drop: 1 };
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const SLUG_RE = /^[a-z0-9-]+$/;

  const key = (slug) => PREFIX + slug;
  const pad = (n) => String(n).padStart(2, "0");
  function today(d) {
    const dt = d || new Date();
    return dt.getFullYear() + "-" + pad(dt.getMonth() + 1) + "-" + pad(dt.getDate());
  }
  function formatDate(ymd) {
    if (!DATE_RE.test(ymd || "")) return "";
    const [y, m, d] = ymd.split("-").map(Number);
    try {
      return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });
    } catch (_) {
      return ymd;
    }
  }
  function read(storage, slug) {
    if (!storage || !SLUG_RE.test(slug || "")) return [];
    let raw;
    try { raw = storage.getItem(key(slug)); } catch (_) { return []; }
    if (!raw) return [];
    try {
      const v = JSON.parse(raw);
      const entries = v && Array.isArray(v.entries) ? v.entries : [];
      return entries.filter((e) => e && DATE_RE.test(e.d) && RATINGS[e.r]).map((e) => ({ d: e.d, r: e.r }));
    } catch (_) {
      return [];
    }
  }
  function write(storage, slug, entries) {
    if (!storage || !SLUG_RE.test(slug || "")) return false;
    try {
      if (!entries.length) storage.removeItem(key(slug));
      else storage.setItem(key(slug), JSON.stringify({ v: 1, entries: entries }));
      return true;
    } catch (_) {
      return false;
    }
  }
  // Add today's cook, or change today's rating if it is already logged.
  function log(storage, slug, rating, day) {
    if (!RATINGS[rating] || !DATE_RE.test(day || "")) return null;
    const entries = read(storage, slug);
    const last = entries[entries.length - 1];
    const action = last && last.d === day ? "updated" : "added";
    if (action === "updated") last.r = rating;
    else entries.push({ d: day, r: rating });
    if (!write(storage, slug, entries)) return null;
    return { entries: entries, action: action };
  }
  // Change the rating on the last cook without adding a date.
  // With no cooks yet, this logs today (a rating has to belong to a cook).
  function setLastRating(storage, slug, rating, day) {
    if (!RATINGS[rating]) return null;
    const entries = read(storage, slug);
    if (!entries.length) return log(storage, slug, rating, day);
    entries[entries.length - 1].r = rating;
    if (!write(storage, slug, entries)) return null;
    return { entries: entries, action: "updated" };
  }
  function removeLast(storage, slug) {
    const entries = read(storage, slug);
    if (!entries.length) return { entries: entries, action: "empty" };
    entries.pop();
    if (!write(storage, slug, entries)) return null;
    return { entries: entries, action: "removed" };
  }
  function sentence(count, dateLabel) {
    const n = count || 0;
    if (!n) return "Not made yet on this device.";
    return "Made " + n + (n === 1 ? " time" : " times") + ", last on " + dateLabel + ".";
  }
  function index(storage) {
    const out = {};
    if (!storage) return out;
    try {
      for (let i = 0; i < storage.length; i += 1) {
        const k = storage.key(i);
        if (!k || k.indexOf(PREFIX) !== 0) continue;
        const slug = k.slice(PREFIX.length);
        if (!SLUG_RE.test(slug)) continue;
        const entries = read(storage, slug);
        if (!entries.length) continue;
        const last = entries[entries.length - 1];
        out[slug] = { count: entries.length, last: last.d, rating: last.r };
      }
    } catch (_) {}
    return out;
  }
  function ratingMap(storage) {
    const all = index(storage);
    const out = {};
    Object.keys(all).forEach((slug) => { out[slug] = all[slug].rating; });
    return out;
  }
  function keeps(storage) {
    const all = index(storage);
    return Object.keys(all).filter((slug) => all[slug].rating === "keep");
  }

  const api = {
    PREFIX: PREFIX, key: key, today: today, formatDate: formatDate, read: read,
    log: log, setLastRating: setLastRating, removeLast: removeLast, sentence: sentence,
    index: index, keeps: keeps, ratingMap: ratingMap,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root && root.window === root) root.CLTMade = api;
})(typeof window !== "undefined" ? window : globalThis);
