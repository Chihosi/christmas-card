# 星光圣诞贺卡 · The Christmas Wish

[简体中文](README.md) · **English**

> A 3D Christmas card that moves: open the envelope → a reindeer circles the tree trailing fireworks → fireworks spell your message across the night sky → open the gift box for a handwritten letter, polaroids, scratch-off coupons and a winter wish list.

Pure static, zero build dependencies. Clone it, edit one config file, and it becomes a card that belongs only to you.

![license](https://img.shields.io/badge/license-MIT-blue.svg)
![three.js](https://img.shields.io/badge/three.js-r170-2b2b2b.svg)
![build](https://img.shields.io/badge/build-none-brightgreen.svg)
![offline](https://img.shields.io/badge/offline-ready-brightgreen.svg)

> 📌 **Every piece of text and every photo in this repository is sample data**, included to show what the card looks like. Replace them with your own before using it or deploying it publicly.

> ℹ️ The in-depth docs under `docs/` are currently written in Chinese only. This README covers everything you need to run, customize and deploy the card.

---

## Contents

- [What you'll see](#what-youll-see)
- [Quick start](#quick-start)
- [Make it yours](#make-it-yours)
- [Deploy](#deploy)
- [Package it as an offline bundle](#package-it-as-an-offline-bundle)
- [Project structure](#project-structure)
- [Tests](#tests)
- [FAQ](#faq)
- [License](#license)

---

## What you'll see

The whole flow takes about two minutes and stays interactive the entire time:

1. **Open the letter** — a wax-sealed envelope lights up in the snowy night; click to break the seal
2. **Parade** — the reindeer runs around the tree while fireworks rise and burst
3. **Summit text** — the reindeer reaches the top, fireworks burst one after another and spell `finaleText` in the sky; once the whole line is fully formed it holds together and fades out together, and it can be replayed as many times as you like
4. **Open the gift box** — a handwritten letter, a polaroid album, scratch-off coupons, a winter wish list
5. **Free play** — light up ornaments, sparklers, hearts, wishing stars, a paper-plane mailbox, star-lamp wishes

| | |
|---|---|
| **3D scene** | Tree, reindeer, snowfall and starry sky, all rendered in real time with three.js |
| **Fireworks** | Layered particles (ascent trail / burst flash / shockwave ring / core + sparks + stardust), five burst types, and a rhythm that alternates between dense and sparse |
| **Two modes** | Lover edition / general edition, switched with one click |
| **Visual editor** | Change the text, photos and music from a form in the browser — no JSON required |
| **Fully offline** | three.js ships in `vendor/`, so it runs with no network; every glow texture is generated procedurally |
| **Mobile-friendly** | The layout adapts on narrow screens and touch targets are at least 44px |
| **Accessible** | Dialogs close with Esc and manage focus, hidden layers use `inert`, and `prefers-reduced-motion` shows the final state directly |

---

## Quick start

**You need**: any modern browser (Chrome / Edge / Safari / Firefox).
**You don't need**: Node, Python, or any build tooling (the Windows launcher uses the PowerShell that ships with the system).

> ⚠️ **You cannot simply double-click `index.html`.** The page uses ES modules, and browsers block module scripts under the `file://` protocol — the result is a blank page. Start a local server with any of the options below.

### Windows

Double-click **`start.bat`** and your browser will open <http://127.0.0.1:8766/>.

To change the content, double-click **`编辑贺卡.bat`** (opens the visual editor). When you are done, double-click `停止服务.bat`, or just close the black console window.

> The three `.bat` files have Chinese names: `编辑贺卡.bat` = "edit card", `停止服务.bat` = "stop server". If your system cannot open them, use `serve.py` below instead — it works on Windows too.

### macOS / Linux

```bash
python3 serve.py
```

Then open the address printed in the terminal (default <http://127.0.0.1:8766/>).

### Any system (the easiest option)

From the project root:

```bash
python3 -m http.server 8766
```

Then visit <http://127.0.0.1:8766/>. This does not depend on any script in the repository.

### Preview on a phone

`serve.py` also listens on your local network and prints `same Wi-Fi: http://<your LAN IP>:8766`. Connect your phone to the same Wi-Fi and open that address.

---

## Make it yours

**Only one file to edit: `card-config.js`.** Save it, refresh the page, done.

| What you want to change | How |
|---|---|
| Recipient, signature, greeting, anniversary | `to` / `from` / `msg` / `anniversary` |
| The text the fireworks spell at the summit | `finaleText` (2–8 characters recommended; Chinese and English both work) |
| The handwritten letter | `letterTitle` / `letterParagraphs` |
| Coupons, wish list, whispers | `coupons` / `checklist` / `whispers` |
| The 4 polaroids | Replace `photos/0.jpg` ~ `photos/3.jpg`; edit the text in `polaroids[].caption` / `note` |
| Background music | Put a `bgm.mp3` in the root folder, then set `bgm` to `"./bgm.mp3"` |
| Lover / general mode | `mode`: `"lover"` or `"general"` |

Delete a field and it falls back to the default sample text of that mode in `presets.js`; an empty string is an intentional blank (for example, to hide the anniversary seal).

Don't want to hand-write JSON? Double-click **`编辑贺卡.bat`** and save from the visual editor.

📖 Full field reference: [docs/定制指南.md](docs/定制指南.md) (Chinese)
🖼 What is sample data and how to replace it: [docs/示例内容说明.md](docs/示例内容说明.md) (Chinese)

---

## Deploy

This is a pure static site, so it can be hosted on any static hosting service: GitHub Pages, Netlify, Vercel, object storage, or your own Nginx.

> ⚠️ **Do not upload the editor or the local server scripts**: `editor.html`, `serve.ps1`, `serve.py`, `stop-server.ps1`, `*.bat`. They are only useful when editing content locally; on a public deployment they add nothing and expose the editor to everyone.

Step-by-step instructions (including GitHub Pages): **[docs/部署指南.md](docs/部署指南.md)** (Chinese).

---

## Package it as an offline bundle

Want to send the card as files instead of a website?

```bash
python tools/build.py
```

This produces `dist/christmas-card/` and `dist/christmas-card.zip`: only the files needed to run, with fixed ZIP timestamps so the archive is reproducible. The recipient unzips it and starts a local server.

---

## Project structure

```
.
├── index.html              The card page
├── editor.html             Visual editor (used locally to change content)
├── card-config.js          ★ The only file you need to edit
├── app.js                  Main logic (scene, interaction, gift box, accessibility)
├── audio.js                Sound effects and background music
├── parade-fireworks.js     Parade fireworks and summit text fireworks
├── presets.js              Default sample text for both modes
├── island.js / materials.js / ornaments.js / reindeer.js / envelope-material.js
│                           3D scene modules
├── styles.css              All styles (including mobile and accessibility)
├── photos/                 4 placeholder photos (generated by tools/make-placeholders.py)
├── vendor/                 three.js r170 and its addons (works offline) + LICENSE
├── docs/                   Customization, sample-data and deployment guides (Chinese)
├── tests/run-tests.mjs     Offline regression tests (zero dependencies, Node 18+)
├── tools/
│   ├── build.py            Build the offline distribution bundle
│   └── make-placeholders.py Generate the placeholder photos
├── serve.py / serve.ps1 / stop-server.ps1   Local server
├── start.bat / 编辑贺卡.bat / 停止服务.bat   Windows double-click entry points
├── README.md / README.en.md Chinese and English READMEs (this file / 中文)
├── LICENSE                 MIT
└── .gitignore
```

---

## Tests

```bash
node tests/run-tests.mjs
```

Zero third-party dependencies; Node 18+ is all you need. 10 groups, 103 assertions covering:

- JS syntax and config merging
- Fireworks logic and performance
- Static security assertions
- Asset integrity
- Fireworks visual enhancements and rhythm scenarios
- Consistency between the summit replay and the main flow
- Timing of the fully-formed text line
- Narrow-screen polaroid layout

The tests load the real `vendor/three.module.js` to render fireworks and assert against the real choreography parameters, rather than checking on paper.

---

## FAQ

**Blank page after double-clicking `index.html`?**
Browsers block ES modules under `file://`. Start a local server using any option in [Quick start](#quick-start).

**Swapping a photo does nothing / throws an error?**
Clicking a frame in the editor writes into the `photos/` folder, which requires the local server to be running. On a static deployment (such as GitHub Pages) you can only change photos by replacing the files.

**There is a `bgm.mp3` 404 in the console?**
Expected. The repository ships no audio, so the page probes once for `bgm.mp3` and falls back to the built-in procedural piano when it is missing. Playback is not affected.

**Does it work offline?**
Yes. three.js is vendored and all textures are generated procedurally. Only the fonts come from Google Fonts (loaded non-blocking); offline they degrade to system fonts and neither the animation nor any feature is affected. For strictly zero external requests, delete the 3 `<link>` lines in the `<head>` of `index.html`.

**Progress and wishes are gone after switching devices?**
Lit ornaments, favorites and wishes are stored in the browser's localStorage / IndexedDB. They stay on that machine and that browser and are not synced to other devices.

**Can I change the port?**
The default port 8766 is hardcoded in several scripts; see [docs/定制指南.md](docs/定制指南.md) (Chinese).

---

## License

The code in this project is licensed under **[MIT](LICENSE)**.

### Third-party components

| Component | Purpose | License |
|---|---|---|
| [three.js](https://github.com/mrdoob/three.js) r170 | 3D rendering (`vendor/`, with addons) | MIT, see `vendor/LICENSE` |
| Google Fonts: Cinzel, Great Vibes, Ma Shan Zheng, Noto Serif SC, Playfair Display | Page fonts (loaded from a CDN) | SIL Open Font License 1.1 |

The placeholder images under `photos/` are generated by `tools/make-placeholders.py`. They contain no real people, real places or third-party material, and are distributed with the repository under MIT.

**About music**: the repository contains no audio. Please only use music you recorded yourself, have licensed, or that is explicitly free to use; do not put commercial recordings in a public repository or a public deployment.
