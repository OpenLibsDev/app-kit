/*!
 * read-aloud.js — the "Read aloud" buttons of the apps (App-Kit: the Instructions window, app.readAloud(); the health
 * calculator's result; the pages of a PDF): parts of a page read aloud with the voices of the device.
 * The voices come from Text-To-Speech, loaded at the first press: by its name "@openlibsdev/text-to-speech" when the
 * page's import map has it, else from the site's folder. The voice and the speed chosen in OpenLibs OS (Settings →
 * Voice) are used when the person chose them there (shared/os-settings.js). Nothing is asked of the browser before
 * the first press (no list of voices read in advance).
 *
 *   import { canRead, readButton } from "../shared/read-aloud.js";
 *   if (canRead()) button.classList.remove("d-none");     // a browser that cannot speak at all keeps it hidden
 *   const reader = readButton(button, {
 *       t,                                // the texts (App-Kit's): readAloud, readStop, readNoVoice, readNoLocal, readNetwork,
 *                                         // readAllowed, readBusy, readError ({name}: a language)
 *       blocks: () => [{ text, el }],     // what to read, in order (asked at each press); el: the element it shows
 *       lang: () => "ru",                 // their language (default: the page's); "auto": the one the text is written in
 *       from: () => 0,                    // the block to begin with (optional)
 *       onBlock: (block, index) => {},    // a block begins: bring it into sight (open its section, turn to its page)
 *       onEnd: () => {},                  // the reading ended, or it was stopped
 *       message: (text) => {}             // a message for the person (no voice for the language …); "" takes it away
 *   });
 *   reader.stop(); reader.seek(index); reader.reading()   // seek: go on from that block
 * from and seek also take a test of a block, (b) => b.page >= 3: the first block that passes it.
 * A block with an element is marked (.ol-read-now, shared/layout.css) and kept in sight while it is read, unless the
 * person scrolled a moment ago. The button's icon (<i class="bi">) and its text (an element with data-read-label,
 * else its title) say what a press does: read, or stop. Esc stops it too (a window that is open closes first), and so
 * does a new language of the page.
 * License: MIT.
 */
import { osSettings } from "./os-settings.js";

const ERRORS = { network: "readNetwork", "not-allowed": "readAllowed", "audio-busy": "readBusy", "audio-hardware": "readBusy" };
/* the own names of the languages a browser may not know (Chrome has no Tibetan; some builds lack these three) */
const OWN_NAMES = { bo: "བོད་ཡིག", eu: "euskara", is: "íslenska", sq: "shqip" };
let lib = null;
let current = null;         // the reader speaking now: a new one stops it (one voice at a time)

/** whether this browser can speak at all */
function canRead() {
    return typeof window !== "undefined" && !!window.speechSynthesis && typeof window.SpeechSynthesisUtterance === "function";
}

/* Text-To-Speech: by its name in the import map (a page with our packages), else next to this folder (the site) */
function tts() {
    if (!lib) {
        let url;
        try { url = import.meta.resolve("@openlibsdev/" + "text-to-speech"); if (!/^[a-z][a-z0-9+.-]*:/i.test(url)) url = ""; } catch (_) { url = ""; }
        if (!url) url = new URL("../" + "text-to-speech/text-to-speech.js", import.meta.url).href;
        lib = import(/* @vite-ignore */ url).then(function (m) { return m.default || m; }).catch(function (e) { lib = null; throw e; });
    }
    return lib;
}

/* a block without a full stop gets one: the voice ends it as a sentence */
function sentence(s) {
    if (/[.!?…:;。！？।།»”"')\]]$/u.test(s)) return s;
    return s + (/[\u3040-\u30ff\u3400-\u9fff]/u.test(s) ? "。" : /[\u0900-\u097f]/u.test(s) ? "।" : /[\u0f00-\u0fff]/u.test(s) ? "།" : ".");
}

/* the name of a language in the page's language */
function langName(lang, page) {
    const code = String(lang).split("-")[0];
    try {
        const known = Intl.DisplayNames.supportedLocalesOf([page]).length > 0;
        const n = known ? new Intl.DisplayNames([page], { type: "language" }).of(lang) : "";
        if (n && n !== lang && n !== code) return n;
    } catch (_) { /* below */ }
    return OWN_NAMES[code] || code;
}

function readButton(button, opts) {
    const o = Object.assign({ t: function (k) { return k; }, blocks: null, lang: null, from: null, onBlock: null, onEnd: null, message: null }, opts || {});
    const calm = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    let T = null, reader = null, blocks = [], text = "", now = -1, userAt = 0, asks = 0, on = false;
    const self = { stop: stop, seek: seek, reading: function () { return on; }, label: function () { paint(); } };

    const say = function (s) { if (o.message) try { o.message(s || ""); } catch (_) { /* the app's own */ } };
    function paint() {
        const icon = button.querySelector(".bi"), label = o.t(on ? "readStop" : "readAloud"), span = button.querySelector("[data-read-label]");
        if (icon) { icon.classList.toggle("bi-volume-up", !on); icon.classList.toggle("bi-stop-fill", on); }
        if (span) span.textContent = label;
        else { button.title = label; button.setAttribute("aria-label", label); }
        button.setAttribute("aria-pressed", on ? "true" : "false");
    }

    /* ----- the person scrolls: the reading stops following for a while ----- */
    const mine = function () { userAt = Date.now(); };
    window.addEventListener("wheel", mine, { passive: true });
    window.addEventListener("touchmove", mine, { passive: true });
    window.addEventListener("keydown", function (e) { if (/^(Page|Arrow(Up|Down)|Home|End)/.test(e.key)) mine(); });

    /* ----- the block being read: marked, and brought into sight ----- */
    function show(el) {
        if (Date.now() - userAt < 5000 || !el.isConnected) return;
        el.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
    }
    function mark(i) {
        const old = blocks[now];
        if (old && old.el) old.el.classList.remove("ol-read-now");
        now = i;
        const b = blocks[i];
        if (!b) return;
        if (o.onBlock) try { o.onBlock(b, i); } catch (_) { /* the app's own */ }
        if (b.el) {
            b.el.classList.add("ol-read-now");
            show(b.el);
            setTimeout(function () { if (now === i && on) show(b.el); }, 420);   // after a section opened (its height moved)
        }
    }
    const blockAt = function (pos) { for (let i = 0; i < blocks.length; i++) if (pos < blocks[i].end + 2) return i; return blocks.length - 1; };
    const partAt = function (pos) { const ps = reader.parts; for (let i = 0; i < ps.length; i++) if (ps[i].end > pos) return i; return ps.length - 1; };

    function finish() {
        reader = null; on = false;
        if (current === self) current = null;
        mark(-1);
        paint();
        if (o.onEnd) try { o.onEnd(); } catch (_) { /* the app's own */ }
    }
    function stop() {
        asks++;
        const r = reader;
        if (r) r.stop();          // its end calls finish()
        else if (on) finish();
    }
    const indexOf = function (x) { return typeof x === "function" ? blocks.findIndex(x) : Math.floor(Number(x) || 0); };
    /* goes on from a block (its index, or a test of it); false when there is none such */
    function seek(x) {
        const i = indexOf(x);
        if (!reader || !blocks[i]) return false;
        userAt = 0;               // the person asked for that block: it comes into sight
        reader.seek(partAt(blocks[i].start));
        return true;
    }

    /* Safari gives a voice only to a page that spoke in a click: a silent word now, before anything is loaded */
    function unlock() {
        try { const u = new window.SpeechSynthesisUtterance(" "); u.volume = 0; window.speechSynthesis.speak(u); } catch (_) { /* no voice here */ }
    }
    async function start() {
        say("");
        if (current && current !== self) current.stop();
        current = self;
        const my = ++asks;
        on = true; paint();
        if (!T) unlock();
        try {
            if (!T) T = await tts();
            const list = await T.voices();
            if (my !== asks) return;
            // what is read: the blocks, each a sentence at least, one after another
            blocks = [];
            (o.blocks ? o.blocks() : []).forEach(function (b) {
                const s = String((b && b.text) || "").replace(/\s+/g, " ").trim();
                if (s) blocks.push(Object.assign({}, b, { text: sentence(s) }));
            });
            let at = 0;
            blocks.forEach(function (b) { b.start = at; at += b.text.length; b.end = at; at += 2; });
            text = blocks.map(function (b) { return b.text; }).join("\n\n");
            if (!blocks.length) { finish(); return; }
            // the language, and a voice for it
            const v = (osSettings() || {}).voice || {}, local = !!v.local;
            const page = document.documentElement.getAttribute("lang") || "en", prefer = [page].concat(navigator.languages || []);
            let lang = (o.lang && o.lang()) || page;
            if (lang === "auto") {
                const seen = T.guessLang(text.slice(0, 3000), { lang: page, langs: T.languages(list, { localOnly: local }), prefer });
                if (!seen && list.length) {
                    const its = T.guessLang(text.slice(0, 3000), { lang: page, prefer });
                    const any = local && T.guessLang(text.slice(0, 3000), { lang: page, langs: T.languages(list), prefer });
                    finish(); say(o.t(any ? "readNoLocal" : "readNoVoice", { name: langName(its || page, page) }));
                    return;
                }
                lang = seen === T.primary(page) || !seen ? page : seen;
            } else if (list.length) {          // none listed: some browsers read all the same
                const all = T.voicesFor(lang, list), ok = local ? T.voicesFor(lang, list, { localOnly: true }) : all;
                if (!ok.length) { finish(); say(o.t(all.length ? "readNoLocal" : "readNoVoice", { name: langName(lang, page) })); return; }
            }
            const first = Math.max(0, Math.min(blocks.length - 1, o.from ? indexOf(o.from()) : 0));
            const r = T.speak(text, { lang: lang, voice: (v.voices || {})[T.primary(lang)] || "", rate: Number(v.rate) || 1, localOnly: local, at: blocks[first].start });
            reader = r;
            r.on("part", function (p) { if (reader === r) { const b = blockAt(p.start); if (b !== now) mark(b); } });
            r.on("error", function (e) { if (reader === r) say(o.t(ERRORS[e && e.error] || "readError")); });
            r.done.then(function () { if (reader === r) finish(); });
        } catch (e) {
            if (my === asks) { finish(); say(o.t("readError")); }
        }
    }

    button.addEventListener("click", function () { if (on) stop(); else start(); });
    window.addEventListener("keydown", function (e) {
        if (on && e.key === "Escape" && !e.defaultPrevented && !document.querySelector(".modal.show")) stop();
    });
    // a new language: the texts read are gone (the page shows them anew); the button in the new language
    let pageLang = document.documentElement.getAttribute("lang");
    new MutationObserver(function () {
        const l = document.documentElement.getAttribute("lang");
        if (l !== pageLang) { pageLang = l; if (on) stop(); }
        paint();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    window.addEventListener("pagehide", function () { if (on) stop(); });
    paint();
    return self;
}

export { canRead, readButton };
