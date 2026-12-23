/*!
 * text-font — the site's one "text and font" block: the "Text and font"
 * column of the font-forge page (text, font + upload, size, bold / italic /
 * underline, letter spacing, line height), the same in every module.
 * Markup: text-font.html next to this file (the block "text-font", Bootstrap classes); a page or an app's
 * template may bring its own block of that name.
 *
 * The data does not live here: a module's *_ui.js passes the textFontData its
 * own module took from font-forge.js (families, useFamily, addFontFile, the
 * labels in 29 languages, the starting values).
 *
 *   const block = await mountTextFont(container, {
 *     data: Module.textFontData,           // required
 *     value: { text, family, bold, ... },  // starting state (defaults: data.defaults)
 *     size: { min, max, step, unit },      // unit shown next to the size ("px", "pt")
 *     letterSpacing: { min, max, step, unit, decimals },
 *     lineHeight: { min, max, step },
 *     hide: ["underline", ...],            // what the module's engine cannot apply
 *     extra: element,                      // the module's own controls, shown in the block
 *     onInput(state, key),                 // every change, live (typing, dragging)
 *     onChange(state, key),                // a finished change (for undo history)
 *     onUpload(file, family)               // a font file was added
 *   });
 *   block.getState() / block.setState(partial) / block.ready() / block.refresh()
 *   block.setEnabled(key, on)
 *
 * state: { text, family, font, bold, italic, underline, size, letterSpacing, lineHeight }
 *   family — the family name (select value); font — the real registered name
 *   for family + bold/italic (useFamily), null while it is loading.
 * Keys for hide/setEnabled: text, family, upload, size, bold, italic, underline,
 * letterSpacing, lineHeight.
 */
import { loadBlocks, nearBlocks, render, refill } from "./tpl.js";

const TEMPLATE_URL = new URL("./text-font.html", import.meta.url);
let seq = 0;
const blocks = new Set();

/* the block's markup, through the template engine (its list waits hidden until filled): the "text-font" block the
   page or the app's template brings, else text-font.html's */
async function blockRoot(near) {
    return render("text-font", [nearBlocks(near), await loadBlocks(TEMPLATE_URL)], {}, { pieces: false }).firstElementChild;
}
function pageLang() { return document.documentElement.getAttribute("lang") || "en"; }
function num(v, d) { v = parseFloat(v); return isFinite(v) ? v : d; }
function clamp(v, r) { return Math.min(r.max, Math.max(r.min, v)); }
function fmt(v, dec) { return dec ? Number(v).toFixed(dec) : String(Math.round(v * 1000) / 1000); }

async function mountTextFont(container, opts) {
    opts = opts || {};
    const data = opts.data;
    if (!data) throw new Error("text-font: opts.data (the module's textFontData) is required");
    const root = await blockRoot(container);
    const q = function (c) { return root.querySelector("." + c); };
    const el = {
        text: q("tf-text"), family: q("tf-family"), upload: q("tf-upload"), file: q("tf-file"), status: q("tf-status"),
        size: q("tf-size"), sizeUnit: q("tf-size-unit"), bold: q("tf-bold"), italic: q("tf-italic"), underline: q("tf-underline"),
        letter: q("tf-letter"), letterOut: q("tf-letter-out"), letterUnit: q("tf-letter-unit"), line: q("tf-line"), lineOut: q("tf-line-out"),
        extra: q("tf-extra")
    };

    // per-block ids, so labels work and several blocks can share a page
    const id = "tf" + (++seq);
    [["text", "tf-for-text"], ["family", "tf-for-family"], ["size", "tf-for-size"], ["bold", "tf-for-bold"],
     ["italic", "tf-for-italic"], ["underline", "tf-for-underline"], ["letter", "tf-for-letter"], ["line", "tf-for-line"]]
        .forEach(function (p) { el[p[0]].id = id + "-" + p[0]; q(p[1]).htmlFor = el[p[0]].id; });

    const R = {
        size: Object.assign({ min: 1, max: 500, step: 1, unit: "px" }, opts.size),
        letter: Object.assign({ min: -10, max: 50, step: 0.5, unit: "px", decimals: 0 }, opts.letterSpacing),
        line: Object.assign({ min: 0.8, max: 3, step: 0.05 }, opts.lineHeight)
    };
    el.size.min = R.size.min; el.size.max = R.size.max; el.size.step = R.size.step; el.sizeUnit.textContent = R.size.unit;
    el.letter.min = R.letter.min; el.letter.max = R.letter.max; el.letter.step = R.letter.step; el.letterUnit.textContent = R.letter.unit;
    el.line.min = R.line.min; el.line.max = R.line.max; el.line.step = R.line.step;
    if (opts.textRows) el.text.rows = opts.textRows;

    const hideRow = {
        text: q("tf-row-text"), family: q("tf-row-family"), upload: el.upload, size: q("tf-row-size"),
        letterSpacing: q("tf-row-letter"), lineHeight: q("tf-row-line")
    };
    (opts.hide || []).forEach(function (k) {
        if (hideRow[k]) hideRow[k].classList.add("d-none");
        if (k === "bold" || k === "italic" || k === "underline") { const lab = el[k].nextElementSibling; lab.remove(); el[k].remove(); }   // out of the group, not just hidden: so the last visible button keeps its rounded corners
    });
    if (opts.extra) { el.extra.appendChild(opts.extra); el.extra.classList.remove("d-none"); }
    // "Share the text": the text as a file, in the window "Open in another app" (shared/share.js), e.g. into a QR code
    const shareBtn = q("tf-share");
    async function shareLabel() {
        for (const code of [pageLang(), "en"]) {
            try { const r = await fetch(new URL("./locales/share/" + code + ".json", import.meta.url)); if (r.ok) { const j = await r.json(); if (j.shareText) { shareBtn.title = j.shareText; shareBtn.setAttribute("aria-label", j.shareText); return; } } } catch (_) {}
        }
    }
    function pageSlug() { const m = location.pathname.match(/\/app\/([^/]+)\//) || location.pathname.match(/\/src\/([^/]+)\/[^/]+\.html$/); return m ? m[1] : ""; }
    shareBtn.addEventListener("click", function () {
        const s = el.text.value.trim();
        if (!s) { el.text.focus(); return; }
        import("./share.js").then(function (m) { m.offerFile(new Blob([s + "\n"], { type: "text/plain" }), "text.txt", pageSlug()); }).catch(function () {});
    });
    el.text.addEventListener("input", function () { shareBtn.disabled = !el.text.value.trim(); });
    container.appendChild(root);

    const defaults = data.defaults || {};
    const given = {};
    Object.keys(opts.value || {}).forEach(function (k) { if (opts.value[k] != null && opts.value[k] !== "") given[k] = opts.value[k]; });
    const state = Object.assign({ text: "", family: "", bold: false, italic: false, underline: false, size: 48, letterSpacing: 0, lineHeight: 1.2 }, defaults, given, { font: null });
    if (opts.value && opts.value.text != null) state.text = String(opts.value.text);   // an empty text is a real value
    let texts = {};
    let resolving = 0;
    let fontReady = Promise.resolve(state);
    const enabled = {};

    function call(fn, key) { if (typeof fn === "function") { try { fn(Object.assign({}, state), key); } catch (e) { console.error(e); } } }
    function t(k, p) { let s = texts[k] != null ? texts[k] : k; if (p) for (const n in p) s = String(s).split("{" + n + "}").join(p[n]); return s; }

    function applyTexts() {
        root.querySelectorAll("[data-tf]").forEach(function (n) { n.textContent = t(n.getAttribute("data-tf")); });
        root.querySelectorAll("[data-tf-title]").forEach(function (n) { n.title = t(n.getAttribute("data-tf-title")); n.setAttribute("aria-label", n.title); });
        el.text.placeholder = t("textPlaceholder");
        fillFamilies();
    }
    async function loadTexts() {
        try { texts = (await data.texts(pageLang())) || {}; } catch (e) { texts = {}; }
        applyTexts();
        shareLabel();
    }
    function familyInfo(name) { return data.listFamilies().find(function (f) { return f.name === name; }); }
    function fillFamilies() {   // the template's list {families}
        const keep = state.family;
        const items = data.listFamilies().map(function (f) { return { value: f.name, text: f.custom ? f.name + " (" + t("custom") + ")" : f.name }; });
        if (keep && !familyInfo(keep)) items.push({ value: keep, text: keep });   // a family this page does not know (an old project): still shown
        refill(el.family, { families: items });
        el.family.value = keep;
    }
    function syncControls() {
        el.text.value = state.text;
        shareBtn.disabled = !String(state.text).trim();
        el.family.value = state.family;
        el.size.value = state.size;
        el.bold.checked = state.bold; el.italic.checked = state.italic; el.underline.checked = state.underline;
        el.letter.value = state.letterSpacing; el.letterOut.textContent = fmt(state.letterSpacing, R.letter.decimals);
        el.line.value = state.lineHeight; el.lineOut.textContent = fmt(state.lineHeight, 2);
        const info = familyInfo(state.family) || {};
        el.bold.disabled = enabled.bold === false || info.hasBold === false;
        el.italic.disabled = enabled.italic === false || info.hasItalic === false;
    }
    /* the real bold/italic cut is its own file: load it, keep the registered name */
    function resolveFont(silent) {
        const my = ++resolving;
        state.font = null;
        if (!familyInfo(state.family)) { fontReady = Promise.resolve(Object.assign({}, state)); return fontReady; }
        el.status.textContent = t("fontLoading");
        fontReady = data.useFamily(state.family, { bold: state.bold, italic: state.italic }).then(function (name) {
            if (my !== resolving) return fontReady;
            state.font = name; el.status.textContent = "";
            if (!silent) call(opts.onInput, "font");
            return Object.assign({}, state);
        }).catch(function (e) {
            if (my !== resolving) return fontReady;
            el.status.textContent = t("fontError", { name: state.family });
            console.warn("text-font:", (e && e.message) || e);
            return Object.assign({}, state);
        });
        return fontReady;
    }
    function changed(key, commit, live) {
        if (live !== false) call(opts.onInput, key);
        if (commit) call(opts.onChange, key);
    }

    el.text.addEventListener("input", function () { state.text = el.text.value; changed("text", false); });
    el.text.addEventListener("change", function () { changed("text", true, false); });
    el.family.addEventListener("change", function () {
        state.family = el.family.value;
        const info = familyInfo(state.family) || {};
        if (info.hasBold === false) state.bold = false;
        if (info.hasItalic === false) state.italic = false;
        syncControls(); resolveFont(); changed("family", true);
    });
    el.upload.addEventListener("click", function () { el.file.click(); });
    el.file.addEventListener("change", async function () {
        const f = el.file.files && el.file.files[0];
        el.file.value = "";
        if (!f) return;
        el.status.textContent = t("fontLoading");
        try {
            const name = await data.addFontFile(f);
            blocks.forEach(function (b) { b.refresh(); });   // the new family appears in every block of the page
            state.family = name; state.bold = false; state.italic = false;
            syncControls(); await resolveFont();
            if (typeof opts.onUpload === "function") opts.onUpload(f, name);
            changed("family", true);
        } catch (e) {
            el.status.textContent = t("fontError", { name: f.name });
        }
    });
    el.size.addEventListener("input", function () { const v = num(el.size.value, NaN); if (isFinite(v) && v >= R.size.min) { state.size = Math.min(R.size.max, v); changed("size", false); } });
    el.size.addEventListener("change", function () { state.size = clamp(num(el.size.value, state.size), R.size); el.size.value = state.size; changed("size", true); });
    ["bold", "italic"].forEach(function (k) {
        el[k].addEventListener("change", function () { state[k] = el[k].checked; resolveFont(); changed(k, true); });
    });
    el.underline.addEventListener("change", function () { state.underline = el.underline.checked; changed("underline", true); });
    el.letter.addEventListener("input", function () { state.letterSpacing = num(el.letter.value, 0); el.letterOut.textContent = fmt(state.letterSpacing, R.letter.decimals); changed("letterSpacing", false); });
    el.letter.addEventListener("change", function () { changed("letterSpacing", true, false); });
    el.line.addEventListener("input", function () { state.lineHeight = num(el.line.value, 1.2); el.lineOut.textContent = fmt(state.lineHeight, 2); changed("lineHeight", false); });
    el.line.addEventListener("change", function () { changed("lineHeight", true, false); });

    const api = {
        root: root,
        getState: function () { return Object.assign({}, state); },
        /* set values from the module (a selected object, undo, a loaded project); fires nothing */
        setState: function (partial) {
            partial = partial || {};
            const fontChanged = ("family" in partial && partial.family !== state.family) || ("bold" in partial && !!partial.bold !== state.bold) || ("italic" in partial && !!partial.italic !== state.italic);
            ["text", "family"].forEach(function (k) { if (k in partial && partial[k] != null) state[k] = String(partial[k]); });
            ["bold", "italic", "underline"].forEach(function (k) { if (k in partial) state[k] = !!partial[k]; });
            if ("size" in partial) state.size = clamp(num(partial.size, state.size), R.size);
            if ("letterSpacing" in partial) state.letterSpacing = clamp(num(partial.letterSpacing, 0), R.letter);
            if ("lineHeight" in partial) state.lineHeight = clamp(num(partial.lineHeight, 1.2), R.line);
            fillFamilies(); syncControls();
            if (fontChanged || !state.font) resolveFont(true);
        },
        /* resolves once the current family + bold/italic is really loaded */
        ready: function () { return fontReady; },
        refresh: function () { fillFamilies(); syncControls(); },
        setEnabled: function (key, on) {
            enabled[key] = !!on;
            const map = { text: [el.text], family: [el.family], upload: [el.upload], size: [el.size], bold: [el.bold], italic: [el.italic], underline: [el.underline], letterSpacing: [el.letter], lineHeight: [el.line] };
            (map[key] || []).forEach(function (c) { c.disabled = !on; });
            syncControls();
        },
        retext: loadTexts
    };
    blocks.add(api);
    fillFamilies(); syncControls();
    await loadTexts();
    resolveFont(true);
    return api;
}

// the page language changes without a reload: when the module has switched
// <html lang>, every block follows it
new MutationObserver(function () { blocks.forEach(function (b) { b.retext(); }); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });

export { mountTextFont };
