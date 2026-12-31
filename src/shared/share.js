/*!
 * share - the apps of the site pass files to each other ("Open in another app").
 *
 * Sending: every file an app saves goes through one download link (<a download>, made by ImageForge.saveFile).
 * This module sees that click (no app and no library has to change), and for a picture, a PDF, a sound, a video, a
 * font, a table (CSV) or a text shows a small window: "File saved", the apps that take that file and, where an app
 * has several places for it, a check box for each ("as the background", "as the logo"…), plus "Send…" (the system
 * share sheet, where the browser has one). The file is kept in the browser (IndexedDB) under a one-time id; the button opens the
 * other app in a new tab with #share=<id> in its address.
 *
 * Receiving: an app page opened with #share=<id> takes the file, removes it from the browser and gives it to the
 * app as if the person had chosen it: into the app's own file field (TARGETS below says which one), a "change"
 * event, and a button click where the app needs one. The address loses #share= at once, so a reload does not
 * repeat it.
 *
 * Nothing leaves the computer: the file goes from one tab of the site to another through the browser's storage.
 * Texts: shared/locales/share/<lang>.json. Used by App-Kit (wireShare). An ES module. License: MIT.
 */
import { Toast } from "bootstrap";
import { externalAllowed } from "./os-settings.js";   // the external access of the OS settings (on from the start)
import { inOs } from "./os-link.js";                  // inside the OS a saved file goes to the OS (os-link.js), not to this window
import { appPage, appIcon } from "./places.js";       // where the other apps are (on this site only: the file goes through its storage)

const DB_NAME = "app-share", STORE = "files", MAX_AGE = 60 * 60 * 1000;   // a file nobody took is dropped after an hour
const TEXTS = new URL("./locales/share/", import.meta.url);

/*
 * What each app takes, and where it puts it: a list of SLOTS per app. A slot has an id (its name in the window:
 * shared/locales/share "slot.<id>"), the kinds of file it takes and how the file gets there:
 *   input: a file field (a "change" event; click: a button pressed after it; first: a button pressed before it while
 *          the button "unless" is disabled, e.g. a new empty PDF when none is open)
 *   bg:    a Background block (image-forge's mountBackground): its type is set to "image", then its file field
 *   font:  a text and font block (shared/text-font): the font file field of the block
 *   text:  a text field: the text of the file goes in (an "input" event); tick: a check box ticked first
 * The first slot of an app for a kind is ticked in the window; any number can be ticked, and the file goes into each.
 */
const SLOTS = {
    "image-editor":      [{ id: "open", kinds: ["image"], input: "#fileInput" }, { id: "background", kinds: ["image"], bg: "#bgBlock" },
                          { id: "font", kinds: ["font"], font: "#ieTextFont" }, { id: "text", kinds: ["text"], text: "#ieTextFont .tf-text" }],
    "image-converter":   [{ id: "open", kinds: ["image", "pdf"], input: "#fileInput" }],
    "pdf-editor":        [{ id: "open", kinds: ["pdf"], input: "#importPdf", click: "#importSaveBtn" }, { id: "pages", kinds: ["pdf"], input: "#mergeFile", first: "#newBtn", unless: "#downloadPdfBtn" },
                          { id: "insert", kinds: ["image"], input: "#imageFile", first: "#newBtn", unless: "#downloadPdfBtn" },
                          { id: "watermark", kinds: ["image"], input: "#wmFile" },
                          { id: "font", kinds: ["font"], font: "#pdfTextFont" }, { id: "text", kinds: ["text"], text: "#pdfTextFont .tf-text" }],
    "logo-maker":        [{ id: "icon", kinds: ["image"], input: "#imageUpload" }, { id: "background", kinds: ["image"], bg: "#bgBlock" },
                          { id: "font", kinds: ["font"], font: "#lmTextFont" }, { id: "text", kinds: ["text"], text: "#lmTextFont .tf-text" }],
    "favicon-generator": [{ id: "source", kinds: ["image"], input: "#imageFile" },
                          { id: "font", kinds: ["font"], font: "#fgTextFont" }, { id: "text", kinds: ["text"], text: "#fgTextFont .tf-text" }],
    "qr-code-generator": [{ id: "content", kinds: ["text"], text: "#data" }, { id: "logo", kinds: ["image"], input: "#imageFile" }, { id: "background", kinds: ["image"], bg: "#bgBlock" }],
    "barcode-generator": [{ id: "data", kinds: ["text"], text: "#data" }, { id: "list", kinds: ["table", "text"], input: "#csvFile" },
                          { id: "logo", kinds: ["image"], input: "#logoFile" }, { id: "background", kinds: ["image"], input: "#backdropFile" },
                          { id: "font", kinds: ["font"], font: "#labelTextFont" }],
    "diagram-editor":    [{ id: "insert", kinds: ["image"], input: "#imageInput" }, { id: "background", kinds: ["image"], bg: "#bgBlock" },
                          { id: "font", kinds: ["font"], font: "#deTextFont" }, { id: "text", kinds: ["text"], text: "#deTextFont .tf-text" }],
    "schematic-editor":  [{ id: "insert", kinds: ["image"], input: "#imageInput" }],
    "chart-maker":       [{ id: "chartData", kinds: ["table"], input: "#csvFile" },
                          { id: "background", kinds: ["image"], bg: "#bgBlock" }],
    "image-forge":       [{ id: "open", kinds: ["image"], input: "#ifFile" }, { id: "background", kinds: ["image"], bg: "#ifBgBlock" }],
    "invoice-generator": [{ id: "logo", kinds: ["image"], input: "#logoFile" }, { id: "notes", kinds: ["text"], text: "#notes" }],
    "video-editor":      [{ id: "open", kinds: ["video"], input: "#fileInput" },
                          { id: "caption", kinds: ["text"], text: "#captionTextFont .tf-text", tick: "#edit-text" }, { id: "font", kinds: ["font"], font: "#captionTextFont" },
                          { id: "watermark", kinds: ["image"], input: "#wmFile" }, { id: "soundtrack", kinds: ["audio"], input: "#stFile" }],
    "audio-editor":      [{ id: "open", kinds: ["audio"], input: "#fileInput" }, { id: "sound", kinds: ["video"], input: "#fileInput" }],
    "font-forge":        [{ id: "font", kinds: ["font"], font: "#ffTextFont" }, { id: "text", kinds: ["text"], text: "#ffTextFont .tf-text" }],
    "health-calculator": [{ id: "font", kinds: ["font"], font: "#cardTextFont" }],
    "text-to-speech":    [{ id: "open", kinds: ["text", "pdf"], input: "#ttsFile" }],
    "qr-code-scanner":   [{ id: "open", kinds: ["image", "pdf"], input: "#fileInput" }],
    "document-scanner":  [{ id: "open", kinds: ["image", "pdf"], input: "#fileInput" }],
    "text-recognition":  [{ id: "open", kinds: ["image", "pdf"], input: "#fileInput" }],
    "share":             [{ id: "open", kinds: ["image", "pdf", "video", "audio", "font", "table", "text"] }],
};
/* the order of the apps in the window (the Share app last: it takes any file) */
const ORDER = ["image-editor", "image-converter", "image-forge", "pdf-editor", "document-scanner", "text-recognition", "logo-maker", "favicon-generator", "qr-code-generator",
    "barcode-generator", "qr-code-scanner", "chart-maker", "diagram-editor", "schematic-editor", "invoice-generator", "video-editor", "audio-editor",
    "font-forge", "health-calculator", "text-to-speech", "share"];
const EXT = {
    image: /\.(png|jpe?g|webp|gif|avif|bmp|svg|ico|tiff?|heic|heif|jxl)$/i,
    pdf: /\.pdf$/i,
    video: /\.(mp4|m4v|webm|mov|mkv|avi|ogv|3gp|mpe?g)$/i,
    audio: /\.(mp3|wav|ogg|oga|opus|m4a|aac|flac|weba)$/i,
    font: /\.(ttf|otf|woff2?)$/i,
    table: /\.(csv|tsv)$/i,
    text: /\.(txt|md|text)$/i,
};

const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", avif: "image/avif",
               svg: "image/svg+xml", bmp: "image/bmp", ico: "image/x-icon", pdf: "application/pdf", mp4: "video/mp4", webm: "video/webm",
               mov: "video/quicktime", mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", m4a: "audio/mp4", flac: "audio/flac",
               ttf: "font/ttf", otf: "font/otf", woff: "font/woff", woff2: "font/woff2", csv: "text/csv", tsv: "text/tab-separated-values",
               txt: "text/plain", md: "text/markdown" };
/* a file's type, from its name when the saved Blob has none */
function typeOf(type, name) { const m = String(name).match(/\.([a-z0-9]+)$/i); return type || (m && MIME[m[1].toLowerCase()]) || ""; }

/* the kind of a file: image | pdf | video | audio | font | table | text, or "" (a project, an archive: not passed on) */
export function kindOf(type, name) {
    type = String(type || "").toLowerCase(); name = String(name || "");
    if (EXT.font.test(name) || /^font\//.test(type)) return "font";
    if (EXT.table.test(name) || type === "text/csv" || type === "text/tab-separated-values") return "table";
    if (/^image\//.test(type)) return "image";
    if (type === "application/pdf") return "pdf";
    if (/^video\//.test(type)) return "video";
    if (/^audio\//.test(type)) return "audio";
    if (type === "text/plain" || type === "text/markdown") return "text";
    for (const k in EXT) if (EXT[k].test(name)) return k;
    return "";
}
/* The places of an app that take this kind of file: [{ id, ... }] (the first is the usual one). */
function slotsOf(slug, kind) { return (SLOTS[slug] || []).filter((s) => s.kinds.indexOf(kind) >= 0); }
/* The apps that take this kind of file, in the order of the window. */
/* the apps that take a kind of file and have a page on this site (places.js) */
function appsOf(kind) { return ORDER.filter((slug) => slotsOf(slug, kind).length && appPage(slug)); }

/* ----- the browser's storage ----- */
function db() {
    return new Promise((resolve, reject) => {
        const r = indexedDB.open(DB_NAME, 1);
        r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
        r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
    });
}
function run(mode, fn) {
    return db().then((d) => new Promise((resolve, reject) => {
        const t = d.transaction(STORE, mode), q = fn(t.objectStore(STORE));
        t.oncomplete = () => { d.close(); resolve(q && q.result); };
        t.onerror = t.onabort = () => { d.close(); reject(t.error); };
    }));
}
async function keep(blob, name) {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    await run("readwrite", (s) => {
        const old = s.openCursor();                     // drop what was left from earlier
        old.onsuccess = () => { const c = old.result; if (!c) return; if (Date.now() - c.value.at > MAX_AGE) c.delete(); c.continue(); };
        return s.put({ id: id, at: Date.now(), name: name, type: blob.type, blob: blob });
    });
    return id;
}
async function take(id) {
    const rec = await run("readonly", (s) => s.get(id));
    if (rec) await run("readwrite", (s) => s.delete(id));
    return rec;
}

/* ----- texts ----- */
let T = {}, langNow = "";
async function texts(lang) {
    if (lang === langNow) return T;
    for (const code of [lang, "en"]) {
        try { const r = await fetch(new URL(code + ".json", TEXTS)); if (r.ok) { T = await r.json(); langNow = lang; return T; } } catch (_) {}
    }
    return T;
}
function tt(key, p) { let s = T[key] || key; for (const k in (p || {})) s = s.split("{" + k + "}").join(p[k]); return s; }

/* the address of another app with the file's id (places.js: on the site /<lang>/app/<slug>/, on a module page of the
   code ../<slug>/<slug>.html, elsewhere what the page set); into: the ids of the places the file goes to */
function appUrl(slug, id, into) {
    return appPage(slug) + "#share=" + id + (into && into.length ? "&into=" + into.join(",") : "");
}

/* ----- the window after a save ----- */
let box = null;
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function shell() {
    if (box) return box;
    const wrap = el("div", "toast-container position-fixed bottom-0 end-0 p-3"); wrap.style.zIndex = "1090";
    const toast = el("div", "toast"); toast.id = "olShare"; toast.setAttribute("role", "status"); toast.setAttribute("aria-live", "polite");
    const head = el("div", "toast-header");
    const title = el("strong", "me-auto text-truncate"); head.append(el("i", "bi bi-check-circle text-success me-2"), title);
    const close = el("button", "btn-close"); close.type = "button"; close.setAttribute("data-bs-dismiss", "toast"); head.append(close);
    const body = el("div", "toast-body");
    body.style.maxHeight = "70vh"; body.style.overflowY = "auto";
    toast.append(head, body); wrap.append(toast); document.body.append(wrap);
    box = { toast: toast, title: title, body: body, close: close, bs: Toast.getOrCreateInstance(toast, { delay: 30000 }) };
    return box;
}
let uid = 0;
/* One app in the window: its button and, when it has several places for this kind of file, a check box for each
   (the first ticked). go(into) opens it. */
function appRow(slug, kind, go) {
    const slots = slotsOf(slug, kind), row = el("div", "border rounded p-1");
    const a = el("button", "btn btn-sm btn-outline-primary w-100 text-start d-flex align-items-center gap-2"); a.type = "button";
    const img = el("img"); img.src = appIcon(slug); img.alt = ""; img.width = 18; img.height = 18;
    a.append(img, el("span", "", tt("go." + slug)));
    row.append(a);
    const boxes = [];
    if (slots.length > 1) {
        const list = el("div", "d-flex flex-wrap column-gap-3 px-1 pt-1 small"), n = ++uid;
        list.setAttribute("role", "group"); list.setAttribute("aria-label", tt("into"));
        slots.forEach((sl, i) => {
            const w = el("div", "form-check mb-0"), c = el("input", "form-check-input"); c.type = "checkbox"; c.value = sl.id; c.checked = i === 0; c.id = "olShareSlot" + n + "-" + i;
            const l = el("label", "form-check-label", tt("slot." + sl.id)); l.htmlFor = c.id;
            c.addEventListener("change", () => { a.disabled = !boxes.some((b) => b.checked); });
            w.append(c, l); list.append(w); boxes.push(c);
        });
        row.append(list);
    } else if (slots[0].id !== "open") {
        const one = el("div", "small text-secondary px-1 pt-1"); one.append(el("i", "bi bi-arrow-return-right me-1"), document.createTextNode(tt("slot." + slots[0].id)));
        row.append(one);     // where the file goes, when there is one place
    }
    a.addEventListener("click", () => { go(boxes.length ? boxes.filter((b) => b.checked).map((b) => b.value) : slots.map((x) => x.id).slice(0, 1)); });
    return row;
}
async function offer(blob, name, self, made) {
    const kind = kindOf(blob.type, name);
    if (!kind) return;
    if (!blob.type && typeOf("", name)) blob = new Blob([blob], { type: typeOf("", name) });
    const apps = appsOf(kind).filter((s) => s !== self);
    const file = typeof File === "function" ? new File([blob], name, { type: blob.type }) : null;
    // the system share menu (mail, messengers, cloud drives: the other apps of the device), where the browser can send
    // files: on from the start, unless "Other apps of this device" is turned off in the OS settings
    const canSend = externalAllowed("device") && !!(file && navigator.canShare && navigator.share && navigator.canShare({ files: [file] }));
    if (!apps.length && !canSend) return;
    await texts(langNow || document.documentElement.lang || "en");
    let id = "";
    if (apps.length) try { id = await keep(blob, name); } catch (_) { id = ""; }   // private mode may refuse the storage
    if (!id && !canSend) return;
    const b = shell();
    b.title.textContent = made ? tt("shareText") : tt("saved", { name: name }); b.title.title = name;
    b.close.setAttribute("aria-label", tt("close"));
    b.body.replaceChildren();
    if (id) {
        b.body.append(el("div", "small text-secondary mb-2", tt("openIn")));
        if (/\.gif$/i.test(name)) b.body.append(el("div", "small text-secondary mb-2", tt("gifNote")));
        const list = el("div", "d-flex flex-column gap-1");
        apps.forEach((slug) => { list.append(appRow(slug, kind, (into) => { window.open(appUrl(slug, id, into), "_blank", "noopener"); })); });
        b.body.append(list);
    }
    if (canSend) {
        const s = el("button", "btn btn-sm btn-outline-secondary w-100 mt-2"); s.type = "button";
        s.append(el("i", "bi bi-share me-1"), el("span", "", tt("send")));
        s.addEventListener("click", () => { navigator.share({ files: [file], title: name }).catch(() => {}); });
        b.body.append(s);
    }
    b.bs.show();
}

/* ----- receiving ----- */
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/* the element once the app has made it (text and font blocks are built while the app starts) */
async function find(sel, ms) {
    for (let t = 0; t < (ms || 8000); t += 150) { const e = document.querySelector(sel); if (e) return e; await wait(150); }
    return null;
}
function setFiles(input, file) {
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
}
/* puts a file into one place of this app; false when the place is not there */
async function into(slot, file) {
    if (slot.tick) {
        const c = await find(slot.tick, 3000);
        if (c && !c.checked) { c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); await wait(200); }
    }
    if (slot.text) {
        const f = await find(slot.text);
        if (!f) return false;
        f.value = (await file.text()).replace(/\r\n?/g, "\n").replace(/\n+$/, "");
        f.dispatchEvent(new Event("input", { bubbles: true })); f.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
    }
    if (slot.font) {
        const box = await find(slot.font), f = box && await find(slot.font + " .tf-file", 4000);
        if (!f) return false;
        setFiles(f, file);
        return true;
    }
    if (slot.bg) {
        const box = await find(slot.bg), radio = box && await find(slot.bg + ' input[type="radio"][value="image"]', 4000);
        if (!radio) return false;
        radio.checked = true; radio.dispatchEvent(new Event("change", { bubbles: true }));
        await wait(300);
        const f = box.querySelector("[data-bf-file]");
        if (!f) return false;
        setFiles(f, file);
        return true;
    }
    const input = slot.input && await find(slot.input);
    if (!input) return false;
    const first = slot.first && document.querySelector(slot.first), unless = slot.unless && document.querySelector(slot.unless);
    if (first && (!unless || unless.disabled)) { first.click(); await wait(1200); }
    setFiles(input, file);
    if (slot.click && document.querySelector(slot.click)) document.querySelector(slot.click).click();
    return true;
}
async function receive(self, log) {
    const m = location.hash.match(/(?:^#|&)share=([a-z0-9]+)/i);
    if (!m) return;
    const wanted = (location.hash.match(/&into=([a-z,-]+)/i) || [])[1];
    history.replaceState(null, "", location.pathname + location.search);      // a reload does not take it twice
    await texts(langNow || document.documentElement.lang || "en");
    let rec = null;
    try { rec = await take(m[1]); } catch (_) { rec = null; }
    if (!rec) { if (log) log("warn", tt("gone")); return; }
    const file = new File([rec.blob], rec.name, { type: typeOf(rec.type || rec.blob.type, rec.name) });
    await deliver(self, file, wanted ? wanted.split(",") : null, log);
}
/** Puts a file into places of this app (slug): places = the ids of the places, by default the app's usual one for
 *  this kind of file; log(level, text): the Journal. Returns [{ slot, ok }]. The OS gives files to its apps this way. */
export async function deliver(self, file, places, log) {
    await texts(langNow || document.documentElement.lang || "en");
    const all = slotsOf(self, kindOf(file.type, file.name));
    let slots = places && places.length ? all.filter((s) => places.indexOf(s.id) >= 0) : [];
    if (!slots.length) slots = all.slice(0, 1);
    if (!slots.length || typeof DataTransfer !== "function") { if (log) log("error", tt("failed", { name: file.name })); return []; }
    if (!file.type && typeOf("", file.name)) file = new File([file], file.name, { type: typeOf("", file.name) });
    const out = [];
    for (const slot of slots) {
        let ok = false;
        try { ok = await into(slot, file); } catch (_) { ok = false; }
        if (log) log(ok ? "ok" : "error", tt(ok ? "receivedInto" : "failed", { name: file.name, slot: tt("slot." + slot.id) }));
        out.push({ slot: slot.id, ok: ok });
        if (slots.length > 1) await wait(600);
    }
    return out;
}

/* ----- for the Share app, which takes and passes on files of every kind ----- */
/** Keeps a file for another app and opens that app in a new tab (it takes the file as after "Open in another app");
 *  into: the ids of the places (slotsFor), by default the app's usual one. */
export async function openIn(slug, blob, name, into) {
    const id = await keep(blob, name);
    window.open(appUrl(slug, id, into), "_blank", "noopener");
}
/** The apps that take this file, in their usual order: ["pdf-editor", "image-converter"]. */
export function appsFor(type, name) { return appsOf(kindOf(type, name)); }
/** The places of an app that take this file: ["content", "logo"] (the first is the usual one). */
export function slotsFor(slug, type, name) { return slotsOf(slug, kindOf(type, name)).map((s) => s.id); }
/** The button text of an app ("Edit a PDF") in the language of the page. */
export async function goText(slug, lang) { await texts(lang || document.documentElement.lang || "en"); return tt("go." + slug); }
/** The name of a place ("As the background") in the language of the page. */
export async function slotText(id, lang) { await texts(lang || document.documentElement.lang || "en"); return tt("slot." + id); }
/** The apps that take this file as rows of the window (a button, and a check box for each place where there are
 *  several): for the Share app's own list. A click keeps the file and opens the app with the places ticked. */
export async function openInRows(file, self, lang) {
    await texts(lang || document.documentElement.lang || "en");
    const kind = kindOf(file.type, file.name);
    return appsOf(kind).filter((s) => s !== self).map((slug) => appRow(slug, kind, (into) => { openIn(slug, file, file.name, into).catch(() => {}); }));
}
/** The window "Open in another app" for a file made in the page (a text to pass on): as after a save, titled "Share the text". */
export function offerFile(blob, name, self) { return offer(blob, name, self || "", true); }
/** The files passed to this page: #share=<id>[,<id>…] (from another app, or from the system share sheet through the
 *  site's service worker). Each is taken once; the address loses #share= at once. */
export async function takeShared() {
    const m = location.hash.match(/(?:^#|&)share=([a-z0-9,]+)/i);
    if (!m) return [];
    history.replaceState(null, "", location.pathname + location.search);
    const out = [];
    for (const id of m[1].split(",").filter(Boolean)) {
        let rec = null;
        try { rec = await take(id); } catch (_) { rec = null; }
        if (rec) out.push(new File([rec.blob], rec.name, { type: typeOf(rec.type || rec.blob.type, rec.name) }));
    }
    return out;
}

/* Called by App-Kit for every app: slug (its own buttons are left out), lang, log(level, text) (the Journal). */
export function wireShare(opts) {
    const o = Object.assign({ slug: "", lang: "", log: null }, opts || {});
    texts(o.lang || document.documentElement.lang || "en");
    document.addEventListener("app:lang", (e) => { texts(e.detail.code); });
    // a save: the download link of ImageForge.saveFile (any <a download> with a blob: or data: address)
    document.addEventListener("click", (e) => {
        const a = e.target && e.target.closest && e.target.closest("a[download]");
        if (!a || !/^(blob|data):/i.test(a.href) || inOs()) return;
        const name = a.getAttribute("download") || "file", href = a.href;
        if (/\.(json|zip|cir|net|kicad_sch|html?)$/i.test(name)) return;   // projects, archives, netlists: not passed on
        fetch(href).then((r) => r.blob()).then((blob) => offer(blob, name, o.slug)).catch(() => {});
    }, true);
    if (o.slug === "share") return;   // the Share app takes passed files itself (takeShared), any number and kind
    // the app wires its file fields while it starts: take a passed file once the page is ready
    const go = () => setTimeout(() => { receive(o.slug, o.log); }, 500);
    if (document.readyState === "complete") go(); else window.addEventListener("load", go, { once: true });
    window.addEventListener("hashchange", () => { receive(o.slug, o.log); });
}

/** What each app takes and where (the OS's "Open with"): { slug: [{ id, kinds }] }, in the order of the window. */
export function appSlots() {
    const out = {};
    ORDER.forEach((slug) => { out[slug] = (SLOTS[slug] || []).map((s) => ({ id: s.id, kinds: s.kinds.slice() })); });
    return out;
}

export default { wireShare, kindOf, openIn, openInRows, appsFor, slotsFor, goText, slotText, offerFile, takeShared, deliver, appSlots };
