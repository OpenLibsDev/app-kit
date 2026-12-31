# App-Kit

[![npm](https://img.shields.io/npm/v/@openlibsdev/app-kit?label=npm&color=0d6efd)](https://www.npmjs.com/package/@openlibsdev/app-kit) [![CI](https://github.com/OpenLibsDev/app-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/OpenLibsDev/app-kit/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-198754)](https://github.com/OpenLibsDev/app-kit/blob/main/LICENSE) [![Texts in 29 languages](https://img.shields.io/badge/texts-29_languages-6f42c1)](https://openlibs.dev/en/app/)

**The frame every OpenLibs app is built in: toolbar, undo and redo, journal, help, saving and opening projects, autosave, files between apps, 29 languages, light and dark themes, and the HTML template engine of the apps.**

[Demo page](demo/index.html) · [npm](https://www.npmjs.com/package/@openlibsdev/app-kit) · [All OpenLibs libraries](https://openlibs.dev/en/lib/) · [The apps](https://openlibs.dev/en/app/)

<a href="https://github.com/OpenLibsDev/app-kit/tree/main/demo">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/OpenLibsDev/app-kit/main/.github/screenshots/dark.png">
    <img src="https://raw.githubusercontent.com/OpenLibsDev/app-kit/main/.github/screenshots/light.png" alt="The App-Kit demo: a greeting card app built on App-Kit" width="880">
  </picture>
</a>

Every app on [openlibs.dev](https://openlibs.dev) is its library plus an interface built on App-Kit: the app writes only its own part, App-Kit gives the rest the same in every app —

- the frame: a title bar, a toolbar that is one line (it scrolls sideways on a phone), the "Settings" and "Result" cards, the windows, a button that jumps between the settings and the result;
- narrow screens: nothing goes past the side; a row of joined choices (`.btn-group.w-100`) whose words do not fit on one line shows its choices one under another;
- texts in 29 languages (`data-i18n` keys in the markup), `<html lang dir>` and right-to-left pages, a change of language without a reload;
- undo and redo of the app's state (Ctrl+Z / Ctrl+Y), the project file (save and open), an autosave in the browser and "Restore";
- the Journal (what happened, with a copy and a filter), the Instructions window, the heading and lead of the app;
- "Read aloud" with the browser's voices: the Instructions window reads itself, and `app.readAloud(button, { blocks })` reads what the app shows (it loads [Text-To-Speech](https://openlibs.dev/en/lib/text-to-speech/) by its name only then);
- "Open in another app": a saved picture, PDF, sound or video goes on to another OpenLibs app;
- the light and the dark theme of Bootstrap 5.3.

It runs in the browser; nothing is sent anywhere.

## Install

```sh
npm install @openlibsdev/app-kit bootstrap
```

Or with an import map from jsDelivr (below). Every OpenLibs app package (`@openlibsdev/<app>/ui`) already uses it: you need App-Kit itself only to build an app of your own.

## An app of your own

The page:

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.9/dist/css/bootstrap.min.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css">
  <script type="importmap">
  {
    "imports": {
      "@openlibsdev/app-kit": "https://cdn.jsdelivr.net/npm/@openlibsdev/app-kit@1.1.0/src/app-kit/app-kit.js",
      "@openlibsdev/app-kit/shared/": "https://cdn.jsdelivr.net/npm/@openlibsdev/app-kit@1.1.0/src/shared/",
      "@openlibsdev/image-forge": "https://cdn.jsdelivr.net/npm/@openlibsdev/image-forge@1.1.0/src/image-forge.js",
      "@openlibsdev/image-forge/ui": "https://cdn.jsdelivr.net/npm/@openlibsdev/image-forge@1.1.0/src/image-forge_ui.js",
      "@openlibsdev/image-forge/": "https://cdn.jsdelivr.net/npm/@openlibsdev/image-forge@1.1.0/",
      "@openlibsdev/text-to-speech": "https://cdn.jsdelivr.net/npm/@openlibsdev/text-to-speech@1.0.0/src/text-to-speech.js",
      "@openlibsdev/text-to-speech/ui": "https://cdn.jsdelivr.net/npm/@openlibsdev/text-to-speech@1.0.0/src/text-to-speech_ui.js",
      "@openlibsdev/text-to-speech/": "https://cdn.jsdelivr.net/npm/@openlibsdev/text-to-speech@1.0.0/",
      "@openlibsdev/font-forge": "https://cdn.jsdelivr.net/npm/@openlibsdev/font-forge@1.1.0/src/font-forge.js",
      "@openlibsdev/font-forge/ui": "https://cdn.jsdelivr.net/npm/@openlibsdev/font-forge@1.1.0/src/font-forge_ui.js",
      "@openlibsdev/font-forge/": "https://cdn.jsdelivr.net/npm/@openlibsdev/font-forge@1.1.0/",
      "@imagemagick/magick-wasm": "https://cdn.jsdelivr.net/npm/@imagemagick/magick-wasm@0.0.35/dist/index.js",
      "@imagemagick/magick-wasm/magick.wasm": "https://cdn.jsdelivr.net/npm/@imagemagick/magick-wasm@0.0.35/dist/magick.wasm",
      "@popperjs/core": "https://cdn.jsdelivr.net/npm/@popperjs/core@2.11.8/+esm",
      "@simonwep/pickr": "https://cdn.jsdelivr.net/npm/@simonwep/pickr@1.10.2/dist/pickr.min.mjs",
      "@simonwep/pickr/dist/themes/classic.min.css": "https://cdn.jsdelivr.net/npm/@simonwep/pickr@1.10.2/dist/themes/classic.min.css",
      "bootstrap": "https://cdn.jsdelivr.net/npm/bootstrap@5.3.9/dist/js/bootstrap.esm.min.js",
      "dejavu-fonts/": "https://cdn.jsdelivr.net/npm/dejavu-fonts-ttf@2.37.3/ttf/",
      "google-fonts/": "https://fonts.googleapis.com/",
      "harfbuzzjs": "https://cdn.jsdelivr.net/npm/harfbuzzjs@1.6.4/dist/index.mjs",
      "imagetracerjs": "https://cdn.jsdelivr.net/npm/imagetracerjs@1.2.6/+esm",
      "jspdf": "https://cdn.jsdelivr.net/npm/jspdf@4.2.1/+esm"
    }
  }
  </script>
</head>
<body>
  <main class="container py-3"><div data-ol-mount></div></main>
  <script type="module" src="./my-app_ui.js"></script>
</body>
</html>
```

The interface (`my-app_ui.js`):

```js
import { createApp } from "@openlibsdev/app-kit";

let state = { text: "Hello" };
const app = await createApp({
  slug: "my-app", name: "My-App", version: "1.0.0",
  base: new URL("./", import.meta.url),                     // locales/<lang>.json, locales/intro/, locales/help/
  template: new URL("./my-app_tpl.html", import.meta.url),  // the app's blocks
  lang: "en",
  state: { get: () => state, set: (s) => { state = s; draw(); } },   // undo, redo, project file, autosave
  project: { name: "my-app-project.json" },
});
function draw() { document.getElementById("out").textContent = state.text; }
document.getElementById("text").addEventListener("change", (e) => { state = { text: e.target.value }; draw(); app.commit(); });
draw();
```

The template (`my-app_tpl.html`) gives the app's blocks; App-Kit's frame (`src/app-kit/app-kit_tpl.html`) has the rest:

```html
<template data-block="settings">
  <label class="form-label" for="text" data-i18n="textLabel">Text</label>
  <input class="form-control" id="text" value="Hello">
</template>
<template data-block="result">
  <p class="fs-3" id="out"></p>
</template>
```

The texts (`locales/en.json`, and one file for each other language): `{ "textLabel": "Text", "logSaved": "Saved {name}" }`. In the code: `app.t("logSaved", { name })`, `app.log("ok", text)`, `app.piece("row")` (a copy of a block with its texts).

## Working offline

The toolbar gets an **Offline** button: it keeps the app and everything it needs on the device, so the app opens and works without the network. It needs one file on your site, App-Kit's service worker: copy `src/app-kit/offline-worker.js` next to your page as `sw.js` and register it there:

```html
<script>
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js");
</script>
```

Without it there is no button, so a page never shows one that cannot work. The worker serves only the files the button kept (your site's files from the network first, so an update is never mixed with old code; the kept copy only without the network); every other request of your site goes to the network as before. The button's texts come in the 29 languages. No button at all: `createApp({ features: { offline: false } })`. An app adds work of its own to it with the event `ol:offline` (`e.detail.wait.push(promise)`), e.g. a file it loads only later.

## Demo

`demo/` is such an app, whole: a greeting card — a text, its size, two colors and a plain or a gradient background. It has everything App-Kit gives: the toolbar, undo and redo, Export and Import of the project, the autosave and "Restore", the Journal, the Instructions, 29 languages and the two themes. Serve the package folder and open it:

```sh
npx serve .
# then http://localhost:3000/demo/
```

Its files are the ones an app of your own needs: the interface (`demo/card_ui.js`, about 100 lines), the template (`demo/card_tpl.html`), the styles (`demo/card.css`) and the texts (`demo/locales/`: the app's words, `intro/` its heading and `help/` its instructions, in 29 languages).

## The template engine

`shared/tpl.js` makes the apps' markup the same way in the browser as the site does on its server: `{{value}}` placeholders, `{list}` lists, states (`data-ol-states`), and templates that build on other ones (`<template data-extends="…">`). A page can give any block itself: a `<template data-block="name">` in the page wins over the app's.

## The shared pieces

In `src/shared/`, imported as `@openlibsdev/app-kit/shared/<file>`: `autosave.js`, `color-picker.js`, `help-modal.js`, `intro.js`, `offline.js`, `one-line.js`, `os-link.js`, `os-settings.js`, `places.js`, `read-aloud.js`, `share.js`, `text-font.js`, `tpl.js`. `layout.css` holds the styles every app has (App-Kit links it when the page does not).

`shared/places.js` says where the other apps are: on openlibs.dev their pages; elsewhere the links lead to openlibs.dev, unless you give your own addresses:

```js
import { setPlaces } from "@openlibsdev/app-kit/shared/places.js";
setPlaces({ app: (slug) => `/apps/${slug}/` });   // "Open in another app", the OS and the links of the apps
```

The apps' icons are in `icons/` (`icons/<app>.svg`).

## Events

- `app:lang` — `{ code }`: switch the language (`document.dispatchEvent(new CustomEvent("app:lang", { detail: { code: "de" } }))`);
- `app:theme` — `{ mode, dark }`: the theme changed (after `data-bs-theme` on `<html>`).

## Dependencies

| Package | Version | License |
|---|---|---|
| [@imagemagick/magick-wasm](https://github.com/dlemstra/magick-wasm) | 0.0.35 | Apache-2.0 |
| [@popperjs/core](https://github.com/floating-ui/floating-ui) | 2.11.8 | MIT |
| [@simonwep/pickr](https://github.com/simonwep/pickr#readme) | 1.10.2 | MIT |
| [bootstrap](https://getbootstrap.com/) | 5.3.9 | MIT |
| [bootstrap-icons](https://icons.getbootstrap.com/) | 1.11.3 | MIT |
| [dejavu-fonts-ttf](https://dejavu-fonts.github.io/) | 2.37.3 | Bitstream-Vera |
| [Google Fonts](https://fonts.google.com/) |  | OFL-1.1 (each font its own) |
| [harfbuzzjs](https://harfbuzz.github.io/harfbuzzjs) | 1.6.4 | MIT |
| [imagetracerjs](https://github.com/jankovicsandras/imagetracerjs#readme) | 1.2.6 | Unlicense |
| [jspdf](https://github.com/parallax/jsPDF) | 4.2.1 | MIT |

## Contributing

Bug reports, ideas and better translations are welcome: see [CONTRIBUTING.md](https://github.com/OpenLibsDev/app-kit/blob/main/CONTRIBUTING.md). A security problem: please report it privately, as [SECURITY.md](https://github.com/OpenLibsDev/app-kit/blob/main/SECURITY.md) says.

## License

MIT © 2026 OpenLibs team · [openlibs.dev](https://openlibs.dev)
