# Changelog

## 1.1.0

- The [QR code and barcode scanner](https://openlibs.dev/en/app/qr-code-scanner/): its icon (`icons/qr-code-scanner.svg`) and its place among the apps that pass files to each other (`shared/share.js`): a picture or a PDF can be opened in it. The words of the button to the Text to speech app ("Listen to a text"), missing in 1.0.0, in 29 languages.
- Layout (`shared/layout.css`): a row of joined choices keeps its words whole and its icons on the line of their words, and shows its choices one under another where they do not fit on a narrow screen; a table that scrolls sideways keeps its words whole; code is never hyphenated; Korean lines end between words, not inside one.

## 1.0.0

First release: App-Kit, the frame of the OpenLibs apps, as its own package — `createApp()`, `mountApp()`, the journal, the template engine (`shared/tpl.js`), the shared blocks (color picker, text and font settings, help, intro, autosave, files between apps) and the apps' icons.
