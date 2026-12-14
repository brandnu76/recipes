/* Carroll Lowcountry Table — Leftover eat-by and Use it up (calendar.html)
   Double-batch dinners show the day cooked leftovers should be eaten by
   (cook day plus 3, the short end of the usual 3-to-4 day fridge window).
   If that dinner has no leftover night on or before the eat-by day, Use it up
   can add one. Notes use the same wording as the Week template, so the
   shopping list still skips them. Reads and writes only clt-meal-calendar-v1
   on this device. Nothing syncs and nothing is sent anywhere. */
"use strict";
(function (root) {
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const KEEP_DAYS = 3;

  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const parseYmd = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parseYmd(s); return ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };

  function eatBy(date) {
    return DATE_RE.test(date || "") ? addDays(date, KEEP_DAYS) : "";
  }
  function weekdayName(date) {
    return DATE_RE.test(date || "") ? WEEKDAYS[parseYmd(date).getDay()] : "";
  }
  function shortWhen(date) {
    if (!DATE_RE.test(date || "")) return "";
    const d = parseYmd(date);
    return WEEKDAYS[d.getDay()] + ", " + MONTHS[d.getMonth()] + " " + d.getDate() + ", " + d.getFullYear();
  }
  function isLeftoverNote(e) {
    return !!(e && !e.slug && /^leftovers\b/i.test(String(e.title || "").trim()));
  }
  function isCook(e) {
    return !!(e && e.slug && DATE_RE.test(e.date || ""));
  }
  function hasTitle(noteTitle, cookTitle) {
    const n = String(noteTitle || "").toLowerCase();
    const c = String(cookTitle || "").toLowerCase();
    if (!c) return false;
    let i = n.indexOf(c);
    while (i !== -1) {
      const before = i === 0 ? " " : n.charAt(i - 1);
      const after = i + c.length >= n.length ? " " : n.charAt(i + c.length);
      if (!/[a-z0-9]/i.test(before) && !/[a-z0-9]/i.test(after)) return true;
      i = n.indexOf(c, i + 1);
    }
    return false;
  }

  // How specifically a leftover note points at a cook. 0 means it doesn't.
  // The eat-by window is not applied here so a late night can still be named.
  function matchRank(note, cook) {
    if (!isLeftoverNote(note) || !isCook(cook) || !(note.date > cook.date)) return 0;
    const title = String(note.title || "").trim();
    const name = String(cook.title || "").trim();
    if (name && hasTitle(title, name)) return 3;
    const parsed = title.match(/^leftovers:\s*(.+?)\s*\(from\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\)\s*$/i);
    if (parsed && name) {
      const piece = parsed[1].replace(/…$/, "").trim().toLowerCase();
      if (piece.length >= 8 && name.toLowerCase().indexOf(piece) === 0) return 3;
    }
    const from = title.match(/^leftovers from\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i);
    if (from && from[1].toLowerCase() === weekdayName(cook.date).toLowerCase()) return 2;
    if (/^leftovers\.?$/i.test(title)) return 1;
    return 0;
  }
  function betterCook(a, b) {
    const ax = a.x === 2 ? 1 : 0, bx = b.x === 2 ? 1 : 0;
    if (ax !== bx) return ax > bx;
    return a.date > b.date;
  }
  // Best cook a leftover note is talking about, plus whether that night is
  // after the usual fridge window. One note points at one cook.
  function sourceOf(note, entries) {
    if (!isLeftoverNote(note)) return null;
    let best = null, rank = 0;
    (entries || []).forEach((cook) => {
      const r = matchRank(note, cook);
      if (!r) return;
      if (!best || r > rank || (r === rank && betterCook(cook, best))) { best = cook; rank = r; }
    });
    if (!best) return null;
    return { cook: best, late: note.date > eatBy(best.date), rank: rank };
  }

  // Which double batches already have a leftover night on or before eat-by.
  // A note after the window does not count, and one note covers only one cook.
  function coveredIds(entries) {
    const cooks = (entries || []).filter((e) => isCook(e) && e.x === 2 && e.id);
    const notes = (entries || []).filter(isLeftoverNote);
    const covered = {};
    const used = {};
    [3, 2, 1].forEach((rank) => {
      notes.forEach((note, i) => {
        const key = note.id || ("#" + i);
        if (used[key]) return;
        let best = null;
        cooks.forEach((cook) => {
          if (covered[cook.id] || note.date > eatBy(cook.date)) return;
          if (matchRank(note, cook) !== rank) return;
          if (!best || betterCook(cook, best)) best = cook;
        });
        if (best) { covered[best.id] = key; used[key] = best.id; }
      });
    });
    return covered;
  }

  // Next leftover night: the day after cooking (Wednesday after Tuesday,
  // Friday after Thursday). If that day is already past, tonight, as long
  // as it is still on or before the eat-by day.
  function suggestNight(cookDate, today) {
    if (!DATE_RE.test(cookDate || "") || !DATE_RE.test(today || "")) return "";
    const by = eatBy(cookDate);
    const preferred = addDays(cookDate, 1);
    const night = preferred < today ? today : preferred;
    return night <= by ? night : "";
  }

  function ideas(entries, today) {
    if (!DATE_RE.test(today || "")) return [];
    const list = entries || [];
    const covered = coveredIds(list);
    return list.filter((e) => isCook(e) && e.x === 2 && !covered[e.id] && eatBy(e.date) >= today).map((e) => {
      const night = suggestNight(e.date, today);
      if (!night) return null;
      const slot = e.slot || "Dinner";
      const busy = list.some((x) => x && x.date === night && (x.slot || "Dinner") === slot);
      return { id: e.id, slug: e.slug, title: e.title, slot: slot, cookDate: e.date, eatBy: eatBy(e.date), night: night, nightBusy: busy };
    }).filter(Boolean).sort((a, b) => (a.eatBy < b.eatBy ? -1 : a.eatBy > b.eatBy ? 1 : a.cookDate < b.cookDate ? -1 : 1));
  }

  function leftoverTitle(title, cookDate) {
    const suffix = " (from " + weekdayName(cookDate) + ")";
    const prefix = "Leftovers: ";
    const room = 140 - prefix.length - suffix.length;
    let name = String(title || "dinner").trim() || "dinner";
    if (name.length > room) name = name.slice(0, Math.max(0, room - 1)).trimEnd() + "…";
    return prefix + name + suffix;
  }
  function leftoverEntry(idea) {
    if (!idea || !DATE_RE.test(idea.night || "")) return null;
    return { date: idea.night, slot: idea.slot || "Dinner", title: leftoverTitle(idea.title, idea.cookDate) };
  }

  function nightLine(idea) {
    const slot = String((idea && idea.slot) || "Dinner").toLowerCase();
    if (!idea || !idea.night) return "";
    if (idea.nightBusy) return weekdayName(idea.night) + " already has " + slot + ". This adds leftovers beside it.";
    return "Leftover " + slot + " on " + shortWhen(idea.night) + ".";
  }
  function eatByLine(cookDate, today) {
    const by = eatBy(cookDate);
    if (!by) return "";
    const when = shortWhen(by);
    if (today && today > by) return "Usual fridge window ended " + when;
    if (today && today === by) return "Eat leftovers by today, " + when;
    return "Eat leftovers by " + when;
  }
  function noteLine(note, entries) {
    const src = sourceOf(note, entries);
    if (!src) return "";
    const when = shortWhen(eatBy(src.cook.date));
    const from = "From " + weekdayName(src.cook.date) + "'s " + String(src.cook.title || "dinner").trim();
    if (src.late) return from + ". That's after the usual fridge window (eat by " + when + ").";
    return from + ". Eat by " + when + ".";
  }

  const core = {
    KEEP_DAYS, eatBy, weekdayName, shortWhen, isLeftoverNote, matchRank, sourceOf, coveredIds,
    suggestNight, ideas, leftoverTitle, leftoverEntry, nightLine, eatByLine, noteLine,
  };
  if (typeof module !== "undefined" && module.exports) { module.exports = core; return; }
  root.CLTLeftovers = core;

  // ---------------- UI ----------------
  const app = document.querySelector("[data-cal-app]");
  const card = document.querySelector("[data-left-card]");
  const cal = root.CLTMealCalendar;
  if (!app || !card || !cal) return;
  const ls = window.localStorage;
  const $ = (s) => card.querySelector(s);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const status = app.querySelector("[data-cal-status]");
  const say = (t) => { if (status) status.textContent = t; };
  const today = () => ymd(new Date());

  function annotate(entries, day) {
    app.querySelectorAll("[data-cal-id]").forEach((li) => {
      const e = entries.find((x) => x.id === li.getAttribute("data-cal-id"));
      const body = li.querySelector(".cal-entry-body");
      if (!e || !body) return;
      let text = "";
      let late = false;
      if (e.x === 2 && e.slug) text = eatByLine(e.date, day);
      else if (isLeftoverNote(e)) {
        text = noteLine(e, entries);
        const src = sourceOf(e, entries);
        late = !!(src && src.late);
      }
      if (!text) return;
      const span = el("span", late ? "left-by is-late" : "left-by", text);
      body.appendChild(span);
    });
  }

  function renderCard(entries, day) {
    const list = ideas(entries, day);
    const ul = $("[data-left-list]");
    ul.textContent = "";
    card.hidden = !list.length;
    list.forEach((idea) => {
      const li = el("li", "cal-entry");
      const body = el("span", "cal-entry-body");
      body.appendChild(el("span", "cal-entry-date", "Cooked " + shortWhen(idea.cookDate)));
      if (idea.slug) {
        const a = el("a", "cal-entry-link", idea.title);
        a.href = idea.slug + ".html";
        body.appendChild(a);
      } else body.appendChild(el("span", "cal-entry-note", idea.title));
      body.appendChild(el("span", "left-by", eatByLine(idea.cookDate, day)));
      body.appendChild(el("span", "left-busy", nightLine(idea)));
      li.appendChild(body);
      const acts = el("span", "cal-entry-actions");
      const btn = el("button", "toolbar-btn left-plan", "Plan leftover night");
      btn.type = "button";
      btn.setAttribute("aria-label", "Plan leftover night for " + idea.title + " on " + shortWhen(idea.night));
      btn.addEventListener("click", () => plan(idea, btn));
      acts.appendChild(btn);
      li.appendChild(acts);
      ul.appendChild(li);
    });
  }

  function plan(idea, btn) {
    btn.disabled = true;
    const saved = cal.add(ls, leftoverEntry(idea));
    if (!saved) {
      btn.disabled = false;
      say("Couldn't save the leftover night. Storage may be off in this browser mode.");
      return;
    }
    say("Leftover night added: " + idea.title + ", " + shortWhen(idea.night) + ". Eat by " + shortWhen(idea.eatBy) + ".");
    if (cal.ui) cal.ui.show(idea.night);
    const heading = app.querySelector("[data-cal-day-title]");
    if (heading) heading.focus();
  }

  function refresh() {
    const entries = cal.load(ls);
    const day = today();
    annotate(entries, day);
    renderCard(entries, day);
  }
  app.addEventListener("cal:render", refresh);
  refresh();
})(typeof window !== "undefined" ? window : globalThis);
