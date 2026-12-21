/* CONFIG - names, tabs, sites and rules. Change things here without touching the logic. Created by JDrabbit. */
window.D4 = window.D4 || {};
D4.config = {
  appVersion: "4.0",
  creator: "JDrabbit",
  indexUrl: "data/index.json",
  defaultApi: "",          // paste your Worker URL here to preset it (optional)
  forceSeason: 0,          // e.g. 16 to pin the season; 0 = use the season the index detected
  buildMaxAgeDays: 120,    // build/tier pages not updated for this long are hidden
  maxPagesToRead: 6,       // pages sent to the AI per question
  perSite: 2,              // at most this many pages per site go to the AI (keeps answers varied)

  // Tabs shown under the search box. "k" must match a category made by tools/build-index.mjs.
  tabs: [
    { k: "all",      label: "All" },
    { k: "build",    label: "Builds" },
    { k: "skill",    label: "Skills" },
    { k: "gear",     label: "Gear & items" },
    { k: "talisman", label: "Talisman" },
    { k: "paragon",  label: "Paragon" },
    { k: "quest",    label: "Quests" },
    { k: "location", label: "Locations" },
  ],
  catLabels: { build: "Build", skill: "Skill", gear: "Gear", talisman: "Talisman", paragon: "Paragon", quest: "Quest", location: "Location", season: "Season", other: "Page" },

  // Words in a question that hint at a category (used to rank results)
  intents: {
    build:    ["build", "tier", "leveling", "endgame", "meta", "rotation"],
    skill:    ["skill", "passive", "ability", "spell", "tree"],
    gear:     ["unique", "aspect", "affix", "item", "stat", "rune", "gem", "mythic", "legendary", "set", "gear", "tempering", "drop", "drops"],
    talisman: ["talisman", "charm", "seal", "horadric"],
    paragon:  ["paragon", "glyph", "board"],
    quest:    ["quest", "campaign", "walkthrough", "bounty"],
    location: ["location", "where", "map", "helltide", "dungeon", "altar", "waypoint", "boss", "farm", "farming", "find", "chest", "drop", "drops"],
  },
  // Extra words searched when a word is used (e.g. "drop" also looks for farm/location pages)
  synonyms: { drop: ["farm", "location"], drops: ["farm", "location"], stats: ["stat", "affix"], charms: ["charm", "talisman"], glyphs: ["glyph", "paragon"], leveling: ["levelling"] },

  sites: {
    maxroll:    { host: "maxroll.gg", name: "Maxroll",    home: "https://maxroll.gg/d4",                   note: "Builds, planner, guides" },
    icyveins:   { host: "www.icy-veins.com", name: "Icy Veins",  home: "https://www.icy-veins.com/d4/",           note: "Builds & class guides" },
    mobalytics: { host: "mobalytics.gg", name: "Mobalytics", home: "https://mobalytics.gg/diablo-4",          note: "Builds, tier lists" },
    wowhead:    { host: "www.wowhead.com", name: "Wowhead",    home: "https://www.wowhead.com/diablo-4",        note: "Items, uniques, database" },
    fextralife: { host: "diablo4.wiki.fextralife.com", name: "Fextralife", home: "https://diablo4.wiki.fextralife.com/",    note: "Wiki: items, quests, maps" },
  },
  // Extra quick links (not searched)
  extraLinks: [
    { id: "d4builds", name: "D4Builds",  home: "https://d4builds.gg/",                          note: "Build planner" },
    { id: "blizzard", name: "Blizzard",  home: "https://news.blizzard.com/en-us/diablo4",       note: "Patch notes, news" },
    { id: "reddit",   name: "r/diablo4", home: "https://www.reddit.com/r/diablo4/",             note: "Community threads" },
  ],
  defaultPins: ["maxroll", "icyveins", "wowhead"],
};
