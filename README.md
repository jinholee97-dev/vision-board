# Vision Board

A personal vision board: pages, categories, goals with steps, photos, words and notes.
It runs entirely in the browser and keeps its data on the device.

- `docs/` is the finished app, served by GitHub Pages.
- `src/` is the code it is built from.

## Install

Open the GitHub Pages address, then:

- **iPhone:** Safari, Share, Add to Home Screen.
- **Computer:** Chrome or Edge, the install icon in the address bar.

Use **Back up** and **Restore** in the app to move a board between devices.

## Build

```
node src/build.js              # writes src/app.js and claude-version.html
node src/build-standalone.js   # writes docs/index.html, sw.js and the manifest
```
