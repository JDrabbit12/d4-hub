DIABLO IV HUB v4.0  -  created by JDrabbit
==========================================
How it works now
  1. A GitHub Action builds a list ("index") of Diablo 4 pages from Maxroll, Icy Veins, Mobalytics, Wowhead
     and Fextralife every day, tags each page (build / skill / gear / talisman / paragon / quest / location)
     and detects the current season. Old-season pages are left out.
  2. The app searches that index instantly (no Bing, no blocking), picks the best pages.
  3. The Worker reads those pages, drops any that are from an older season, and the AI writes the answer.
  Without the Worker the app still works: it shows the best matching pages.

FILES
  index.html               page skeleton
  css/theme.css            COLORS, FONTS, ROUNDNESS  <- edit this to re-skin the app
  css/app.css              LAYOUT of the parts (cards, tabs, lists)
  js/config.js             tabs, sites, words, rules  <- add/remove tabs and sites here
  js/search.js             the search logic
  js/app.js                screens and behavior
  data/index.json          the daily index (made by the Action, do not edit)
  data/settings.json       {"forceSeason": 16} pins the season if auto-detect is wrong
  tools/build-index.mjs    the index builder
  .github/workflows/build-index.yml   runs the builder every day
  worker/worker.js         goes into Cloudflare (NOT needed in GitHub)
  sw.js, manifest.json, icons/   app install files

SETUP (one time, about 10 minutes)
A. GitHub
  1. Upload everything EXCEPT the worker folder to your repo (keep the folders; replace old files).
     The hidden-looking folder ".github" must be included. If your upload skips it, in GitHub use
     Add file > Create new file, type  .github/workflows/build-index.yml  as the name, and paste the file contents.
     Files with the same name are replaced. The old single-file index.html is replaced by the new one.
  2. Repo > Settings > Actions > General > "Workflow permissions" > choose "Read and write permissions" > Save.
  3. Repo > Actions tab > "Build D4 index" > "Run workflow" (green button). Wait 3-8 minutes.
     When it finishes, data/index.json in the repo is filled. (It then runs by itself every day.)
  4. Open the app. The top should show: Season 16 | N pages | updated ...
     Tap the gear icon: "Index report" shows how many pages each site gave.
B. Cloudflare Worker (replace the old code)
  1. Cloudflare > Workers & Pages > your d4-hub-api > Edit code > delete all > paste worker/worker.js > Deploy.
  2. Keep the Workers AI binding named AI (already set). Nothing else is needed.
  3. In the app: gear icon > paste the Worker URL > Save (only if not saved before).
C. iPhone: close the app fully and reopen so it loads the new files.

IF SOMETHING LOOKS WRONG
  - Index report shows "nothing found" for a site: send me a screenshot of the Actions log (or the gear report).
    Some sites may hide their page lists; I can add other sources for that site.
  - Wrong season badge: put {"forceSeason": 16} in data/settings.json and run the Action again, or set forceSeason in js/config.js.

CUSTOMIZE LATER
  Colors/fonts: css/theme.css.   Tabs/sites/words: js/config.js.   Layout: css/app.css.
