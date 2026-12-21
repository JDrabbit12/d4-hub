D4 Hub - deploy on GitHub Pages
1. Create a new GitHub repo (e.g. d4-hub), Public.
2. Upload ALL files here (index.html, manifest.json, sw.js, icons folder) to the repo root.
3. Repo Settings > Pages > Source: "Deploy from a branch", Branch: main, folder: / (root). Save.
4. Wait ~1 minute, open https://YOUR-USERNAME.github.io/d4-hub/
5. iPhone: open in Safari > Share > Add to Home Screen.
   PC: open in Chrome/Edge > install icon in the address bar (or menu > Install).
To add sites: edit the SOURCES list near the bottom of index.html.
After editing, change CACHE = "d4hub-v1" to v2 in sw.js so devices refresh.
