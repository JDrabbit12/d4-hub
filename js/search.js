/* SEARCH - finds the best matching pages in the daily index. No network, no UI. Created by JDrabbit. */
(function (root) {
  var D4 = root.D4 = root.D4 || {};

  // words that carry no meaning for matching
  var STOP = {}; "the a an and or for of to in on with is are was how what which who where when why do does can i my me best good new top get find about please show tell".split(" ").forEach(function (w) { STOP[w] = 1; });
  // words that only hint at what you want (they steer ranking, but a page does not need to contain them)
  var SOFT = {}; "drop drops dropped farm farming location locations map build builds guide guides tier list stats stat requirement requirements".split(" ").forEach(function (w) { SOFT[w] = 1; });

  function norm(w) {
    w = w.toLowerCase().replace(/[^a-z0-9']/g, "");
    if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) w = w.slice(0, -1);
    return w;
  }
  function split(s) { return s.toLowerCase().replace(/[^a-z0-9' ]+/g, " ").split(/\s+/).filter(Boolean); }

  D4.parseQuery = function (q, cfg) {
    var raw = String(q || "").toLowerCase().replace(/\bseason\s*\d+\b/g, " ").replace(/\bs\d{1,2}\b/g, " ");
    var req = [], soft = [], intents = {}, extra = [];
    split(raw).forEach(function (w) {
      var n = norm(w);
      Object.keys(cfg.intents).forEach(function (cat) {
        if (cfg.intents[cat].indexOf(w) !== -1 || cfg.intents[cat].indexOf(n) !== -1) intents[cat] = 1;
      });
      (cfg.synonyms[w] || cfg.synonyms[n] || []).forEach(function (x) { extra.push(norm(x)); });
      if (STOP[w] || STOP[n] || n.length < 2) return;
      if (SOFT[w] || SOFT[n]) { soft.push(n); return; }
      req.push(n);
    });
    return { req: req, soft: soft, extra: extra, intents: intents };
  };

  // Turn data/index.json into searchable entries
  D4.loadIndex = function (data, cfg) {
    var meta = (data && data.meta) || {};
    var hosts = {};
    Object.keys(cfg.sites).forEach(function (k) { hosts[k] = cfg.sites[k].host; });
    var entries = ((data && data.items) || []).map(function (a) {
      var path = a[1], title = a[2] || "";
      var slug; try { slug = decodeURIComponent(path); } catch (e) { slug = path; }
      var ws = split(slug.replace(/[-_\/+]/g, " ") + " " + title).map(norm);
      var set = {}; ws.forEach(function (w) { set[w] = 1; });
      return { site: a[0], path: path, url: "https://" + (hosts[a[0]] || a[0]) + path, title: title, cat: a[3], lm: a[4] || "", s: a[5] || 0, set: set, h: " " + ws.join(" ") + " ", n: ws.length };
    });
    return { entries: entries, meta: meta, season: cfg.forceSeason || meta.season || 0 };
  };

  function ageDays(lm, now) { if (!lm) return null; var t = Date.parse(lm); return isNaN(t) ? null : (now - t) / 864e5; }

  // opts: {cat: "all"|"build"|..., limit}
  D4.search = function (idx, q, cfg, opts) {
    opts = opts || {};
    var pq = D4.parseQuery(q, cfg), now = opts.now || Date.now();
    if (!pq.req.length && !pq.soft.length) return { results: [], pq: pq };
    var must = pq.req.length ? pq.req : pq.soft;
    var run = function (need) {
      var out = [];
      for (var i = 0; i < idx.entries.length; i++) {
        var e = idx.entries[i];
        if (opts.cat && opts.cat !== "all" && e.cat !== opts.cat) continue;
        if (e.cat === "other" && opts.cat !== "all") continue;
        if (idx.season && e.s && e.s < idx.season) continue;                 // title names an older season
        var age = ageDays(e.lm, now);
        if (e.cat === "build" && age !== null && age > cfg.buildMaxAgeDays) continue; // build pages not touched this season
        var hit = 0, pts = 0;
        for (var j = 0; j < must.length; j++) {
          var t = must[j];
          if (e.set[t]) { hit++; pts += 3; } else if (t.length > 3 && e.h.indexOf(t) !== -1) { hit++; pts += 1.5; }
        }
        if (hit < need) continue;
        pq.soft.concat(pq.extra).forEach(function (t) { if (e.set[t]) pts += 1; });
        Object.keys(pq.intents).forEach(function (c) { if (e.cat === c) pts += 2; });
        if (age !== null) pts += age <= 30 ? 2 : age <= 90 ? 1 : 0;
        if (idx.season && e.s === idx.season) pts += 2;
        pts -= e.n * 0.04;                                                    // prefer focused pages
        out.push({ e: e, score: pts });
      }
      return out;
    };
    var need = must.length <= 2 ? must.length : Math.ceil(must.length * 0.6);
    var res = run(need);
    var loose = false;
    if (!res.length && need > 1) { res = run(1); loose = true; }
    res.sort(function (a, b) { return b.score - a.score; });
    return { results: res.slice(0, opts.limit || 40), pq: pq, loose: loose };
  };

  // Choose the pages to read: best first, but at most cfg.perSite per site so answers mix sources
  D4.pick = function (results, cfg) {
    var per = {}, out = [];
    for (var i = 0; i < results.length && out.length < cfg.maxPagesToRead; i++) {
      var e = results[i].e;
      if (per[e.site] >= cfg.perSite) continue;
      per[e.site] = (per[e.site] || 0) + 1;
      out.push(results[i]);
    }
    return out;
  };

  D4.ago = function (lm, now) {
    var a = ageDays(lm, now || Date.now());
    if (a === null) return "";
    if (a < 1.5) return "today";
    if (a < 60) return Math.round(a) + "d ago";
    return Math.round(a / 30) + "mo ago";
  };
})(typeof window !== "undefined" ? window : globalThis);
