/*!
 * os-link.js — an app of the site inside OpenLibs OS: the app's side of the link.
 *
 * The OS opens an app in a window of its own: a frame of the same site with ?os=1 in the address. App-Kit then makes
 * the link (every app has it, no app writes anything for it):
 *   - the app tells the OS it is ready, and when it could not start;
 *   - the OS calls the app's methods: undo, redo, the project, a file into one of the app's places (as "Open in
 *     another app" does), the journal, the language, getting ready to work offline, and the functions of the app's
 *     library;
 *   - every file the app saves goes to the OS (its folders) instead of the browser's downloads;
 *   - the journal's lines go to the OS console; the theme and the language follow the OS.
 * Messages: window.postMessage between the frame and the OS page, this site's origin only, as { ol: kind, … }
 *   app -> OS   ready { slug, name, version, title, methods }   error { text }   result { id, ok, value | error }
 *               file { name, blob, app }   log { level, text, time }
 *   OS -> app   call { id, method, args }   theme { dark }   lang { code }
 *
 *   import { inOs, linkToOs } from "../shared/os-link.js";
 *   if (inOs()) linkToOs({ slug, name, version, methods: { undo() {…}, … }, journal });
 * A method may return a value or a Promise; what it gives must be a plain value, an object, an array, a Blob or a
 * File (what can be passed between pages); anything else goes as its JSON form.
 * License: MIT.
 */

/** true when the OS opened this page in one of its windows (a frame of the same site, ?os=1 in the address) */
export function inOs() {
    if (!/[?&]os=1(?:&|$)/.test(location.search) || window.parent === window) return false;
    try { return window.parent.location.origin === location.origin; } catch (_) { return false; }
}

let linked = null;

/**
 * Makes the link once: api = { slug, name, version, methods: { name: fn(...args) }, journal } (journal: App-Kit's
 * Journal, whose lines go to the OS console). Returns { post(message) } or null outside the OS.
 */
export function linkToOs(api) {
    if (linked) return linked;
    if (!inOs()) return null;
    const a = Object.assign({ slug: "", name: "", version: "", methods: {}, journal: null }, api || {});
    const parent = window.parent, origin = location.origin, root = document.documentElement;
    const post = function (m) {
        try { parent.postMessage(m, origin); }
        catch (_) { try { parent.postMessage(JSON.parse(JSON.stringify(m)), origin); } catch (__) {} }   // a value that cannot be passed as it is
    };
    root.classList.add("ol-in-os");

    /* the OS calls a method */
    async function call(d) {
        const fn = a.methods[d.method];
        if (typeof fn !== "function") { post({ ol: "result", id: d.id, ok: false, error: "no method: " + d.method }); return; }
        try {
            const value = await fn.apply(null, Array.isArray(d.args) ? d.args : []);
            post({ ol: "result", id: d.id, ok: true, value: value === undefined ? null : value });
        } catch (e) {
            post({ ol: "result", id: d.id, ok: false, error: e && e.message ? e.message : String(e) });
        }
    }
    window.addEventListener("message", function (e) {
        const d = e.data;
        if (e.source !== parent || e.origin !== origin || !d || typeof d.ol !== "string") return;
        if (d.ol === "call") call(d);
        else if (d.ol === "theme") {
            root.setAttribute("data-bs-theme", d.dark ? "dark" : "light");
            document.dispatchEvent(new CustomEvent("app:theme", { detail: { mode: d.dark ? "dark" : "light", dark: !!d.dark } }));
        } else if (d.ol === "lang" && d.code) document.dispatchEvent(new CustomEvent("app:lang", { detail: { code: String(d.code) } }));
    });

    /* a save (the download link of saveFile, any <a download> with a blob: or data: address): the file goes to the OS,
       which keeps it in its folders (and downloads it too when the person wants) */
    document.addEventListener("click", function (e) {
        const link = e.target && e.target.closest && e.target.closest("a[download]");
        if (!link || !/^(blob|data):/i.test(link.href)) return;
        e.preventDefault(); e.stopImmediatePropagation();
        const name = link.getAttribute("download") || "file";
        fetch(link.href).then(function (r) { return r.blob(); }).then(function (blob) { post({ ol: "file", name: name, blob: blob, app: a.slug }); })
            .catch(function (err) { post({ ol: "log", level: "error", text: name + ": " + (err && err.message ? err.message : err), time: "" }); });
    }, true);

    /* the journal's lines to the OS console */
    if (a.journal && a.journal.log && a.journal.log.onChange) a.journal.log.onChange(function (c) {
        const e = c && c.added;
        if (!e) return;
        let text = "";
        try { text = String(typeof e.text === "function" ? e.text() : e.text); } catch (_) { text = ""; }
        if (text) post({ ol: "log", level: e.level, text: text, time: e.time });
    });

    /* ready: once the page has wired the app (data-app-ready), or the reason it could not start */
    function title() { const h = document.getElementById("h1"); return (h && h.textContent.trim()) || a.name; }
    let told = false;
    function check() {
        if (told) return;
        const err = document.getElementById("olLoadError");
        if (root.dataset.appReady === "1") {
            told = true;
            post({ ol: "ready", slug: a.slug, name: a.name, version: a.version, title: title(), methods: Object.keys(a.methods) });
        } else if (err && !err.classList.contains("d-none")) {
            told = true;
            const t = document.getElementById("olLoadErrorText");
            post({ ol: "error", text: (t && t.textContent) || "" });
        }
    }
    new MutationObserver(check).observe(root, { attributes: true, attributeFilter: ["data-app-ready"] });
    const err = document.getElementById("olLoadError");
    if (err) new MutationObserver(check).observe(err, { attributes: true, attributeFilter: ["class"] });
    check();

    linked = { post: post };
    return linked;
}

export default { inOs, linkToOs };
