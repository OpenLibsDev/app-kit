/*!
 * color-picker — one color picker for the whole site. Every
 * <input type="color"> on a page is shown as
 *   [Pickr button] [or a named color ▾]
 * where the button is Pickr, theme "classic" (https://simonwep.github.io/pickr/),
 * and the field takes a color by name, with a drop-down list of ImageMagick's
 * named colors: a square of the color, then its name in the page language
 * (29 languages), and ImageMagick's own name.
 *
 * The color data does not live here: each module's *_ui.js passes the
 * functions its module took from image-forge.js —
 *   autoEnhance({ colors: Module.listNamedColors, texts: Module.namedColorTexts })
 *     colors(lang) -> Promise<[{ name, hex, label }]>
 *     texts(lang)  -> Promise<{ placeholder, save, toggle, dialog, input, palette, hue, noMatch }>
 *
 * No addresses live here either: Pickr and its theme are bare specifiers
 * from the page's import map:
 *   "@simonwep/pickr"                             the ES module
 *   "@simonwep/pickr/dist/themes/classic.min.css" the "classic" theme
 *
 * Non-invasive: the original <input type="color"> stays in the DOM (hidden)
 * and remains the source of truth. Existing code keeps reading and writing
 * .value and listening to "input"/"change":
 *   - a color from Pickr or from the list writes the value and fires "input"
 *     (live) and "change" (when the choice is final);
 *   - setting input.value from code updates the button and the name field;
 *   - the input's "d-none" class and "disabled" state are mirrored;
 *   - the chosen ImageMagick name is kept in input.dataset.colorName.
 * Inputs added later are handled too (MutationObserver), and the names and
 * texts follow the page language (<html lang>).
 */
import Pickr from "@simonwep/pickr";

const THEME_SPECIFIER = "@simonwep/pickr/dist/themes/classic.min.css";
const SWATCHES = [
    "#000000", "#ffffff", "#6c757d", "#dc3545", "#fd7e14", "#ffc107", "#198754",
    "#20c997", "#0dcaf0", "#0d6efd", "#6610f2", "#6f42c1", "#d63384", "#795548"
];
const FALLBACK_TEXTS = { placeholder: "or a named color", save: "Save", toggle: "Choose a color", dialog: "Color picker", input: "Color value", palette: "Color palette", hue: "Hue", noMatch: "No such color" };

let provider = { colors: null, texts: null };
let current = { lang: null, list: [], texts: FALLBACK_TEXTS };
let loading = null;
const widgets = new Set();
const nativeValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");

/* ----- page language, data, stylesheets ----- */
function pageLang() { return document.documentElement.getAttribute("lang") || "en"; }
function loadData() {
    const lang = pageLang();
    if (current.lang === lang && !loading) return Promise.resolve(current);
    if (loading && loading.lang === lang) return loading.promise;
    const p = Promise.all([
        provider.colors ? provider.colors(lang).catch(function () { return []; }) : [],
        provider.texts ? provider.texts(lang).catch(function () { return {}; }) : {}
    ]).then(function (r) {
        if (pageLang() === lang) current = { lang: lang, list: r[0] || [], texts: Object.assign({}, FALLBACK_TEXTS, r[1] || {}) };
        loading = null;
        return current;
    });
    loading = { lang: lang, promise: p };
    return p;
}
function addStylesheet(href, marker) {
    if (document.querySelector('link[data-color-picker="' + marker + '"]')) return;
    const link = document.createElement("link");
    link.rel = "stylesheet"; link.href = href; link.dataset.colorPicker = marker;
    document.head.appendChild(link);
}
function injectCss() {
    let themeUrl = null;
    try { themeUrl = import.meta.resolve(THEME_SPECIFIER); }
    catch (e) { console.warn('color-picker: add "' + THEME_SPECIFIER + '" to the page import map'); }
    if (themeUrl) addStylesheet(themeUrl, "theme");
    addStylesheet(new URL("./color-picker.css", import.meta.url).href, "site");
}

function norm(s) { return String(s || "").toLowerCase().replace(/[\s_-]+/g, ""); }
function hexOf(color) { return color ? color.toHEXA().toString().slice(0, 7).toLowerCase() : null; }
function byHex(hex) { hex = String(hex || "").toLowerCase(); return current.list.find(function (c) { return c.hex === hex; }) || null; }
function byText(text) {
    const k = norm(text);
    if (!k) return null;
    return current.list.find(function (c) { return norm(c.name) === k || norm(c.label) === k; }) || null;
}
function asHex(text) {
    let v = String(text || "").trim();
    if (/^#?[0-9a-f]{3}$/i.test(v)) { v = v.replace("#", ""); v = "#" + v[0] + v[0] + v[1] + v[1] + v[2] + v[2]; }
    else if (/^#?[0-9a-f]{6}$/i.test(v)) v = "#" + v.replace("#", "");
    else return null;
    return v.toLowerCase();
}

/* Pickr fits its popup into document.body's box; on a page longer than the
   window the fixed popup could open below the screen. Use the visible window
   instead (Pickr's internal _rePositioningPicker/_nanopop of the version
   pinned in the import map; without them Pickr's own placement is kept). */
function fitToViewport(pickr) {
    if (typeof pickr._rePositioningPicker !== "function") return;
    const original = pickr._rePositioningPicker;
    pickr._rePositioningPicker = function () {
        const nano = this._nanopop, opts = this.options || {};
        if (opts.inline || !nano || typeof nano.update !== "function") return original.call(this);
        const w = document.documentElement.clientWidth, h = window.innerHeight;
        if (!nano.update({ container: { x: 0, y: 0, top: 0, left: 0, right: w, bottom: h, width: w, height: h }, position: opts.position })) {
            const app = this._root.app, r = app.getBoundingClientRect();
            app.style.top = Math.max(0, (h - r.height) / 2) + "px";
            app.style.left = Math.max(0, (w - r.width) / 2) + "px";
        }
    };
}
function pickrI18n(tx) {
    return { "ui:dialog": tx.dialog, "btn:toggle": tx.toggle, "btn:save": tx.save, "aria:input": tx.input, "aria:palette": tx.palette, "aria:hue": tx.hue };
}

/* ----- the drop-down list of named colors (one, shared by all fields) ----- */
const menu = { el: null, owner: null, items: [], empty: null, builtFor: null };
function menuEl() {
    if (menu.el) return menu.el;
    const el = document.createElement("div");
    el.className = "dropdown-menu cp-menu";
    el.setAttribute("role", "listbox");
    el.addEventListener("mousedown", function (e) { e.preventDefault(); });   // keep the focus in the field
    el.addEventListener("click", function (e) {
        const b = e.target.closest("[data-cp-name]");
        if (b && menu.owner) menu.owner.choose(current.list.find(function (c) { return c.name === b.dataset.cpName; }));
    });
    menu.el = el;
    return el;
}
function buildItems() {
    const el = menuEl();
    el.innerHTML = "";
    menu.items = current.list.map(function (c) {
        const b = document.createElement("button");
        b.type = "button"; b.className = "dropdown-item cp-item"; b.dataset.cpName = c.name; b.setAttribute("role", "option");
        const sw = document.createElement("span"); sw.className = "cp-swatch"; sw.style.setProperty("--cp-swatch", c.hex);
        // the name in the page language, the English (ImageMagick) name under it: a long name never runs off the screen
        const tx = document.createElement("span"); tx.className = "cp-text d-flex flex-column";
        const lb = document.createElement("span"); lb.className = "cp-label"; lb.textContent = c.label;
        tx.appendChild(lb);
        if (norm(c.label) !== norm(c.name)) { const nm = document.createElement("small"); nm.className = "cp-imname"; nm.textContent = c.name; tx.appendChild(nm); }
        b.appendChild(sw); b.appendChild(tx);
        el.appendChild(b);
        return { el: b, c: c, key: norm(c.label) + "|" + norm(c.name) };
    });
    const empty = document.createElement("div");
    empty.className = "dropdown-item-text text-body-secondary small cp-empty d-none";
    el.appendChild(empty);
    menu.empty = empty;
    menu.builtFor = current.lang;
}
function placeMenu(field) {
    const el = menu.el, r = field.getBoundingClientRect();
    const w = document.documentElement.clientWidth, h = window.innerHeight;
    el.style.minWidth = Math.min(Math.max(r.width, 224), w - 8) + "px";
    el.style.maxWidth = (w - 8) + "px";
    const below = h - r.bottom, above = r.top, mh = Math.min(320, Math.max(below, above) - 8);
    el.style.maxHeight = mh + "px";
    const height = Math.min(el.scrollHeight, mh);
    el.style.top = (below >= height + 4 || below >= above ? r.bottom + 2 : r.top - height - 2) + "px";
    el.style.left = Math.max(4, Math.min(r.left, w - el.offsetWidth - 4)) + "px";
}
function filterMenu(text) {
    const k = norm(text);
    let shown = 0;
    menu.items.forEach(function (it) {
        const ok = !k || it.key.indexOf(k) >= 0;
        it.el.classList.toggle("d-none", !ok);
        it.el.classList.remove("active");
        if (ok) shown++;
    });
    menu.empty.textContent = current.texts.noMatch;
    menu.empty.classList.toggle("d-none", shown > 0);
}
function moveActive(step) {
    const visible = menu.items.filter(function (it) { return !it.el.classList.contains("d-none"); });
    if (!visible.length) return;
    let i = visible.findIndex(function (it) { return it.el.classList.contains("active"); });
    if (i >= 0) visible[i].el.classList.remove("active");
    i = (i + step + visible.length) % visible.length;
    visible[i].el.classList.add("active");
    visible[i].el.scrollIntoView({ block: "nearest" });
}
function activeColor() {
    const it = menu.items.find(function (x) { return x.el.classList.contains("active"); });
    return it ? it.c : null;
}
function openMenu(w, showAll) {
    if (!current.list.length) return;
    if (menu.builtFor !== current.lang) buildItems();
    const el = menuEl();
    const host = w.input.closest(".modal") || document.body;
    if (el.parentNode !== host) host.appendChild(el);
    menu.owner = w;
    filterMenu(showAll ? "" : w.field.value);
    el.classList.add("show");
    w.field.setAttribute("aria-expanded", "true");
    placeMenu(w.field);
    const sel = w.input.dataset.colorName && menu.items.find(function (it) { return it.c.name === w.input.dataset.colorName; });
    if (sel && !sel.el.classList.contains("d-none")) { sel.el.classList.add("active"); sel.el.scrollIntoView({ block: "nearest" }); }
}
function closeMenu() {
    if (!menu.el) return;
    menu.el.classList.remove("show");
    if (menu.owner) menu.owner.field.setAttribute("aria-expanded", "false");
    menu.owner = null;
}
window.addEventListener("resize", function () { if (menu.owner) placeMenu(menu.owner.field); });
document.addEventListener("scroll", function (e) { if (menu.owner && e.target !== menu.el) placeMenu(menu.owner.field); }, true);

/* ----- one color input ----- */
function enhanceColorInput(input) {
    if (!input || input.dataset.pickr || !input.parentNode) return null;
    input.dataset.pickr = "1";
    injectCss();
    const getValue = function () { return nativeValue.get.call(input) || "#000000"; };

    const group = document.createElement("div");
    group.className = "input-group cp-group";
    input.parentNode.insertBefore(group, input);
    group.appendChild(input);
    input.classList.add("visually-hidden");
    input.tabIndex = -1;
    input.setAttribute("aria-hidden", "true");
    const holder = document.createElement("span");
    group.appendChild(holder);
    const field = document.createElement("input");
    field.type = "text";
    field.className = "form-control cp-name" + (input.classList.contains("form-control-sm") ? " form-control-sm" : "");
    field.autocomplete = "off"; field.spellcheck = false;
    field.setAttribute("role", "combobox"); field.setAttribute("aria-autocomplete", "list"); field.setAttribute("aria-expanded", "false");
    group.appendChild(field);

    const pickr = Pickr.create({
        el: holder, theme: "classic", container: input.closest(".modal") || "body",
        default: getValue(), defaultRepresentation: "HEX", swatches: SWATCHES, lockOpacity: true,
        position: "bottom-middle", i18n: pickrI18n(current.texts),
        components: { preview: true, opacity: false, hue: true, interaction: { hex: true, rgba: true, hsla: true, input: true, save: true } }
    });
    fitToViewport(pickr);

    let ready = false, committed = getValue();
    const w = { input: input, field: field, group: group, pickr: pickr };

    function showOnButton(v) { if (ready) { pickr.setColor(v, true); pickr.applyColor(true); } }
    function syncField() {
        const named = input.dataset.colorName && current.list.find(function (c) { return c.name === input.dataset.colorName && c.hex === getValue(); });
        const c = named || byHex(getValue());
        if (c) input.dataset.colorName = c.name; else delete input.dataset.colorName;
        if (menu.owner !== w) field.value = c ? c.label : "";   // not while the person is typing in the list
        field.classList.remove("is-invalid"); field.removeAttribute("title");
    }
    function setValue(hex, fireChange) {
        if (hex !== getValue()) {
            nativeValue.set.call(input, hex);
            input.dispatchEvent(new Event("input", { bubbles: true }));
        }
        if (fireChange) commit();
    }
    function commit() {
        const v = getValue();
        if (v === committed) return;
        committed = v;
        input.dispatchEvent(new Event("change", { bubbles: true }));
    }
    w.choose = function (c) {
        if (!c) return;
        input.dataset.colorName = c.name;
        setValue(c.hex, true);
        showOnButton(c.hex);
        field.value = c.label;
        field.classList.remove("is-invalid"); field.removeAttribute("title");
        closeMenu();
    };
    function applyTyped() {
        const text = field.value.trim();
        if (!text) { syncField(); return; }
        const c = byText(text);
        if (c) { w.choose(c); return; }
        const hex = asHex(text);
        if (hex) { delete input.dataset.colorName; setValue(hex, true); showOnButton(hex); syncField(); return; }
        field.classList.add("is-invalid"); field.title = current.texts.noMatch;
    }
    w.retext = function () {
        field.placeholder = current.texts.placeholder;
        field.setAttribute("aria-label", current.texts.placeholder);
        const r = pickr.getRoot();
        if (r && r.interaction && r.interaction.save) r.interaction.save.value = current.texts.save;
        if (r && r.button) r.button.setAttribute("aria-label", current.texts.toggle);
        syncField();
    };
    w.mirror = function () {
        group.classList.toggle("d-none", input.classList.contains("d-none"));
        field.disabled = input.disabled;
        if (ready) { if (input.disabled) pickr.disable(); else pickr.enable(); }
    };

    pickr.on("init", function () { ready = true; showOnButton(getValue()); w.mirror(); })
        .on("change", function (color) { const hex = hexOf(color); if (hex) { setValue(hex, false); pickr.applyColor(true); delete input.dataset.colorName; syncField(); } })
        .on("swatchselect", function (color) { const hex = hexOf(color); if (hex) { setValue(hex, false); delete input.dataset.colorName; syncField(); } })
        .on("save", function () { commit(); pickr.hide(); })
        .on("hide", commit);

    field.addEventListener("focus", function () { openMenu(w, true); field.select(); });
    field.addEventListener("click", function () { if (menu.owner !== w) openMenu(w, true); });
    field.addEventListener("input", function () { field.classList.remove("is-invalid"); if (menu.owner !== w) openMenu(w, false); else filterMenu(field.value); placeMenu(field); });
    field.addEventListener("keydown", function (e) {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (menu.owner !== w) openMenu(w, true); moveActive(e.key === "ArrowDown" ? 1 : -1); }
        else if (e.key === "Enter") { e.preventDefault(); const c = menu.owner === w && activeColor(); if (c) w.choose(c); else { closeMenu(); applyTyped(); } }
        else if (e.key === "Escape") { if (menu.owner === w) { e.stopPropagation(); closeMenu(); syncField(); } }
    });
    field.addEventListener("blur", function () { if (menu.owner === w) closeMenu(); applyTyped(); });

    // input.value = x from existing code: update the button and the name, fire nothing
    Object.defineProperty(input, "value", {
        configurable: true,
        get: function () { return nativeValue.get.call(input); },
        set: function (v) { nativeValue.set.call(input, v); committed = getValue(); showOnButton(committed); syncField(); }
    });
    new MutationObserver(w.mirror).observe(input, { attributes: true, attributeFilter: ["class", "disabled"] });
    widgets.add(w);
    w.retext(); w.mirror();
    return pickr;
}

function enhanceWithin(node) {
    if (!node || node.nodeType !== 1) return;
    if (node.tagName === "INPUT" && node.type === "color") { enhanceColorInput(node); return; }
    node.querySelectorAll('input[type="color"]').forEach(enhanceColorInput);
}

let observer = null;
/* Shows every color input inside opts.root (default: the whole page), now and
   whenever new ones are added. opts.colors / opts.texts: the named-color data
   functions of the calling module (taken from image-forge.js). Also accepts a
   root element instead of opts. */
function autoEnhance(opts) {
    if (opts && opts.nodeType === 1) opts = { root: opts };
    opts = opts || {};
    if (opts.colors) provider.colors = opts.colors;
    if (opts.texts) provider.texts = opts.texts;
    current.lang = null;
    loadData().then(function () { widgets.forEach(function (w) { w.retext(); }); });
    enhanceWithin(opts.root || document.body);
    if (observer) return observer;
    observer = new MutationObserver(function (mutations) {
        mutations.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n !== menu.el) enhanceWithin(n); }); });
    });
    observer.observe(document.body, { childList: true, subtree: true });
    // the site language changes without a reload: when the module has switched
    // the page (<html lang>), the names and texts follow it
    new MutationObserver(function () {
        loadData().then(function () { closeMenu(); widgets.forEach(function (w) { w.retext(); }); });
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    return observer;
}

export { autoEnhance, enhanceColorInput };
