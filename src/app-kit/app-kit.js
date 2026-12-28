/*!
 * App-Kit — what every app of the site has in common, as one ES module, so an app only writes its own part:
 *   - texts: its locales/<lang>.json, t(key, {params}), data-i18n / data-i18n-html / data-i18n-title / data-i18n-placeholder /
 *     data-i18n-label, <html lang dir>, the language of the site settings (app:lang) without a reload;
 *   - the heading and lead in 29 languages (locales/intro), the Instructions window (locales/help) with "Read aloud";
 *   - "Read aloud" for the app's own parts too: app.readAloud(button, { blocks, … }) (shared/read-aloud.js);
 *   - the Journal: the event log as data (Journal) and the Journal window (createJournal), log(level, text);
 *   - undo / redo of the app's state, with the toolbar buttons and Ctrl+Z / Ctrl+Y (Ctrl+Shift+Z);
 *   - the project file: save (Export window) and open (Import window), autosave in the browser and "Restore";
 *   - the shortcuts Ctrl+S (Export window), Ctrl+O (Import window), Ctrl+J (Journal);
 *   - the version in the footer;
 *   - "Open in another app" after a saved picture, PDF, sound or video, and taking a file another app passed (shared/share.js);
 *   - the settings of OpenLibs OS: their file can be loaded in the Import window
 *     (the person's profile and permissions for every app of the site in this browser), a mark shows they are there;
 *   - inside the OS (a window of it, ?os=1): the link to the OS (shared/os-link.js): its methods (undo, redo, the
 *     project, a file into one of its places, the journal, the language, getting ready to work offline, its
 *     library's functions), saved files go to the OS's folders, the journal to the OS console.
 * A feature the app does not have is left out: its buttons are hidden (features: { undo: false, … }); undo: "own"
 * keeps the buttons and Ctrl+Z / Ctrl+Y for the app's own undo (app.touch() then tells the autosave about a change).
 *
 *   import { createApp } from "@openlibsdev/app-kit";
 *   const app = await createApp({
 *       slug: "chart-maker", name: "Chart-Maker", version: "1.0.0",
 *       base: new URL("./", import.meta.url),                 // the app's folder: locales/, locales/intro/, locales/help/
 *       lang: "en",
 *       state: { get: () => state, set: (s) => { state = s; draw(); } },   // undo / redo / project / autosave
 *       project: { name: "chart-project.json",                   // the Export window's "Save project" file
 *                  parse: (data) => state | null,              // optional: another file form the app can open
 *                  build: () => object },                      // optional: the app's own file form
 *       features: { undo: true, project: true, journal: true, help: true, autosave: true },
 *       onText: () => {},                                      // the texts changed (language): redraw own texts
 *   });
 *   app.t("logSaved", { name });  app.log("ok", "Saved");  app.commit();   // after a change: one undo step
 *   app.piece("row")   // a copy of the template's <template data-block="row"> with its texts in the current language
 *   app.translate(el)  // the data-i18n* texts of a part of the page
 *   app.canRead()      // whether the browser can speak; app.readAloud(button, { blocks: () => [{ text, el }], lang, from,
 *                      //   onBlock, onEnd, message }) makes the button read them aloud (shared/read-aloud.js, App-Kit's texts)
 * Options also: ownKeys: ["KeyO"] (shortcut keys the app handles itself), work: { get, restore(saved) } (the autosave keeps more than the state, e.g. uploaded files), beforeUndo() (flush a change still waiting to become an undo step), keys: { undo, redo, nothingUndo,
 * nothingRedo, exported, imported, importError } (the app's own text keys for these journal lines).
 *
 * Page markup it uses (the same ids in every app): #undoBtn #redoBtn #exportBtn #importBtn #journalBtn #helpBtn,
 * #exportModal #exportSaveBtn, #importModal #importProject #importSaveBtn #restoreWork #restoreWorkInfo,
 * #journalModal (the Journal window), #helpModal, #footVersion.
 * That markup is App-Kit's template (app-kit_tpl.html): the frame of every app (title bar, toolbar, heading, the
 * "Settings" and "Result" cards, the windows). An app gives its own blocks in x_tpl.html (template: its address):
 * createApp() first puts the frame with them into the page (mountApp()), unless the page already holds the app
 * (an element with data-ol-app: the site renders it on the server with the same rules, _inc/tpl.php).
 * Texts: the app's locales, then App-Kit's own (app-kit/locales: the toolbar, the windows, the cards' titles).
 * License: MIT.
 */
import { Modal } from "bootstrap";   // the page's import map: the Bootstrap ES module
import { wireIntro } from "../shared/intro.js";
import { wireHelp } from "../shared/help-modal.js";
import { canRead, readButton } from "../shared/read-aloud.js";      // "Read aloud": the device's voices (Text-To-Speech)
import { createAutosave, wireRestore } from "../shared/autosave.js";
import { wireShare, deliver, slotsFor } from "../shared/share.js";   // the apps pass saved files to each other ("Open in another app")
import { inOs, linkToOs } from "../shared/os-link.js";               // the app in a window of the OS
import { osSettings, readOsSettings, externalOn, externalAllowed, saveOsSettings, removeOsSettings, onOsSettings, mayAdmin } from "../shared/os-settings.js";
import { saveFile } from "@openlibsdev/image-forge";   // the one place of the site that saves files
import { appLink, appIcon } from "../shared/places.js";   // where the other apps and their icons are
import { loadBlocks, pageBlocks, render, block, fill, refill, state } from "../shared/tpl.js";   // the templates: app-kit_tpl.html + the app's x_tpl.html

const RTL = ["ar", "he", "fa", "ur"];
const FEATURES = { undo: true, project: true, journal: true, help: true, autosave: true, shortcuts: true, texts: true, intro: true };

/* ============================================================================================================
 * The Journal: the event log as data (Journal: entries with a level info | ok | warn | error, a time and a text;
 * a filter by level and words, counts, the log as plain text, JSON, CSV, Markdown or HTML, parse() reads a saved log
 * back) and the one "Journal" window of every app (createJournal; App-Kit makes it, app.journal / app.log use it).
 * The page carries the static markup (#journalModal with #journalBody and the row template #jrnRowTpl); the window
 * is filled in the page language (<html lang>) and follows language changes. Texts: app-kit/locales/<lang>.json.
 * Every journal starts with "Application started" in the page language. Options: max (entries kept, 500),
 * copyExtra (a function returning more text for Copy, e.g. an engine's own log). Older level names are accepted:
 * hint/log -> info, action -> ok, warning -> warn, err -> error.
 *
 *   const log = Journal.createLog({ max: 500 });  log.add("ok", "Saved chart.png");  log.toText();
 *   const journal = createJournal({ name, version });  journal.add("ok", () => t("logSaved"));  journal.onClear(fn);
 * ============================================================================================================ */
const Journal = (function () {
    /* the four levels, and the older names the site's modules used */
    const LEVELS = ["info", "ok", "warn", "error"];
    const ALIASES = Object.freeze({ info: "info", hint: "info", log: "info", debug: "info", "": "info", ok: "ok", action: "ok", success: "ok", done: "ok",
                                    warn: "warn", warning: "warn", error: "error", err: "error", fail: "error", failed: "error" });

    function normalizeLevel(level) { return ALIASES[String(level == null ? "" : level).trim().toLowerCase()] || "info"; }
    function p2(n) { return String(n).padStart(2, "0"); }
    /* "HH:MM:SS" of a date (now by default) */
    function clock(d) { d = d || new Date(); return p2(d.getHours()) + ":" + p2(d.getMinutes()) + ":" + p2(d.getSeconds()); }
    function textOf(e) { try { return String(typeof e.text === "function" ? e.text() : (e.text == null ? "" : e.text)); } catch (_) { return ""; } }
    function plain(e) { return { level: e.level, time: e.time, text: textOf(e) }; }
    function entry(level, text, time) { return { level: normalizeLevel(level), text: text, time: typeof time === "string" && time ? time : clock() }; }

    /* entries of `list` that match { level: "all" | a level, query: words (all of them, any case) } */
    function filterEntries(list, f) {
        f = f || {};
        const lv = f.level && f.level !== "all" ? normalizeLevel(f.level) : null;
        const words = String(f.query || "").toLowerCase().split(/\s+/).filter(Boolean);
        return list.filter(function (e) {
            if (lv && e.level !== lv) return false;
            if (!words.length) return true;
            const s = (textOf(e) + " " + e.time + " " + e.level).toLowerCase();
            return words.every(function (w) { return s.indexOf(w) >= 0; });
        });
    }
    function countEntries(list) {
        const n = { all: list.length, info: 0, ok: 0, warn: 0, error: 0 };
        list.forEach(function (e) { n[e.level]++; });
        return n;
    }

    /* ----- the log as files ----- */
    function toText(list, o) {
        o = o || {};
        const lines = o.title ? [String(o.title)] : [];
        list.forEach(function (e) { lines.push(e.time + " [" + e.level.toUpperCase() + "] " + textOf(e)); });
        return lines.join("\n");
    }
    function toJSON(list, o) {
        o = o || {};
        return JSON.stringify({ app: "journal", title: o.title || "", entries: list.map(plain) }, null, 1);
    }
    function csvCell(s) { s = String(s); return /[",\n\r;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
    function toCSV(list) {
        return ["time,level,text"].concat(list.map(function (e) { return [e.time, e.level, textOf(e)].map(csvCell).join(","); })).join("\r\n");
    }
    function mdCell(s) { return String(s).replace(/\|/g, "\\|").replace(/\r?\n/g, " "); }
    function toMarkdown(list, o) {
        o = o || {};
        const out = o.title ? ["# " + mdCell(o.title), ""] : [];
        out.push("| Time | Level | Text |", "| --- | --- | --- |");
        list.forEach(function (e) { out.push("| " + e.time + " | " + e.level + " | " + mdCell(textOf(e)) + " |"); });
        return out.join("\n");
    }
    function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
    /* a complete HTML page with the log as a table; o.lang, o.title, o.labels { time, level, text, levels: { info… } } */
    function toHTML(list, o) {
        o = o || {};
        const L = Object.assign({ time: "Time", level: "Level", text: "Text" }, o.labels || {}), names = (o.labels && o.labels.levels) || {};
        const rows = list.map(function (e) {
            return "<tr><td>" + esc(e.time) + "</td><td>" + esc(names[e.level] || e.level) + "</td><td>" + esc(textOf(e)) + "</td></tr>";
        }).join("\n");
        return '<!doctype html>\n<html lang="' + esc(o.lang || "en") + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' +
            esc(o.title || "Journal") + "</title></head><body>\n<h1>" + esc(o.title || "Journal") + "</h1>\n<table>\n<thead><tr><th>" + esc(L.time) + "</th><th>" +
            esc(L.level) + "</th><th>" + esc(L.text) + "</th></tr></thead>\n<tbody>\n" + rows + "\n</tbody>\n</table>\n</body></html>\n";
    }

    /* ----- reading a saved log ----- */
    const LINE = /^\s*(\d{1,2}:\d{2}(?::\d{2})?)\s*\[([A-Za-z]+)\]\s?(.*)$/;
    /* entries from a log saved by toText (lines "HH:MM:SS [LEVEL] text"; other lines join the entry above or become
       info entries), by toJSON, from a JSON array of entries or from CSV made by toCSV */
    function parse(text) {
        const s = String(text == null ? "" : text).replace(/^\uFEFF/, "");
        const t = s.trim();
        if (t.charAt(0) === "{" || t.charAt(0) === "[") {
            try {
                const d = JSON.parse(t), list = Array.isArray(d) ? d : (d && Array.isArray(d.entries) ? d.entries : null);
                if (list) return list.map(function (e) { return e && typeof e === "object" ? entry(e.level || e.type, e.text != null ? String(e.text) : String(e.message || ""), e.time) : entry("info", String(e)); });
            } catch (_) {}
        }
        const lines = s.split(/\r?\n/);
        if (/^time,level,text$/i.test((lines[0] || "").trim())) return parseCSV(s);
        const out = [];
        lines.forEach(function (ln) {
            const m = LINE.exec(ln);
            if (m) out.push(entry(m[2], m[3], m[1].length === 5 ? m[1] + ":00" : m[1]));
            else if (ln.trim()) { if (out.length) out[out.length - 1].text += "\n" + ln; else out.push(entry("info", ln.trim())); }
        });
        return out;
    }
    function parseCSV(s) {
        const rows = [], row = [], cell = [];
        let q = false;
        for (let i = 0; i < s.length; i++) {
            const c = s[i];
            if (q) { if (c === '"' && s[i + 1] === '"') { cell.push('"'); i++; } else if (c === '"') q = false; else cell.push(c); continue; }
            if (c === '"') q = true;
            else if (c === ",") { row.push(cell.join("")); cell.length = 0; }
            else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(cell.join("")); cell.length = 0; rows.push(row.splice(0)); }
            else cell.push(c);
        }
        if (cell.length || row.length) { row.push(cell.join("")); rows.push(row.splice(0)); }
        return rows.slice(1).filter(function (r) { return r.length >= 3; }).map(function (r) { return entry(r[1], r.slice(2).join(","), r[0]); });
    }

    /* ----- a live log ----- */
    function createLog(opts) {
        const o = Object.assign({ max: 500 }, opts || {});
        let list = [];
        const fns = { change: [], clear: [] };
        function fire(kind, arg) { fns[kind].forEach(function (fn) { try { fn(arg); } catch (_) {} }); }
        const api = {
            /* adds an entry; returns it ({ level, time, text }) */
            add: function (level, text, time) {
                const e = entry(level, text, time);
                list.push(e);
                const dropped = list.length > o.max ? list.splice(0, list.length - o.max) : [];
                fire("change", { added: e, dropped: dropped });
                return e;
            },
            /* the entries now, texts read */
            entries: function () { return list.map(plain); },
            /* the entries as they are kept (a text may still be a function) */
            raw: function () { return list.slice(); },
            /* replaces every entry (e.g. a log read with parse()) */
            load: function (entries) { list = (entries || []).map(function (e) { return entry(e.level, e.text, e.time); }).slice(-o.max); fire("change", { loaded: true }); return api; },
            remove: function (index) { const e = list.splice(index, 1)[0]; if (e) fire("change", { removed: e }); return e || null; },
            clear: function () { list = []; fire("clear"); fire("change", { cleared: true }); return api; },
            filter: function (f) { return filterEntries(list, f).map(plain); },
            counts: function () { return countEntries(list); },
            size: function () { return list.length; },
            onChange: function (fn) { fns.change.push(fn); return api; },
            onClear: function (fn) { fns.clear.push(fn); return api; },
            toText: function (x) { return toText(list, x); },
            toJSON: function (x) { return toJSON(list, x); },
            toCSV: function () { return toCSV(list); },
            toMarkdown: function (x) { return toMarkdown(list, x); },
            toHTML: function (x) { return toHTML(list, x); }
        };
        return api;
    }
    return { LEVELS, normalizeLevel, clock, createLog, filterEntries, countEntries, parse, toText, toJSON, toCSV, toMarkdown, toHTML };
})();
const createLog = Journal.createLog;
const JOURNAL_TEXTS = new URL("./locales/", import.meta.url);
function journalLang() { return document.documentElement.getAttribute("lang") || "en"; }

const journalCache = {};
function loadJournalTexts(lang) {
    if (!journalCache[lang]) {
        journalCache[lang] = fetch(new URL(lang + ".json", JOURNAL_TEXTS))
            .then(function (r) { return r.ok ? r.json() : null; })
            .catch(function () { return null; })
            .then(function (d) { return d || (lang === "en" ? {} : loadJournalTexts("en")); });
    }
    return journalCache[lang];
}

function createJournal(opts) {
    const o = Object.assign({ name: "", version: "", max: 500, copyExtra: null }, opts || {});
    const $ = function (id) { return document.getElementById(id); };
    const modal = $("journalModal"), list = $("journalBody"), tpl = $("jrnRowTpl");
    const log = createLog({ max: o.max });
    let filter = "all", tx = {}, langNow = null;

    function text(e) { try { return String(typeof e.text === "function" ? e.text() : e.text); } catch (_) { return ""; } }
    function all() { return log.raw(); }
    function shown(e) { return filter === "all" || e.level === filter; }
    function row(e) {
        const li = tpl.content.firstElementChild.cloneNode(true);
        const icon = li.querySelector(".jrn-icon");
        state(icon, e.level);   // the row's template says the icon of each level (data-ol-states)
        icon.setAttribute("title", tx["level." + e.level] || e.level);
        icon.setAttribute("aria-label", tx["level." + e.level] || e.level);
        li.querySelector(".jrn-msg").textContent = text(e);
        li.querySelector(".jrn-time").textContent = e.time;
        return li;
    }
    function counts() {
        const n = log.counts(), entries = all();
        modal.querySelectorAll("[data-count]").forEach(function (el) { el.textContent = n[el.getAttribute("data-count")]; });
        const empty = $("jrnEmpty");
        const none = !entries.some(shown);
        empty.classList.toggle("d-none", !none);
        empty.textContent = entries.length ? (tx.noneHere || "") : (tx.empty || "");
    }
    function render() {
        list.textContent = "";
        all().forEach(function (e) { if (shown(e)) list.appendChild(row(e)); });
        counts();
    }
    function setFilter(f) {
        filter = f;
        modal.querySelectorAll("[data-filter]").forEach(function (b) {
            const on = b.getAttribute("data-filter") === f;
            b.classList.toggle("btn-secondary", on); b.classList.toggle("btn-outline-secondary", !on);
            b.setAttribute("aria-pressed", on ? "true" : "false");
            const badge = b.querySelector(".badge");
            badge.classList.toggle("text-bg-light", on); badge.classList.toggle("text-bg-secondary", !on);
        });
        render();
    }
    function applyTexts() {
        modal.querySelectorAll("[data-jrn]").forEach(function (el) { const v = tx[el.getAttribute("data-jrn")]; if (v) el.textContent = v; });
        modal.querySelectorAll("[data-jrn-label]").forEach(function (el) { const v = tx[el.getAttribute("data-jrn-label")]; if (v) el.setAttribute("aria-label", v); });
        // the app's name in the page language (the h1, as in the Instructions), else the module name; Copy keeps the module name
        const h1 = $("h1"), shownName = (h1 && h1.textContent.trim()) || o.name;
        $("jrnApp").textContent = shownName + (o.version ? " · v" + o.version : "");
        render();
    }
    function relang() {
        const lang = journalLang();
        if (lang === langNow) return;
        langNow = lang;
        loadJournalTexts(lang).then(function (d) { if (lang !== langNow) return; tx = d || {}; applyTexts(); });
    }

    function add(level, msg) {
        const e = log.add(level, msg), gone = lastDropped;
        gone.forEach(function (g) { if (shown(g) && list.firstElementChild) list.removeChild(list.firstElementChild); });
        if (shown(e)) {
            list.appendChild(row(e));
            if (modal.classList.contains("show")) { const body = list.closest(".modal-body"); body.scrollTop = body.scrollHeight; }
        }
        counts();
        return e;
    }
    let lastDropped = [];
    log.onChange(function (c) { lastDropped = (c && c.dropped) || []; });
    function clear() { log.clear(); render(); }
    function copyText() {
        const lines = [o.name + (o.version ? " v" + o.version : "") + " · " + new Date().toISOString() + " · " + navigator.userAgent];
        all().forEach(function (e) { lines.push(e.time + " [" + e.level.toUpperCase() + "] " + text(e)); });
        const extra = o.copyExtra ? o.copyExtra() : "";
        if (extra) lines.push("", extra);
        return lines.join("\n");
    }
    function copy() {
        const s = copyText(), btn = $("jrnCopy"), label = btn.querySelector("[data-jrn]");
        const done = function () {
            label.textContent = tx.copied || "✓";
            setTimeout(function () { label.textContent = tx.copy || ""; }, 1500);
        };
        if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(s).then(done, fallback); } else fallback();
        function fallback() {
            const ta = document.createElement("textarea");
            ta.value = s; ta.setAttribute("readonly", ""); ta.className = "position-fixed top-0 start-0 opacity-0";
            modal.querySelector(".modal-content").appendChild(ta); ta.select();
            try { document.execCommand("copy"); done(); } catch (_) {}
            ta.remove();
        }
    }

    modal.querySelectorAll("[data-filter]").forEach(function (b) { b.addEventListener("click", function () { setFilter(b.getAttribute("data-filter")); }); });
    $("jrnCopy").addEventListener("click", copy);
    $("jrnClear").addEventListener("click", clear);
    modal.addEventListener("shown.bs.modal", function () { const body = list.closest(".modal-body"); body.scrollTop = body.scrollHeight; });
    new MutationObserver(relang).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    relang();
    add("info", function () { return tx.started || ""; });
    setFilter("all");

    return {
        add: add,
        clear: clear,
        onClear: function (fn) { log.onClear(fn); },
        entries: function () { return log.entries(); },
        log: log,
        text: copyText,
        refresh: render
    };
}

/* ============================================================================================================
 * The frame: App-Kit's template with the app's blocks, put into the page once.
 *   const root = await mountApp({ slug, name, version, template: new URL("./x_tpl.html", import.meta.url),
 *                                 mount: element | selector,   // where the app goes (else [data-ol-mount], else <body>)
 *                                 values: { … } });            // more {{values}} for the templates
 * Values every template has: {{slug}} {{title}} {{icon}} {{version}} {{module}} {{h1}} {{lead}} {{helpBtn}} {{helpTitle}},
 * and {{app.<slug>}}: the address of another app (a link such as href="{{app.video-editor}}").
 * The page may give any block itself (<template data-block="name">) or the whole app (an element with data-ol-app):
 * then that is used as it is.
 * ============================================================================================================ */
const KIT_TPL = new URL("./app-kit_tpl.html", import.meta.url);
const LAYOUT_CSS = new URL("../shared/layout.css", import.meta.url).href;
/* the styles every app has (shared/layout.css): a page that does not link them gets them here, before the app shows */
function layoutStyles() {
    if ([].some.call(document.querySelectorAll('link[rel="stylesheet"]'), function (l) { return l.href.split("?")[0] === LAYOUT_CSS; })) return Promise.resolve();
    return new Promise(function (done) {
        const l = document.createElement("link");
        l.rel = "stylesheet"; l.href = LAYOUT_CSS; l.onload = l.onerror = function () { done(); };
        document.head.appendChild(l);
        setTimeout(done, 4000);                                      // a slow network: the app shows anyway
    });
}
async function mountApp(opts) {
    const o = Object.assign({ slug: "", name: "", version: "", template: null, mount: null, values: null }, opts || {});
    const there = document.querySelector("[data-ol-app]");
    if (there) return there;                                         // rendered by the server, or written into the page
    const blocks = await Promise.all([loadBlocks(KIT_TPL), o.template ? loadBlocks(o.template) : Promise.resolve(new Map()), layoutStyles()]);
    const own = Object.assign({ slug: o.slug, title: "", icon: appIcon(o.slug), version: o.version, module: o.name,
                                h1: "", lead: "", helpBtn: "", helpTitle: "" }, o.values || {});
    // {{app.<slug>}}: the address of another app (places.js: its page on this site, else on openlibs.dev)
    const values = new Proxy(own, { get: function (t, k) {
        if (typeof k === "string" && !(k in t) && /^app\.[a-z0-9-]+$/.test(k)) return appLink(k.slice(4));
        return t[k];
    } });
    const frag = render("app", [pageBlocks(), blocks[1], blocks[0]], values);
    const root = frag.firstElementChild;
    if (root) root.setAttribute("data-ol-rendered", "browser");
    let place = typeof o.mount === "string" ? document.querySelector(o.mount) : o.mount;
    if (!place) place = document.querySelector("[data-ol-mount]");
    if (place && place.hasAttribute && place.hasAttribute("data-ol-mount")) place.replaceWith(frag);
    else (place || document.body).append(frag);
    return root;
}
/* The toolbar is one line (.ol-tb): where it is wider than the screen it scrolls sideways with a finger or a trackpad, and
   with the mouse wheel too (until its end, then the page scrolls on); its edges fade where buttons are hidden. On a
   right-to-left page it starts at the right (scrollLeft runs from 0 to minus the hidden width). */
function wireToolbar() {
    const bar = document.querySelector(".ol-tb");
    if (!bar || bar.olTb) return;
    bar.olTb = true;
    const hidden = function () { return bar.scrollWidth - bar.clientWidth; };
    const fade = function () {
        const max = hidden(), x = Math.abs(bar.scrollLeft);
        bar.classList.toggle("ol-tb-more-start", max > 1 && x > 1);
        bar.classList.toggle("ol-tb-more-end", max > 1 && x < max - 1);
    };
    bar.addEventListener("scroll", fade, { passive: true });
    bar.addEventListener("wheel", function (e) {
        const max = hidden(), x = Math.abs(bar.scrollLeft), d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
        if (max <= 1 || e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;   // a sideways swipe scrolls by itself
        if ((d < 0 && x <= 1) || (d > 0 && x >= max - 1)) return;                          // at its end the page scrolls on
        e.preventDefault();
        bar.scrollLeft += getComputedStyle(bar).direction === "rtl" ? -d : d;
    }, { passive: false });
    // the buttons change (labels from 992 px, buttons an app hides or adds, a language with longer words)
    if (typeof ResizeObserver === "function") new ResizeObserver(fade).observe(bar);
    else window.addEventListener("resize", fade);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fade);   // the icons' font makes the buttons wider
    if (typeof MutationObserver === "function") new MutationObserver(fade).observe(bar, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["class", "hidden"] });
    fade();
}
/* A row of joined choices across the width (.btn-group.w-100) whose words do not fit on one line, even with the smaller
   buttons of layout.css (a phone with the browser's bar at its side, a language with long words: "Persegi / Membulat /
   Lingkaran" in 162 points), shows its choices one under another, still joined (layout.css: .ol-stack). It is measured
   again when its width changes and when its words do (another language); a row that comes later (a block an app mounts
   itself: the font picker of shared/text-font.js) is watched too. */
function wireStacks() {
    const root = document.querySelector("[data-ol-app]") || document.body;
    if (root.olStacks || typeof ResizeObserver !== "function") return;
    root.olStacks = true;
    const SEL = ".btn-group.w-100", widths = new WeakMap(), seen = new WeakSet();
    const fit = function (g) {
        g.classList.remove("ol-stack");
        if (g.scrollWidth > g.clientWidth + 1) g.classList.add("ol-stack");
    };
    const sizes = new ResizeObserver(function (list) {
        const now = [];
        list.forEach(function (e) {
            const w = Math.round(e.contentRect.width);
            if (widths.get(e.target) === w) return;   // only its height changed (it was stacked or unstacked)
            widths.set(e.target, w);
            now.push(e.target);
        });
        // in the next frame: a row that changes its height inside this callback makes the browser report a loop
        if (now.length) requestAnimationFrame(function () { now.forEach(fit); });
    });
    const words = typeof MutationObserver === "function" ? new MutationObserver(function (list) {
        const done = new Set();
        list.forEach(function (m) {
            const el = m.target.nodeType === 1 ? m.target : m.target.parentElement, g = el && el.closest(SEL);
            if (g && !done.has(g)) { done.add(g); fit(g); }
        });
    }) : null;
    const watch = function (g) {
        if (seen.has(g)) return;
        seen.add(g);
        sizes.observe(g);
        if (words) words.observe(g, { subtree: true, childList: true, characterData: true });
    };
    root.querySelectorAll(SEL).forEach(watch);
    if (typeof MutationObserver === "function") new MutationObserver(function (list) {
        list.forEach(function (m) {
            m.addedNodes.forEach(function (n) {
                if (n.nodeType !== 1 || n instanceof SVGElement) return;   // the drawings of the editors hold no buttons
                if (n.matches(SEL)) watch(n);
                n.querySelectorAll(SEL).forEach(watch);
            });
        });
    }).observe(root, { subtree: true, childList: true });
    // the icons' font makes the buttons wider
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { root.querySelectorAll(SEL).forEach(fit); });
}
/* the result card stays in view while the settings scroll, when it fits the screen (the same in every app) */
function keepResultInView() {
    const card = document.getElementById("olResult");
    if (!card || typeof ResizeObserver !== "function") return;
    const check = function () { card.classList.toggle("ol-sticky", card.offsetHeight + 24 <= window.innerHeight); };
    new ResizeObserver(check).observe(card);
    window.addEventListener("resize", check);
    check();
}

/* On a phone or a tablet the two cards are one under the other, and the settings can be many screens long: a round button
   in the corner (#olJump) goes from the result to the settings and back, and from below the app (the instructions, the
   articles) back to it. Its arrow shows which way it goes; its words show beside the arrow for a moment when that
   changes. It hides while the cards are side by side, while all of the app is in view, while the keyboard is open for a
   field, and while a window is open (layout.css: .modal-open). t: the texts (the app's, else App-Kit's). */
function wireJump(t) {
    const btn = document.getElementById("olJump"), res = document.getElementById("olResult"), set = document.getElementById("olSettings");
    if (!btn || !res || !set || btn.olJump) return;
    btn.olJump = true;
    const ico = btn.querySelector(".bi"), words = btn.querySelector(".ol-jump-text");
    const coarse = window.matchMedia ? window.matchMedia("(pointer: coarse)") : { matches: false };
    let target = null, said = "", typing = false, timer = 0, frame = 0, fullH = 0, fullW = 0;
    // the height a bar that stays on top takes (the site's header; none in a window of the OS)
    function head() {
        let y = 0;
        document.querySelectorAll(".sticky-top, .fixed-top").forEach(function (el) {
            const r = el.getBoundingClientRect();
            if (r.height && r.top <= 1 && r.bottom > y && r.bottom < window.innerHeight / 3) y = r.bottom;
        });
        return y;
    }
    // a field the keyboard opens for (not a button, a box, a slider, a colour)
    function takesTyping(el) {
        if (!el || !el.tagName) return false;
        if (el.isContentEditable) return true;
        if (el.tagName === "TEXTAREA") return !el.readOnly;
        return el.tagName === "INPUT" && !el.readOnly && !/^(button|checkbox|radio|range|color|file|submit|reset|image|hidden)$/i.test(el.type);
    }
    // the keyboard is open: the visible part of the page is much lower than the screen without it (unknown: open)
    function keyboard() {
        const vv = window.visualViewport;
        return !vv || !fullH || vv.height < fullH * 0.8;
    }
    // where the button goes from here: null (no button), or { to: the card, key: its words, up: the card is above }
    function where() {
        const a = res.getBoundingClientRect(), b = set.getBoundingClientRect();
        if (!a.height || !b.height || (a.top < b.bottom && b.top < a.bottom)) return null;   // hidden, or side by side
        const top = head(), h = window.innerHeight, view = h - top;
        if (Math.min(a.top, b.top) >= top - 1 && Math.max(a.bottom, b.bottom) <= h + 1) return null;   // all of the app is in view
        const seen = Math.max(0, Math.min(a.bottom, h) - Math.max(a.top, top));   // how much of the result is on the screen
        let to = res, key = "jumpResult";                                          // above the app, or in the settings
        if (top + view / 2 >= Math.max(a.bottom, b.bottom)) key = "jumpApp";       // below the app: back to it
        else if (seen >= Math.min(a.height, view) / 2) { to = set; key = "jumpSettings"; }   // the result is in view
        return { to: to, key: key, up: to.getBoundingClientRect().top < top };
    }
    function update() {
        frame = 0;
        const w = typing && coarse.matches && keyboard() ? null : where();
        btn.hidden = !w;
        if (!w) return;
        target = w.to;
        ico.className = "bi " + (w.up ? "bi-arrow-up" : "bi-arrow-down");
        if (w.key === said) return;
        said = w.key;
        // its words name it for a screen reader too (folded, they are still read); the keys stay on it, so that a change
        // of language gives it the new words (texts())
        words.setAttribute("data-i18n", said); btn.setAttribute("data-i18n-title", said);
        const s = t(said);
        words.textContent = s; btn.setAttribute("title", s);
        btn.classList.add("ol-jump-open");
        clearTimeout(timer);
        timer = setTimeout(function () { btn.classList.remove("ol-jump-open"); }, 2500);
    }
    function plan() { if (!frame) frame = requestAnimationFrame(update); }
    function measure() {
        const vv = window.visualViewport;
        if (vv) { if (Math.abs(vv.width - fullW) > 1) { fullW = vv.width; fullH = vv.height; } else fullH = Math.max(fullH, vv.height); }
        plan();
    }
    btn.addEventListener("click", function () {
        if (!target) return;
        const r = target.getBoundingClientRect(), calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: Math.max(0, window.scrollY + r.top - head() - 8), behavior: calm ? "auto" : "smooth" });
        // the card's title takes the focus: a screen reader goes on from there, and so does the keyboard
        const title = target.querySelector(".ol-card-title");
        if (title) { if (!title.hasAttribute("tabindex")) title.setAttribute("tabindex", "-1"); title.focus({ preventScroll: true }); }
        clearTimeout(timer);
        btn.classList.remove("ol-jump-open");
    });
    window.addEventListener("scroll", plan, { passive: true });
    window.addEventListener("resize", measure);
    if (window.visualViewport) window.visualViewport.addEventListener("resize", measure);
    document.addEventListener("focusin", function (e) { typing = takesTyping(e.target); plan(); });
    document.addEventListener("focusout", function () { setTimeout(function () { typing = takesTyping(document.activeElement); plan(); }, 0); });
    if (typeof ResizeObserver === "function") { const ro = new ResizeObserver(plan); ro.observe(res); ro.observe(set); }
    measure();
}

export async function createApp(opts) {
    const o = Object.assign({ slug: "", name: "", version: "", base: null, lang: "en", state: null, project: null, features: {}, onText: null,
                              beforeUndo: null, keys: {}, work: null, ownKeys: [], journal: null, helpName: "", template: null, mount: null, values: null }, opts || {});
    // the frame first (App-Kit's template with the app's blocks), so the rest finds its elements
    if (o.template || o.mount) await mountApp({ slug: o.slug, name: o.name, version: o.version, template: o.template, mount: o.mount, values: o.values });
    // the app's own text keys for App-Kit's journal lines (an app may have its own names for them)
    const K = Object.assign({ undo: "logUndo", redo: "logRedo", nothingUndo: "logNothingUndo", nothingRedo: "logNothingRedo",
                              exported: "logExported", imported: "logImported", importError: "logImportError" }, o.keys);
    const F = Object.assign({}, FEATURES, o.features);
    const $ = function (id) { return document.getElementById(id); };
    const hide = function (id) { const el = $(id); if (el) el.classList.add("d-none"); };
    const base = o.base ? String(o.base).replace(/\/?$/, "/") : "./";
    let I18N = {}, KIT = {}, lang = o.lang || "en", history = [], index = -1, autosave = null, journal = null;

    /* ----- texts ----- */
    async function loadLocale(code) {
        try { const r = await fetch(new URL("locales/" + code + ".json", base), { cache: "no-store" }); if (r.ok) return await r.json(); } catch (_) {}
        return null;
    }
    // App-Kit's own texts (the frame): app-kit/locales/<lang>.json, under the app's (an app may word them its own way)
    async function loadKit(code) {
        try { const r = await fetch(new URL(code + ".json", JOURNAL_TEXTS)); if (r.ok) return await r.json(); } catch (_) {}
        return null;
    }
    function t(key, params) {
        let s = I18N[key] != null ? I18N[key] : KIT[key] != null ? KIT[key] : key;
        if (params) for (const k in params) s = String(s).split("{" + k + "}").join(params[k]);
        return s;
    }
    function applyText(root) {
        // texts: false — the app puts its texts on the page itself (e.g. its library has its own translations);
        // App-Kit then only tells it the language changed (onText)
        if (F.texts === false) { if (o.onText) try { o.onText(); } catch (_) {} return; }
        document.documentElement.setAttribute("lang", lang);
        document.documentElement.setAttribute("dir", RTL.indexOf(lang) >= 0 ? "rtl" : "ltr");
        texts(root || document);
        if (o.onText) try { o.onText(); } catch (_) {}
    }
    /* the texts of a part of the page (an element, or a piece copied from the template) */
    function texts(root) {
        const all = function (sel) { return root.querySelectorAll(sel); };
        all("[data-i18n]").forEach(function (el) { el.textContent = t(el.getAttribute("data-i18n")); });
        // a text with markup of its own (<kbd>, <b>): the app's own locale files, never what a user typed
        all("[data-i18n-html]").forEach(function (el) { el.innerHTML = t(el.getAttribute("data-i18n-html")); });
        all("[data-i18n-title]").forEach(function (el) { el.setAttribute("title", t(el.getAttribute("data-i18n-title"))); });
        all("[data-i18n-placeholder]").forEach(function (el) { el.setAttribute("placeholder", t(el.getAttribute("data-i18n-placeholder"))); });
        all("[data-i18n-label]").forEach(function (el) { el.setAttribute("aria-label", t(el.getAttribute("data-i18n-label"))); });
        return root;
    }
    /* a copy of a piece of the template (<template data-block="name">) with its texts in the current language:
       the element when the piece is one element, else a DocumentFragment */
    function piece(name) {
        const f = block(document.querySelector("[data-ol-app]"), name);
        if (F.texts !== false) texts(f);
        return f.childElementCount === 1 ? f.firstElementChild : f;
    }
    async function setLang(code) {
        const want = lang = code || "en";
        const both = await Promise.all([loadLocale(want), loadKit(want)]);
        const d = both[0] || (await loadLocale("en")) || {}, k = both[1] || (await loadKit("en")) || {};
        if (want !== lang) return;
        I18N = d; KIT = k; applyText(); if (journal) journal.refresh();
    }

    /* ----- journal ----- */
    function log(level, msg) { if (journal) journal.add(level, msg); }

    /* ----- undo / redo ----- */
    function snap() { return JSON.stringify(o.state.get()); }
    function buttons() { if (F.undo === "own") return; const u = $("undoBtn"), r = $("redoBtn"); if (u) u.disabled = index <= 0; if (r) r.disabled = index >= history.length - 1; }
    function changed() { if (autosave) autosave.touch(); }
    /* one undo step for the state as it is now (call after every finished change) */
    function commit(silent) {
        if (!o.state) return;
        // undo: "own" (or none): App-Kit keeps no history, it only tells the autosave
        if (F.undo === "own" || !F.undo) { if (!silent) changed(); return; }
        const s = snap();
        if (history[index] === s) return;
        history = history.slice(0, index + 1); history.push(s); index = history.length - 1;
        buttons(); if (!silent) changed();
    }
    function go(step) {
        if (o.beforeUndo) try { o.beforeUndo(); } catch (_) {}   // e.g. a change waiting to become an undo step
        const n = index + step;
        if (n < 0 || n >= history.length) { log("info", t(step < 0 ? K.nothingUndo : K.nothingRedo)); return; }
        index = n; o.state.set(JSON.parse(history[index])); buttons(); log("ok", t(step < 0 ? K.undo : K.redo)); changed();
    }
    /* a journal line with a file name: the text's {name}, or ": name" after it */
    function named(key, name) { const s = t(key, { name: name }); return s.indexOf(name) >= 0 ? s : s + ": " + name; }
    function reset() { history = []; index = -1; commit(true); }

    /* ----- project file ----- */
    function exportProject() {
        const n = o.project && o.project.name, name = (typeof n === "function" ? n() : n) || (o.slug + "-project.json");
        // the file: { app, version, state }, or the app's own form (project.build() -> object; project.parse reads it back)
        const data = projectData();
        saveFile(new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }), name);
        log("ok", t(K.exported));
    }
    /* opens a project from its data (the object of a project file); false when it is not this app's project */
    async function applyProject(d) {
        // the app's own project, or another form the app reads itself (project.parse(data) -> state or null)
        const own = o.project && o.project.parse ? o.project.parse(d) : null;
        const st = own || (d && d.app === o.slug && d.state ? d.state : null);
        if (!st) return false;
        await o.state.set(st); commit();
        return true;
    }
    function projectData() { return o.project && o.project.build ? o.project.build() : { app: o.slug, version: o.version, state: o.state.get() }; }
    async function importProject(file) {
        try {
            if (!(await applyProject(JSON.parse(await file.text())))) throw new Error("not a project");
            log("ok", named(K.imported, file.name));
        } catch (e) { log("error", named(K.importError, file.name)); }
    }

    /* ----- the settings of the OS: their file loaded here (Import window), the mark while they are kept ----- */
    function wireOsSettings() {
        const input = $("osSettingsFile"), load = $("osSettingsLoad"), mark = $("osMark"), remove = $("osRemove");
        const markBtn = $("osMarkBtn"), info = $("osMarkInfo"), open = $("osOpen");
        if (!input || !load) return;
        // a tap on the mark tells what the settings are (a hover title does not show on a phone)
        const showInfo = function (on) {
            if (!info || !markBtn) return;
            info.classList.toggle("d-none", !on); markBtn.setAttribute("aria-expanded", on ? "true" : "false");
        };
        if (markBtn) markBtn.addEventListener("click", function () { showInfo(markBtn.getAttribute("aria-expanded") !== "true"); });
        if (open) open.href = appLink("os");   // the OS of this site in the page's language, else on openlibs.dev
        const show = function () {
            const s = osSettings(), name = s && s.profile && typeof s.profile.name === "string" ? s.profile.name.trim() : "";
            if (!mark) return;
            mark.classList.toggle("d-none", !s); mark.classList.toggle("d-inline-flex", !!s);
            if (!s) showInfo(false);
            const who = $("osMarkWho"), n = $("osMarkName");
            if (who && n) { n.textContent = name; who.classList.toggle("d-none", !name); who.classList.toggle("d-inline-flex", !!name); }
        };
        input.addEventListener("change", function () { load.disabled = !input.files.length; });
        load.disabled = true;
        load.addEventListener("click", async function () {
            const f = input.files[0];
            if (!f) return;
            let s = null;
            try { s = readOsSettings(await f.text()); } catch (_) { s = null; }
            if (!s) { log("error", named("osBad", f.name)); return; }
            // another user of the OS is the administrator: the file gives no rights here
            if (s.admin === true && !mayAdmin()) s = Object.assign({}, s, { admin: false });
            // external access the file turns on that is off here now (from the start it is on): the person sees what it
            // lets out of the browser, and agrees, or loads without it (it stays off, as it is)
            const ext = externalOn(s).filter(function (k) { return !externalAllowed(k); });
            if (ext.length) {
                const ok = await askExternal(ext);
                if (ok === null) return;
                if (!ok) { const off = Object.assign({}, s.external); ext.forEach(function (k) { off[k] = false; }); s = Object.assign({}, s, { external: off }); }
            }
            s.layoutPending = true;      // the OS takes the folders and shortcuts of the file the next time it starts
            if (!saveOsSettings(s)) { log("error", named("osBad", f.name)); return; }
            input.value = ""; load.disabled = true;
            log("ok", named("osLoaded", f.name));
            const m = $("importModal"); if (m) Modal.getOrCreateInstance(m).hide();
        });
        if (remove) remove.addEventListener("click", function () { removeOsSettings(); log("ok", t("osRemoved")); });
        onOsSettings(show);
        show();
    }
    /* the window that asks before external access turns on: true (turn on), false (load without it), null (cancel) */
    function askExternal(kinds) {
        const m = $("osExtModal"), list = $("osExtList");
        if (!m || !list) return Promise.resolve(false);
        list.replaceChildren();
        kinds.forEach(function (k) {
            const li = piece("os-ext-item");
            li.textContent = t("osExt." + k);
            list.appendChild(li);
        });
        return new Promise(function (resolve) {
            let answer = null;
            const on = $("osExtOn"), off = $("osExtOff");
            const pick = function (v) { return function () { answer = v; Modal.getOrCreateInstance(m).hide(); }; };
            const a = pick(true), b = pick(false);
            on.addEventListener("click", a); off.addEventListener("click", b);
            m.addEventListener("hidden.bs.modal", function done() {
                m.removeEventListener("hidden.bs.modal", done); on.removeEventListener("click", a); off.removeEventListener("click", b);
                resolve(answer);
            });
            const imp = $("importModal");
            if (imp && imp.classList.contains("show")) {
                imp.addEventListener("hidden.bs.modal", function next() { imp.removeEventListener("hidden.bs.modal", next); Modal.getOrCreateInstance(m).show(); });
                Modal.getOrCreateInstance(imp).hide();
            } else Modal.getOrCreateInstance(m).show();
        });
    }

    /* ----- inside the OS: what the OS can ask this app (shared/os-link.js) ----- */
    let libMod = null;
    async function lib() {
        if (!libMod) libMod = await import(String(new URL(o.slug + ".js", o.base ? base : new URL("../../../" + o.slug + "/src/", import.meta.url))));
        return libMod;
    }
    function libFns(m) {
        const out = {}, d = m && m.default;
        if (d && typeof d === "object") Object.keys(d).forEach(function (k) { if (typeof d[k] === "function") out[k] = d[k].bind(d); });
        Object.keys(m || {}).forEach(function (k) { if (k !== "default" && typeof m[k] === "function" && !out[k]) out[k] = m[k]; });
        return out;
    }
    function press(id) { const b = $(id); if (!b || b.disabled || b.classList.contains("d-none")) return false; b.click(); return true; }
    function osMethods() {
        return {
            info: function () { const h = $("h1"); return { slug: o.slug, name: o.name, version: o.version, lang: lang, title: (h && h.textContent.trim()) || o.name }; },
            undo: function () { return press("undoBtn"); },
            redo: function () { return press("redoBtn"); },
            project: function () { return o.state ? projectData() : null; },
            openProject: async function (data, name) {
                const ok = !!o.state && await applyProject(data);
                log(ok ? "ok" : "error", named(ok ? K.imported : K.importError, name || o.slug + "-project.json"));
                return ok;
            },
            places: function (type, name) { return slotsFor(o.slug, type, name); },
            open: function (file, places) { return deliver(o.slug, file, places, log); },
            journal: function () { return journal ? journal.entries() : []; },
            lang: function (code) { return setLang(code).then(function () { return lang; }); },
            // the site's "Prepare to work offline" for this page (the OS gets its apps ready with it): the site's
            // offline.js answers the event "ol:prepare" with its work; it may still be loading, so ask again a few times
            offline: async function () {
                for (let i = 0; i < 80; i++) {
                    const ev = new CustomEvent("ol:prepare", { detail: { work: null } });
                    document.dispatchEvent(ev);
                    if (ev.detail.work) return ev.detail.work;
                    await new Promise(function (done) { setTimeout(done, 100); });
                }
                return { status: "none" };
            },
            libMethods: async function () { return Object.keys(libFns(await lib())); },
            lib: async function (name) {
                const fns = libFns(await lib()), fn = fns[name];
                if (!fn) throw new Error("no function: " + name);
                return fn.apply(null, Array.prototype.slice.call(arguments, 1));
            }
        };
    }

    /* ----- read aloud: a button reads parts of the page with the device's voices, in App-Kit's texts ----- */
    function readAloud(button, ro) { return readButton(button, Object.assign({ t: t }, ro)); }

    /* ----- start ----- */
    if (o.base && F.intro) wireIntro(new URL("locales/intro/", base));   // intro: false — the app sets h1 / lead itself
    // the Instructions modal; helpName: the name its title uses when it differs from the library name
    if (F.help && o.base) wireHelp({ name: o.helpName || o.name, base: new URL("locales/help/", base), piece: piece, read: canRead() ? readAloud : null });
    else hide("helpBtn");
    const first = await Promise.all([loadLocale(lang), loadKit(lang)]);
    I18N = first[0] || (await loadLocale("en")) || {};
    KIT = first[1] || (await loadKit("en")) || {};
    // the journal window (createJournal above); journal: { copyExtra } adds the app's own text to Copy (e.g. an engine log)
    if (F.journal) journal = createJournal(Object.assign({ name: o.name, version: o.version }, o.journal || {})); else hide("journalBtn");
    applyText();
    if ($("footVersion")) $("footVersion").textContent = o.version;
    keepResultInView();
    wireToolbar();
    wireStacks();
    wireJump(t);
    document.addEventListener("app:lang", function (e) { setLang(e.detail.code); });

    const ownUndo = F.undo === "own";   // the app keeps its own undo (buttons and Ctrl+Z / Ctrl+Y are its own)
    if (ownUndo) { /* nothing to wire */ }
    else if (F.undo && o.state) {
        if ($("undoBtn")) $("undoBtn").addEventListener("click", function () { go(-1); });
        if ($("redoBtn")) $("redoBtn").addEventListener("click", function () { go(1); });
    } else { hide("undoBtn"); hide("redoBtn"); }
    if (F.project && o.state) {
        if ($("exportSaveBtn")) $("exportSaveBtn").addEventListener("click", exportProject);
        if ($("importSaveBtn")) $("importSaveBtn").addEventListener("click", function () { const f = $("importProject") && $("importProject").files[0]; if (f) importProject(f); });
    }
    if (F.autosave && (o.state || o.work)) {
        // what is kept in the browser: the state, or more when the app gives work: { get, restore } (e.g. uploaded files)
        const getWork = o.work && o.work.get ? o.work.get : function () { return { state: o.state.get() }; };
        autosave = createAutosave(o.slug, getWork, { skipUntilChanged: true });
        if ($("restoreWork")) wireRestore({ button: $("restoreWork"), info: $("restoreWorkInfo"), key: o.slug,
            legacy: o.work && o.work.legacy,     // an older place the app kept its work in (optional)
            apply: async function (saved) {
                if (o.work && o.work.restore) await o.work.restore(saved);
                else if (saved && saved.state) o.state.set(saved.state);
                commit();
                log("ok", t("logRestored"));
            } });
    }
    if (F.shortcuts) document.addEventListener("keydown", function (e) {
        const tag = (e.target && e.target.tagName) || "";
        if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
        const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable);
        const open = function (id) { const m = $(id); if (m) { e.preventDefault(); Modal.getOrCreateInstance(m).show(); } };
        if (document.querySelector(".modal.show") || o.ownKeys.indexOf(e.code) >= 0) return;   // a key the app keeps for itself
        if ((e.code === "KeyZ" || e.code === "KeyY") && (ownUndo || !F.undo)) return;
        if (e.code === "KeyZ" && !typing && F.undo) { e.preventDefault(); go(e.shiftKey ? 1 : -1); }
        else if (e.code === "KeyY" && !typing && F.undo) { e.preventDefault(); go(1); }
        else if (e.code === "KeyS") open("exportModal");
        else if (e.code === "KeyO") open("importModal");
        else if (e.code === "KeyJ" && F.journal) open("journalModal");
    });
    if (o.state) reset();
    // inside the OS: the link first (it keeps the saved files for the OS, before "Open in another app" sees them)
    if (inOs()) linkToOs({ slug: o.slug, name: o.name, version: o.version, methods: osMethods(), journal: journal });
    else wireOsSettings();
    if (F.share !== false) wireShare({ slug: o.slug, lang: lang, log: log });
    // the first onText ran while the app was still waiting for this object (its own t() had no texts yet):
    // tell it once more right after it has the object
    if (o.onText) setTimeout(function () { try { o.onText(); } catch (_) {} }, 0);

    return { t: t, log: log, commit: commit, touch: changed, reset: reset, applyText: applyText, setLang: setLang, lang: function () { return lang; },
             texts: function () { return I18N; }, translate: texts, piece: piece, journal: journal, exportProject: exportProject, importProject: importProject,
             openProject: applyProject, project: projectData, saveFile: saveFile, inOs: inOs(), canRead: canRead, readAloud: readAloud,
             // the template's lists and states (shared/tpl.js): fill(root, lists), refill(holder, lists), state(el, name);
             // refill also puts the texts of the page language into the fresh copy (its pattern was kept in the first one)
             fill: fill, refill: function (holder, lists) { refill(holder, lists); if (holder && F.texts !== false) texts(holder); return holder; },
             state: state };
}

/** App-Kit's own version (the package @openlibsdev/app-kit) */
export const VERSION = "1.0.0";

export default { createApp, mountApp, createJournal, Journal, VERSION };
export { mountApp, createJournal, Journal };
