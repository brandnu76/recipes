/* Carroll Lowcountry Table — Fridge menu (fridge-menu.html)
   One page for the fridge: the week already on the meal calendar, one line
   per day, in type big enough to read from across the kitchen.
   Reads clt-meal-calendar-v1 on this device only. It does not write storage,
   put the week in the address bar, or send anything anywhere. */
"use strict";
(function (root) {
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const OPEN = "Open night";
  const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  // Dinner leads the line. A lone dinner needs no slot label; anything else does.
  const SLOT_RANK = { Dinner: 0, Breakfast: 1, Lunch: 2, Other: 3 };

  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const parseYmd = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parseYmd(s); return ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };

  // Sunday-start week, same as the meal calendar grid and the week template.
  function weekOf(date) {
    if (!DATE_RE.test(date || "")) return null;
    const sun = addDays(date, -parseYmd(date).getDay());
    const days = [];
    for (let i = 0; i < 7; i++) days.push(addDays(sun, i));
    return { sun: sun, sat: days[6], days: days };
  }

  function shortDate(date) {
    const d = parseYmd(date);
    return SHORT_MONTHS[d.getMonth()] + " " + d.getDate();
  }

  function rangeLabel(sun) {
    const a = parseYmd(sun);
    const b = parseYmd(addDays(sun, 6));
    const left = MONTHS[a.getMonth()] + " " + a.getDate();
    const rightDay = MONTHS[b.getMonth()] + " " + b.getDate();
    if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) {
      return left + "\u2013" + b.getDate() + ", " + a.getFullYear();
    }
    if (a.getFullYear() === b.getFullYear()) {
      return left + " \u2013 " + rightDay + ", " + a.getFullYear();
    }
    return left + ", " + a.getFullYear() + " \u2013 " + rightDay + ", " + b.getFullYear();
  }

  function dayLine(entries) {
    const ranked = [];
    (entries || []).forEach((e, i) => {
      if (!e || (!e.title && !e.slug)) return;
      ranked.push({ e: e, i: i });
    });
    ranked.sort((a, b) => {
      const ra = Object.prototype.hasOwnProperty.call(SLOT_RANK, a.e.slot) ? SLOT_RANK[a.e.slot] : 9;
      const rb = Object.prototype.hasOwnProperty.call(SLOT_RANK, b.e.slot) ? SLOT_RANK[b.e.slot] : 9;
      return ra - rb || a.i - b.i;
    });
    if (!ranked.length) return "";
    const slots = {};
    ranked.forEach((r) => { slots[r.e.slot || "Other"] = 1; });
    const keys = Object.keys(slots);
    const showSlot = keys.length > 1 || keys[0] !== "Dinner";
    return ranked.map((r) => {
      const e = r.e;
      const name = String(e.title || e.slug) + (e.x === 2 ? " \u00d72" : "");
      return showSlot ? (e.slot || "Other") + ": " + name : name;
    }).join(" \u00b7 ");
  }

  function menu(entries, date) {
    const week = weekOf(date);
    if (!week) return null;
    const list = Array.isArray(entries) ? entries : [];
    const days = week.days.map((iso) => {
      const line = dayLine(list.filter((e) => e && e.date === iso));
      return {
        date: iso,
        weekday: WEEKDAYS[parseYmd(iso).getDay()],
        short: shortDate(iso),
        line: line,
        open: !line,
      };
    });
    return {
      sun: week.sun,
      sat: week.sat,
      label: rangeLabel(week.sun),
      days: days,
      openWeek: days.every((d) => d.open),
    };
  }

  function plainText(weekMenu) {
    const lines = ["Carroll Lowcountry Table", weekMenu.label, ""];
    weekMenu.days.forEach((d) => {
      lines.push(d.weekday + ", " + d.short + " \u2014 " + (d.line || OPEN));
    });
    return lines.join("\n");
  }

  const core = { OPEN, WEEKDAYS, MONTHS, ymd, addDays, weekOf, shortDate, rangeLabel, dayLine, menu, plainText };
  if (typeof module !== "undefined" && module.exports) { module.exports = core; return; }
  root.CLTFridgeMenu = core;

  const app = document.querySelector("[data-fridge-app]");
  if (!app) return;
  const cal = root.CLTMealCalendar;
  const $ = (s) => app.querySelector(s);
  const status = $("[data-fridge-status]");
  const say = (t) => { if (status) status.textContent = t; };

  function readEntries() {
    if (!cal) return [];
    try { return cal.load(window.localStorage) || []; }
    catch (_) { return []; }
  }

  let sun = weekOf(ymd(new Date())).sun;

  function current() { return menu(readEntries(), sun); }

  function render() {
    const weekMenu = current();
    if (!weekMenu) return;
    const title = $("[data-fridge-title]");
    if (title) title.textContent = weekMenu.label;
    const cap = $("[data-fridge-caption]");
    if (cap) cap.textContent = "Meals for the week of " + weekMenu.label + ", one line per day";
    const body = $("[data-fridge-days]");
    if (body) {
      body.textContent = "";
      weekMenu.days.forEach((d) => {
        const tr = document.createElement("tr");
        const th = document.createElement("th");
        th.scope = "row";
        th.className = "fridge-day";
        th.textContent = d.weekday + ", " + d.short;
        const td = document.createElement("td");
        td.className = d.line ? "fridge-line" : "fridge-line fridge-open";
        td.textContent = d.line || OPEN;
        tr.appendChild(th);
        tr.appendChild(td);
        body.appendChild(tr);
      });
    }
    const empty = $("[data-fridge-empty]");
    if (empty) empty.hidden = !weekMenu.openWeek;
  }

  function show(nextSun, message) {
    const week = weekOf(nextSun);
    if (!week) return;
    sun = week.sun;
    render();
    say(message || ("Showing " + current().label));
  }

  const prev = $("[data-fridge-prev]");
  const next = $("[data-fridge-next]");
  const today = $("[data-fridge-today]");
  const printBtn = $("[data-fridge-print]");
  const copyBtn = $("[data-fridge-copy]");
  if (prev) prev.addEventListener("click", () => show(addDays(sun, -7), "Showing " + rangeLabel(addDays(sun, -7))));
  if (next) next.addEventListener("click", () => show(addDays(sun, 7)));
  if (today) today.addEventListener("click", () => show(ymd(new Date()), "Showing this week, " + rangeLabel(weekOf(ymd(new Date())).sun)));
  if (printBtn) printBtn.addEventListener("click", () => window.print());
  if (copyBtn) copyBtn.addEventListener("click", () => {
    const text = plainText(current());
    const done = () => say("Copied the week. Paste it into a text or an email.");
    const fail = () => say("Could not copy. Use Print menu instead.");
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fail);
      else fail();
    } catch (_) { fail(); }
  });
  render();
})(typeof window !== "undefined" ? window : globalThis);
