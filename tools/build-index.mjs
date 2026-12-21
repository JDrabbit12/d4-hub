// D4 Hub index builder. Created by JDrabbit.
// Runs daily in GitHub Actions (free). Collects the Diablo 4 pages of each site from their sitemaps
// (falls back to hub pages), tags each page with a category, detects the current season,
// and writes data/index.json which the app searches instantly.
//
// Run locally:  node tools/build-index.mjs
// Optional:     FORCE_SEASON=16 node tools/build-index.mjs   (or put {"forceSeason":16} in data/settings.json)

import fs from "node:fs/promises";
import zlib from "node:zlib";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

export const SITES = {
  maxroll:    { name: "Maxroll",    host: "maxroll.gg",                  prefix: "/d4/",         childHint: /d4|diablo/i,
                sitemaps: ["https://maxroll.gg/sitemap_index.xml", "https://maxroll.gg/sitemap.xml"],
                hubs: ["https://maxroll.gg/d4", "https://maxroll.gg/d4/build-guides", "https://maxroll.gg/d4/tierlists", "https://maxroll.gg/d4/items"] },
  icyveins:   { name: "Icy Veins",  host: "www.icy-veins.com",           prefix: "/d4/",         childHint: /d4|diablo/i,
                sitemaps: ["https://www.icy-veins.com/sitemap.xml", "https://www.icy-veins.com/sitemap_index.xml"],
                hubs: ["https://www.icy-veins.com/d4/guides/", "https://www.icy-veins.com/d4/", "https://www.icy-veins.com/d4/news/"] },
  mobalytics: { name: "Mobalytics", host: "mobalytics.gg",               prefix: "/diablo-4/",   childHint: /diablo/i,
                sitemaps: ["https://mobalytics.gg/sitemap.xml", "https://mobalytics.gg/sitemap_index.xml"],
                hubs: ["https://mobalytics.gg/diablo-4", "https://mobalytics.gg/diablo-4/builds", "https://mobalytics.gg/diablo-4/guides"] },
  wowhead:    { name: "Wowhead",    host: "www.wowhead.com",             prefix: "/diablo-4/",   childHint: /diablo|d4/i,
                sitemaps: ["https://www.wowhead.com/sitemap.xml"],
                hubs: ["https://www.wowhead.com/diablo-4", "https://www.wowhead.com/diablo-4/guides"] },
  fextralife: { name: "Fextralife", host: "diablo4.wiki.fextralife.com", prefix: "/",            childHint: null,
                sitemaps: ["https://diablo4.wiki.fextralife.com/sitemap.xml"],
                hubs: ["https://diablo4.wiki.fextralife.com/Diablo+4+Wiki"] },
};

const LIMITS = { sitemapFiles: 80, perSite: 6000, enrich: 500, enrichPerSite: 150, hubFetches: 40 };

let F = globalThis.fetch;
export function setFetch(fn) { F = fn; }

async function getText(url, timeout = 20000) {
  const res = await F(url, { headers: { "User-Agent": UA, "Accept": "text/html,application/xml,text/xml,*/*" }, signal: AbortSignal.timeout(timeout), redirect: "follow" });
  if (!res.ok) throw new Error("HTTP " + res.status);
  if (/\.gz(\?|$)/i.test(url)) return zlib.gunzipSync(Buffer.from(await res.arrayBuffer())).toString("utf8");
  return await res.text();
}
function decode(s) { return s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&nbsp;/g, " "); }
function stripTags(s) { return decode(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim(); }

// ---- sitemaps ----
export function parseSitemap(xml) {
  const isIndex = /<sitemapindex/i.test(xml);
  const out = [];
  const rx = /<(url|sitemap)>([\s\S]*?)<\/\1>/gi;
  let m;
  while ((m = rx.exec(xml))) {
    const loc = (m[2].match(/<loc>\s*([\s\S]*?)\s*<\/loc>/i) || [])[1];
    if (!loc) continue;
    const lm = (m[2].match(/<lastmod>\s*([\s\S]*?)\s*<\/lastmod>/i) || [])[1] || "";
    out.push({ loc: decode(loc.replace(/<!\[CDATA\[|\]\]>/g, "")).trim(), lastmod: lm.slice(0, 10) });
  }
  return { isIndex, entries: out };
}
function sameHost(u, host) { return u.hostname.replace(/^www\./, "") === host.replace(/^www\./, ""); }
const SKIP_EXT = /\.(jpe?g|png|gif|webp|svg|xml|json|css|js|pdf|ico|mp4|webm)$/i;

function keepUrl(loc, site) {
  let u;
  try { u = new URL(loc); } catch (e) { return null; }
  if (!sameHost(u, site.host)) return null;
  if (!u.pathname.startsWith(site.prefix) || u.pathname === site.prefix) return null;
  if (SKIP_EXT.test(u.pathname)) return null;
  return u.pathname.replace(/\/+$/, "") || null;
}

async function discoverFromSitemaps(site, report) {
  const found = new Map(); // path -> lastmod
  let robots = "";
  try { robots = await getText("https://" + site.host + "/robots.txt", 10000); } catch (e) { report.notes.push("robots.txt: " + e.message); }
  const queue = [];
  for (const m of robots.matchAll(/^\s*sitemap:\s*(\S+)/gim)) queue.push(m[1]);
  for (const s of site.sitemaps) if (queue.indexOf(s) === -1) queue.push(s);
  const seen = new Set();
  let files = 0;
  while (queue.length && files < LIMITS.sitemapFiles && found.size < LIMITS.perSite * 3) {
    const url = queue.shift();
    if (seen.has(url)) continue;
    seen.add(url);
    let xml;
    try { xml = await getText(url); files++; } catch (e) { report.notes.push("sitemap " + url.slice(-50) + ": " + e.message); continue; }
    const sm = parseSitemap(xml);
    if (sm.isIndex) {
      let kids = sm.entries.map(e => e.loc);
      if (site.childHint && kids.length > 6) {
        const hinted = kids.filter(k => site.childHint.test(k));
        if (hinted.length) kids = hinted;
      }
      queue.push(...kids);
    } else {
      for (const e of sm.entries) {
        const p = keepUrl(e.loc, site);
        if (p && !found.has(p)) found.set(p, e.lastmod);
      }
    }
  }
  report.sitemapFiles = files;
  return found;
}

// ---- hub fallback ----
function extractLinks(html, base, site) {
  const out = new Map();
  const rx = /<a\s[^>]*href="([^"#]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = rx.exec(html))) {
    let u;
    try { u = new URL(decode(m[1]), base); } catch (e) { continue; }
    const p = keepUrl(u.href, site);
    if (!p) continue;
    const text = stripTags(m[2]).slice(0, 120);
    if (!out.has(p) || text.length > out.get(p).length) out.set(p, text);
  }
  return out;
}
async function discoverFromHubs(site, report) {
  const found = new Map();
  const titles = new Map();
  let fetches = 0;
  const fetchHub = async (u) => {
    if (fetches >= LIMITS.hubFetches) return [];
    fetches++;
    try {
      const links = extractLinks(await getText(u, 15000), u, site);
      for (const [p, t] of links) { if (!found.has(p)) found.set(p, ""); if (t && !titles.has(p)) titles.set(p, t); }
      return Array.from(links.keys());
    } catch (e) { report.notes.push("hub " + u.slice(-40) + ": " + e.message); return []; }
  };
  const level1 = [];
  for (const h of site.hubs) level1.push(...await fetchHub(h));
  // second level: short paths are usually section hubs (e.g. /d4/guides/uniques)
  const hubsLike = Array.from(new Set(level1)).filter(p => p.split("/").filter(Boolean).length <= 3).slice(0, LIMITS.hubFetches);
  for (const p of hubsLike) await fetchHub("https://" + site.host + p);
  return { found, titles };
}

// ---- classification ----
const CAT_RULES = [
  ["talisman", /^(talisman|charm|horadric|seal)$/],
  ["paragon",  /^(paragon|glyph|board)$/],
  ["quest",    /^(quest|campaign|walkthrough|bounty|storyline|story|cutscene|act)$/],
  ["location", /^(location|map|helltide|cellar|dungeon|altar|waypoint|zone|boss|farm|farming|chest|lair|stronghold|whisper|region|npc|vendor|cache|renown|strongholds|sanctuary|fields|hell|pit|undercity)$/],
  ["gear",     /^(unique|aspect|affix|item|rune|gem|mythic|legendary|set|gear|weapon|armor|ring|amulet|stat|sigil|tempering|masterworking|enchant|enchanting|socket|crafting|material|ancestral|helm|boots|gloves|pants|chest-armor|shield|offhand)$/],
  ["skill",    /^(skill|passive|ability|spell|skill-tree|specialization|spirit-hall|key-passive|book-of-the-dead|mastery)$/],
  ["build",    /^(build|builds|tier|tierlist|leveling|levelling|endgame|meta|rotation|setup)$/],
  ["season",   /^(season|patch|news|update|notes|ptr|expansion|roadmap)$/],
];
const CLASS_NAMES = ["barbarian", "druid", "necromancer", "rogue", "sorcerer", "spiritborn", "paladin", "warlock"];
export function slugWords(p) {
  return decodeURIComponent(p).toLowerCase().replace(/\.[a-z0-9]{2,5}$/, "").split(/[^a-z0-9']+/).filter(Boolean);
}
export function classify(p) {
  const words = slugWords(p);
  const set = new Set(words.map(w => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w)).concat(words));
  for (const [cat, re] of CAT_RULES) for (const w of set) if (re.test(w)) return cat;
  // a page named after a class + skill (e.g. whirlwind-barbarian-guide) is a build guide
  if (words.some(w => CLASS_NAMES.indexOf(w) !== -1) && words.some(w => w === "guide")) return "build";
  return "other";
}
export function humanTitle(p) {
  const seg = decodeURIComponent(p).split("/").filter(Boolean).pop() || "";
  return seg.replace(/[-_+]+/g, " ").replace(/\s+\d{3,}$/, "").replace(/\b\w/g, c => c.toUpperCase()).trim();
}

// ---- enrichment: real titles + season numbers (title/h1 only, so history mentions don't confuse us) ----
function seasonOf(text) {
  const m = Array.from(text.matchAll(/season\s*(?:of\s+[a-z' ]+\s*)?(\d{1,2})\b/gi)).map(x => +x[1]).filter(n => n > 0 && n < 100);
  return m.length ? Math.max(...m) : 0;
}
async function enrich(entries, report) {
  const pick = [];
  const perSite = {};
  const want = entries.filter(e => ["build", "talisman", "paragon", "season", "skill"].indexOf(e.cat) !== -1)
    .sort((a, b) => (b.lm || "").localeCompare(a.lm || ""));
  for (const e of want) {
    perSite[e.site] = (perSite[e.site] || 0);
    if (perSite[e.site] >= LIMITS.enrichPerSite || pick.length >= LIMITS.enrich) continue;
    perSite[e.site]++; pick.push(e);
  }
  let ok = 0, i = 0;
  const worker = async () => {
    while (i < pick.length) {
      const e = pick[i++];
      try {
        const html = (await getText("https://" + SITES[e.site].host + e.path, 15000)).slice(0, 400000);
        const t = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1];
        const h1 = (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1];
        const title = stripTags(t || h1 || "").replace(/\s*[|\u2013\u2014-]\s*(Maxroll|Icy Veins|Mobalytics|Wowhead|Fextralife)[^|]*$/i, "").slice(0, 110);
        if (title.length > 3) e.title = title;
        e.s = Math.max(seasonOf(title), seasonOf(stripTags(h1 || "")));
        ok++;
      } catch (err) { /* keep slug title */ }
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  report.enriched = ok;
  return pick.length;
}

function detectSeason(entries, forced) {
  if (forced) return { season: forced, how: "forced" };
  const count = {};
  const cutoff = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
  for (const e of entries) if (e.s && (!e.lm || e.lm >= cutoff)) count[e.s] = (count[e.s] || 0) + 1;
  const ranked = Object.entries(count).sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  if (!ranked.length) return { season: 0, how: "unknown" };
  return { season: +ranked[0][0], how: "most common in recently updated titles (" + ranked.slice(0, 3).map(r => "S" + r[0] + "x" + r[1]).join(", ") + ")" };
}

// ---- main ----
export async function buildIndex({ outFile, forceSeason } = {}) {
  const t0 = Date.now();
  const all = [];
  const meta = { built: new Date().toISOString(), sites: {} };
  for (const [key, site] of Object.entries(SITES)) {
    const report = { notes: [], count: 0, via: "sitemap" };
    let found = new Map(), titles = new Map();
    try { found = await discoverFromSitemaps(site, report); } catch (e) { report.notes.push("sitemap error: " + e.message); }
    if (found.size < 30) {
      report.via = found.size ? "sitemap+hubs" : "hubs";
      try { const h = await discoverFromHubs(site, report); for (const [p, lm] of h.found) if (!found.has(p)) found.set(p, lm); titles = h.titles; } catch (e) { report.notes.push("hub error: " + e.message); }
    }
    let list = Array.from(found, ([p, lm]) => ({ site: key, path: p, lm, cat: classify(p), title: titles.get(p) || humanTitle(p), s: 0 }));
    if (list.length > LIMITS.perSite) {
      list.sort((a, b) => (a.cat === "other") - (b.cat === "other") || (b.lm || "").localeCompare(a.lm || ""));
      list = list.slice(0, LIMITS.perSite);
    }
    report.count = list.length;
    report.byCat = list.reduce((m, e) => (m[e.cat] = (m[e.cat] || 0) + 1, m), {});
    meta.sites[key] = report;
    all.push(...list);
    console.log("[" + key + "] " + list.length + " pages via " + report.via + " " + JSON.stringify(report.byCat) + (report.notes.length ? "  notes: " + report.notes.slice(0, 3).join(" | ") : ""));
  }
  const enriched = await enrich(all, meta);
  console.log("enriched " + meta.enriched + "/" + enriched + " pages");
  const det = detectSeason(all, forceSeason);
  meta.season = det.season; meta.seasonHow = det.how; meta.count = all.length;
  console.log("season: " + det.season + " (" + det.how + ")");
  const items = all.map(e => [e.site, e.path, e.title, e.cat, e.lm || "", e.s || 0]);
  const out = { meta, items };
  if (outFile) {
    let prev = 0;
    try { prev = JSON.parse(await fs.readFile(outFile, "utf8")).items.length; } catch (e) {}
    if (items.length < 50 && prev > items.length) {
      console.error("Only " + items.length + " pages found; keeping the previous index (" + prev + " pages).");
      process.exitCode = 1;
      return out;
    }
    await fs.mkdir(path.dirname(outFile), { recursive: true });
    await fs.writeFile(outFile, JSON.stringify(out));
    console.log("wrote " + outFile + " (" + items.length + " pages) in " + Math.round((Date.now() - t0) / 1000) + "s");
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let forced = process.env.FORCE_SEASON ? +process.env.FORCE_SEASON : 0;
  try { const st = JSON.parse(await fs.readFile(path.join(ROOT, "data/settings.json"), "utf8")); if (!forced && st.forceSeason) forced = +st.forceSeason; } catch (e) {}
  await buildIndex({ outFile: path.join(ROOT, "data/index.json"), forceSeason: forced || 0 });
}
