/* APP - screens and behavior. Look is in css/theme.css + css/app.css, settings in js/config.js. Created by JDrabbit. */
(function () {
  var D4 = window.D4, cfg = D4.config;
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function load(key, def) { try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : def; } catch (e) { return def; } }
  function save(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {} }

  var state = { idx: null, indexError: "", backend: "", tab: load("d4hub.tab", "all"), pins: load("d4hub.pins", cfg.defaultPins), run: 0 };
  function apiBase() { return String(load("d4hub.api", "") || cfg.defaultApi || "").trim().replace(/\/+$/, ""); }

  // ---------- header badges ----------
  function renderBadges() {
    var b = $("badges"); b.innerHTML = "";
    var idx = state.idx;
    if (!idx) { b.appendChild(el("span", "badge bad", state.indexError || "Loading index...")); return; }
    if (!idx.entries.length) { b.appendChild(el("span", "badge bad", "Index is empty - run the \"Build D4 index\" action once (see README)")); return; }
    b.appendChild(el("span", "badge season", idx.season ? "Season " + idx.season : "Season unknown"));
    b.appendChild(el("span", "badge", idx.entries.length.toLocaleString() + " pages"));
    if (idx.meta.built) {
      var h = (Date.now() - Date.parse(idx.meta.built)) / 36e5;
      b.appendChild(el("span", "badge" + (h > 72 ? " bad" : ""), "updated " + (h < 1 ? "just now" : h < 48 ? Math.round(h) + "h ago" : Math.round(h / 24) + "d ago")));
    }
  }

  // ---------- settings ----------
  function toggleSettings(force) {
    var s = $("settings");
    if (force === true) s.classList.add("open"); else s.classList.toggle("open");
    $("api").value = apiBase();
    renderSiteReport();
  }
  function renderSiteReport() {
    var box = $("siteReport"); box.textContent = "";
    if (!state.idx || !state.idx.meta.sites) return;
    var lines = [];
    Object.keys(state.idx.meta.sites).forEach(function (k) {
      var r = state.idx.meta.sites[k];
      lines.push((cfg.sites[k] ? cfg.sites[k].name : k) + ": " + r.count + " pages via " + r.via + (r.count ? "" : "  (nothing found)"));
    });
    if (state.idx.meta.seasonHow) lines.push("Season: " + state.idx.meta.season + " - " + state.idx.meta.seasonHow);
    box.textContent = lines.join("\n");
  }

  // ---------- tabs ----------
  function renderTabs() {
    var t = $("tabs"); t.innerHTML = "";
    cfg.tabs.forEach(function (tab) {
      var b = el("button", "tab" + (tab.k === state.tab ? " on" : ""), tab.label);
      b.type = "button";
      b.onclick = function () { state.tab = tab.k; save("d4hub.tab", tab.k); renderTabs(); var q = $("q").value.trim(); if (q) ask(q); };
      t.appendChild(b);
    });
  }

  // ---------- answer text ----------
  function inline(parent, text) {
    text.split(/(\*\*[^*]+\*\*)/g).forEach(function (part) {
      if (!part) return;
      if (/^\*\*[^*]+\*\*$/.test(part)) parent.appendChild(el("strong", null, part.slice(2, -2)));
      else parent.appendChild(document.createTextNode(part));
    });
  }
  function renderAnswer(text) {
    var box = el("div", "answer"), ul = null;
    text.split(/\r?\n/).forEach(function (raw) {
      var line = raw.trim();
      if (!line) { ul = null; return; }
      var h = line.match(/^#{1,4}\s+(.*)$/) || line.match(/^\*\*([^*]+)\*\*:?$/);
      if (h) { ul = null; box.appendChild(el("h4", null, h[1])); return; }
      var m = line.match(/^(?:[-*\u2022]|\d+[.)])\s+(.*)$/);
      if (m) { if (!ul) { ul = el("ul"); box.appendChild(ul); } var li = el("li"); inline(li, m[1]); ul.appendChild(li); }
      else { ul = null; var p = el("p"); inline(p, line); box.appendChild(p); }
    });
    return box;
  }

  // ---------- result rows ----------
  function row(item, opts) {
    var a = el("a", "src" + (opts.cls ? " " + opts.cls : ""));
    a.href = item.url; a.target = "_blank"; a.rel = "noopener";
    var h = el("div", "h");
    if (opts.n) h.appendChild(el("span", "n", "[" + opts.n + "]"));
    h.appendChild(el("b", null, item.title || item.url));
    a.appendChild(h);
    var m = el("div", "meta");
    m.appendChild(el("span", "site", item.siteName));
    if (item.cat) m.appendChild(el("span", "cat", cfg.catLabels[item.cat] || item.cat));
    if (item.season) m.appendChild(el("span", null, "Season " + item.season));
    var ago = item.lm ? D4.ago(item.lm) : ""; if (ago) m.appendChild(el("span", null, "updated " + ago));
    if (opts.reason) m.appendChild(el("span", "reason", opts.reason));
    a.appendChild(m);
    return a;
  }
  function siteName(k) { return cfg.sites[k] ? cfg.sites[k].name : k; }
  function fromEntry(r) { var e = r.e; return { url: e.url, title: e.title, cat: e.cat, lm: e.lm, season: e.s, siteName: siteName(e.site) }; }
  function list(title, rows) {
    var w = el("div"); w.appendChild(el("div", "sect", title));
    var l = el("div", "list"); rows.forEach(function (r) { l.appendChild(r); }); w.appendChild(l); return w;
  }
  function msg(text, warn) { var c = el("div", "card" + (warn ? " warn" : ""), text); return c; }

  // ---------- ask ----------
  async function ask(q) {
    var out = $("out"); out.innerHTML = "";
    if (!state.idx || !state.idx.entries.length) { out.appendChild(msg(state.indexError || "The page index is empty. Run the \"Build D4 index\" action in GitHub once (see README), then reload the app.", true)); return; }
    var found = D4.search(state.idx, q, cfg, { cat: state.tab });
    if (!found.results.length) {
      out.appendChild(msg("No matching pages" + (state.tab !== "all" ? " in this tab. Try the All tab or fewer words." : ". Try fewer or different words (for example the skill or item name only)."), true));
      return;
    }
    var picks = D4.pick(found.results, cfg);
    var pickedUrls = {}; picks.forEach(function (p) { pickedUrls[p.e.url] = 1; });
    var rest = found.results.filter(function (r) { return !pickedUrls[r.e.url]; }).slice(0, 8);
    var restRows = function () { return rest.length ? list("More matching pages", rest.map(function (r) { return row(fromEntry(r), {}); })) : null; };

    var base = apiBase(), my = ++state.run;
    if (!base) {
      out.appendChild(msg("Showing matching pages. To get a written answer here, add your Worker URL in settings (gear icon)."));
      out.appendChild(list("Best matches", picks.map(function (p, i) { return row(fromEntry(p), { n: i + 1 }); })));
      var rr = restRows(); if (rr) out.appendChild(rr);
      return;
    }
    var ld = el("div", "card loading"); ld.appendChild(el("div", "spin")); ld.appendChild(el("span", null, "Reading " + picks.length + " pages... (10-20 seconds)"));
    out.appendChild(ld);
    var matchHolder = el("div"); matchHolder.appendChild(list("Best matches", picks.map(function (p, i) { return row(fromEntry(p), { n: i + 1 }); }))); out.appendChild(matchHolder);
    $("go").disabled = true;
    try {
      var r = await fetch(base + "/ask", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q: q, season: state.idx.season, urls: picks.map(function (p) { return { url: p.e.url, title: p.e.title }; }) })
      });
      var data = await r.json();
      if (my !== state.run) return;
      if (!r.ok) throw new Error(data.error || ("HTTP " + r.status));
      if (data.v) { state.backend = data.v; renderVersion(); }
      out.innerHTML = "";
      if (data.answer) {
        var card = el("div", "card"); card.appendChild(renderAnswer(data.answer));
        var n = data.sources.length;
        card.appendChild(el("div", "note", "Based on " + n + " page" + (n === 1 ? "" : "s") + (state.idx.season ? " \u00B7 Season " + state.idx.season : "") + (data.model ? " \u00B7 " + data.model.split("/").pop() : "") + (data.note ? " \u00B7 " + data.note : "")));
        out.appendChild(card);
      } else {
        out.appendChild(msg(data.note || "No answer.", true));
      }
      var byUrl = {}; picks.forEach(function (p) { byUrl[p.e.url] = fromEntry(p); });
      var used = (data.sources || []).map(function (s) { var it = byUrl[s.url] || { url: s.url, siteName: s.site }; it = Object.assign({}, it, { title: s.title || it.title }); if (s.season) it.season = s.season; return row(it, { n: s.n, cls: "used" }); });
      if (used.length) out.appendChild(list("Sources used", used));
      var skip = (data.skipped || []).map(function (s) { var it = byUrl[s.url] || { url: s.url, siteName: s.site, title: s.title }; return row(it, { cls: "skipped", reason: s.reason }); });
      if (skip.length) out.appendChild(list("Skipped", skip));
      var rr2 = restRows(); if (rr2) out.appendChild(rr2);
      if (data.debug && data.debug.length) { var dt = el("details"); dt.appendChild(el("summary", null, "Technical details")); dt.appendChild(el("pre", "note", data.debug.join("\n"))); out.appendChild(dt); }
    } catch (e) {
      if (my !== state.run) return;
      out.innerHTML = "";
      out.appendChild(msg("Could not get a written answer: " + (e && e.message ? e.message : e) + ". The matching pages are listed below; check the Worker URL in settings.", true));
      out.appendChild(list("Best matches", picks.map(function (p, i) { return row(fromEntry(p), { n: i + 1 }); })));
      var rr3 = restRows(); if (rr3) out.appendChild(rr3);
    } finally { if (my === state.run) $("go").disabled = false; }
  }

  // ---------- quick links ----------
  function allLinks() {
    var l = Object.keys(cfg.sites).map(function (k) { return { id: k, name: cfg.sites[k].name, home: cfg.sites[k].home, note: cfg.sites[k].note }; });
    return l.concat(cfg.extraLinks);
  }
  function tile(s) {
    var pinned = state.pins.indexOf(s.id) !== -1;
    var a = el("a", "tile", s.name); a.href = s.home; a.target = "_blank"; a.rel = "noopener";
    a.appendChild(el("small", null, s.note));
    var b = el("button", "pin" + (pinned ? " on" : ""), pinned ? "\u2605" : "\u2606");
    b.type = "button"; b.setAttribute("aria-label", "Pin " + s.name);
    b.onclick = function (ev) { ev.preventDefault(); ev.stopPropagation(); var i = state.pins.indexOf(s.id); if (i === -1) state.pins.push(s.id); else state.pins.splice(i, 1); save("d4hub.pins", state.pins); renderTiles(); };
    a.appendChild(b); return a;
  }
  function renderTiles() {
    var links = allLinks(), p = $("pins"); p.innerHTML = "";
    var pinned = links.filter(function (s) { return state.pins.indexOf(s.id) !== -1; });
    if (!pinned.length) p.appendChild(el("div", "empty", "Open \"All sites\" and tap \u2606 to pin favorites here."));
    pinned.forEach(function (s) { p.appendChild(tile(s)); });
    var all = $("all"); all.innerHTML = ""; links.forEach(function (s) { all.appendChild(tile(s)); });
  }

  function renderVersion() {
    $("ver").textContent = "Diablo IV Hub v" + cfg.appVersion + (state.backend ? " (backend v" + state.backend + ")" : "") + " \u00B7 Created by " + cfg.creator;
  }

  // ---------- start ----------
  $("gear").onclick = function () { toggleSettings(); };
  $("saveApi").onclick = function () {
    var v = $("api").value.trim();
    if (v && !/^https:\/\//i.test(v)) { $("apiMsg").textContent = "The URL must start with https://"; return; }
    save("d4hub.api", v); $("apiMsg").textContent = v ? "Saved." : "Cleared.";
  };
  $("form").addEventListener("submit", function (e) { e.preventDefault(); var q = $("q").value.trim(); if (!q) return; $("q").blur(); ask(q); });

  renderTabs(); renderTiles(); renderVersion(); renderBadges();
  fetch(cfg.indexUrl, { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
    .then(function (data) { state.idx = D4.loadIndex(data, cfg); renderBadges(); })
    .catch(function (e) { state.idx = null; state.indexError = "Could not load the page index (" + e.message + ")"; renderBadges(); });

  if ("serviceWorker" in navigator) window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
})();
