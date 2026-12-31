# Changelog

## 1.2.0

- The [Text recognition (OCR)](https://openlibs.dev/en/app/text-recognition/) app: its icon (`icons/text-recognition.svg`) and its place among the apps that pass files to each other (`shared/share.js`): a picture or a PDF can be opened in it, with the words of its button ("Recognize text") in 29 languages.
- Autosave (`shared/autosave.js`): a change still waiting to be saved is written at once when the page is hidden or closed (another tab, the browser closed, the page reloaded), so the last edit is not lost; one connection to the browser storage is kept open instead of one for each write.

## 1.1.0

- The [QR code and barcode scanner](https://openlibs.dev/en/app/qr-code-scanner/): its icon (`icons/qr-code-scanner.svg`) and its place among the apps that pass files to each other (`shared/share.js`): a picture or a PDF can be opened in it. The words of the button to the Text to speech app ("Listen to a text"), missing in 1.0.0, in 29 languages.
- The [Document scanner](https://openlibs.dev/en/app/document-scanner/): its icon (`icons/document-scanner.svg`) and its place among the apps that pass files to each other (`shared/share.js`): a picture or a PDF can be opened in it, with the words of its button ("Scan a document") in 29 languages.
- Layout (`shared/layout.css`): a row of joined choices keeps its words whole and its icons on the line of their words, and shows its choices one under another where they do not fit on a narrow screen; a table that scrolls sideways keeps its words whole; code is never hyphenated; Korean lines end between words, not inside one.
- Autosave: `work.startEmpty` for an app whose work starts empty (no pages yet): `work.get()` gives `null` while there is none, and the first work after that is saved, so it can be restored.

## 1.0.0

First release: App-Kit, the frame of the OpenLibs apps, as its own package — `createApp()`, `mountApp()`, the journal, the template engine (`shared/tpl.js`), the shared blocks (color picker, text and font settings, help, intro, autosave, files between apps) and the apps' icons.
