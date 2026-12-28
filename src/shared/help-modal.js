/*!
 * help-modal — the "Instructions" button and modal shared by every module page.
 *
 * The page carries the static markup (the toolbar button #helpBtn after Journal and
 * the modal #helpModal with an empty #helpAccordion); this script fills it in the page
 * language (<html lang>) and follows language changes without a reload.
 *
 *   Shared texts (button, title pattern, Close): shared/locales/help/<lang>.json
 *     { "button": "...", "title": "How to use {name} — detailed instructions", "close": "..." }
 *   Module texts: <module>/locales/help/<lang>.json
 *     { "sections": [ ["Title", "Body"], ... ] }
 *   A body that contains "<" is HTML (the module's own trusted texts), any other body
 *   is plain text, one paragraph per line. A missing language falls back to English.
 *   "Read aloud" (#helpRead, opts.read: App-Kit's app.readAloud; a browser that cannot speak keeps it hidden): the
 *   instructions from the open section to the end, each section opened when its turn comes; a press on another
 *   section's title goes on from there; closing the window stops it.
 *   The look comes from the template (app-kit_tpl.html): the piece "help-section" is copied for each section
 *   (data-help="title" / "panel" / "body" mark its parts, data-ol-states its look open and closed), "help-para"
 *   for each paragraph of a plain text. opts.piece(name) gives a copy of a piece (App-Kit passes its own).
 *
 *   // src/<module>/<module>_help.js
 *   import { wireHelp } from "../shared/help-modal.js";
 *   export function initHelp() { wireHelp({ name: "Logo Maker", base: new URL("./locales/help/", import.meta.url) }); }
 */
import { block, state } from "./tpl.js";

const SHARED = new URL("./locales/help/", import.meta.url);

function loader(base) {
    const cache = {};
    return function load(lang) {
        if (!cache[lang]) {
            cache[lang] = fetch(new URL(lang + ".json", base))
                .then(function (r) { return r.ok ? r.json() : null; })
                .catch(function () { return null; })
                .then(function (d) { return d || (lang === "en" ? {} : load("en")); });
        }
        return cache[lang];
    };
}

/* a copy of a piece of the template: the one element it holds */
function copier(opts) {
    if (opts && typeof opts.piece === "function") return opts.piece;
    return function (name) { const f = block(document.querySelector("[data-ol-app]"), name); return f.firstElementChild || f; };
}

function fillBody(el, body, piece) {
    el.textContent = "";
    if (body.indexOf("<") >= 0) { el.innerHTML = body; return; }
    body.split("\n").forEach(function (line) {
        const p = piece("help-para");
        p.textContent = line;
        el.appendChild(p);
    });
}

function render(acc, sections, piece) {
    const open = acc.querySelector("[data-help=panel].show");
    const openIdx = open ? +open.id.replace("helpSec", "") : 1;
    acc.textContent = "";
    sections.forEach(function (s, i) {
        const n = i + 1, shown = n === openIdx, item = piece("help-section");
        const title = item.querySelector("[data-help=title]"), panel = item.querySelector("[data-help=panel]");
        title.textContent = s[0];
        title.setAttribute("data-bs-target", "#helpSec" + n);
        title.setAttribute("aria-controls", "helpSec" + n);
        title.setAttribute("aria-expanded", shown ? "true" : "false");
        panel.id = "helpSec" + n;
        state(title, shown ? "open" : "closed"); state(panel, shown ? "open" : "closed");
        fillBody(item.querySelector("[data-help=body]"), s[1] || "", piece);
        acc.appendChild(item);
    });
}

/* the parts of a section's text read one after another: headings, paragraphs, list items, table rows, notes
   (a paragraph inside a list item or a note is read with it); a text with none of them is read whole */
function sectionBlocks(body) {
    const sel = "h3, h4, h5, h6, p, li, tr, dt, dd, .alert";
    const els = Array.from(body.querySelectorAll(sel)).filter(function (el) {
        const up = el.parentElement && el.parentElement.closest(sel);
        return !(up && body.contains(up)) && !el.closest("pre, code");
    });
    if (!els.length) return body.textContent.trim() ? [{ text: body.textContent, el: body }] : [];
    return els.map(function (el) {
        const text = el.tagName === "TR" ? Array.from(el.cells).map(function (c) { return c.textContent.trim(); }).filter(Boolean).join(", ") : el.textContent;
        return { text: text, el: el };
    });
}

function wireRead(acc, read) {
    const btn = document.getElementById("helpRead"), msg = document.getElementById("helpReadMsg"), modal = document.getElementById("helpModal");
    if (!btn || !read) return;
    let opening = null, start = 0;
    const panelOf = function (item) { return item && item.querySelector("[data-help=panel]"); };
    const reader = read(btn, {
        blocks: function () {
            const out = [], open = acc.querySelector("[data-help=panel].show");
            start = 0;
            Array.prototype.forEach.call(acc.children, function (item) {
                const title = item.querySelector("[data-help=title]"), body = item.querySelector("[data-help=body]");
                if (panelOf(item) === open) start = out.length;
                if (title) out.push({ text: title.textContent, el: title, item: item });
                if (body) sectionBlocks(body).forEach(function (b) { b.item = item; out.push(b); });
            });
            return out;
        },
        from: function () { return start; },
        onBlock: function (b) {          // its section opens (the open one closes: one at a time)
            const p = panelOf(b.item), title = b.item && b.item.querySelector("[data-help=title]");
            if (p && title && !p.classList.contains("show") && !p.classList.contains("collapsing")) { opening = p; title.click(); }
        },
        message: function (s) { if (msg) { msg.textContent = s; msg.classList.toggle("d-none", !s); } }
    });
    // the person opens another section while it reads: the reading goes there
    acc.addEventListener("show.bs.collapse", function (e) {
        const p = e.target;
        if (p === opening) { opening = null; return; }
        if (reader.reading()) reader.seek(function (b) { return panelOf(b.item) === p; });
    });
    if (modal) {
        modal.addEventListener("hide.bs.modal", function () { reader.stop(); });
        modal.addEventListener("show.bs.modal", function () { if (msg) { msg.textContent = ""; msg.classList.add("d-none"); } });
    }
    btn.classList.remove("d-none");
}

function wireHelp(opts) {
    const acc = document.getElementById("helpAccordion");
    if (!acc) return;
    const loadShared = loader(SHARED), loadModule = loader(opts.base), piece = copier(opts);
    const name = opts.name || document.title;
    function set(id, text, attr) {
        const el = document.getElementById(id);
        if (!el || !text) return;
        if (attr) el.setAttribute(attr, text); else el.textContent = text;
    }
    function lang() { return document.documentElement.getAttribute("lang") || "en"; }
    let shared = null;   // the shared texts of the current language
    const h1 = document.getElementById("h1");   // the app's name in the page language (the h1), else the module name
    function title() {
        if (shared) set("helpTitleTxt", (shared.title || "{name}").replace("{name}", (h1 && h1.textContent.trim()) || name));
    }
    function apply() {
        const l = lang();
        Promise.all([loadShared(l), loadModule(l)]).then(function (r) {
            if (l !== lang()) return;   // the language changed again meanwhile
            const t = r[0], m = r[1];
            shared = t;
            set("helpBtnTxt", t.button);
            set("helpBtn", t.button, "title");
            title();
            set("helpCloseTxt", t.close);
            set("helpX", t.close, "aria-label");
            render(acc, m.sections || [], piece);
        });
    }
    apply();
    wireRead(acc, opts.read);
    new MutationObserver(apply).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    // the heading can arrive later (an app put into the page by its template gets its name with the intro texts)
    if (h1) new MutationObserver(title).observe(h1, { childList: true, characterData: true, subtree: true });
}
export { wireHelp };
