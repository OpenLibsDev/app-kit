/*!
 * tpl.js — the templates of the OpenLibs apps (x_tpl.html), with the same rules in the browser (here) and on the
 * server (_inc/tpl.php renders the same markup into the site's pages, with the texts, for search engines).
 *
 * A template file holds blocks:          <template data-block="settings">…markup…</template>
 * A parent block marks where a block goes: <div class="card-body" data-slot="settings">default</div>
 *   The slot keeps its element; its children become the block of that name, or stay (the default) when there is none.
 * The most specific block of a name wins: the page's own (a <template data-block> written in the document) > the
 * app's template > the templates it builds on (<template data-extends="../diagram-editor/diagram-editor_tpl.html">:
 * the template of the app whose interface it builds on) > app-kit_tpl.html (the frame every app shares). So a change
 * in a parent template appears in every app built on it, and a page can replace one block, or bring the whole app already rendered
 * (an element with data-ol-app: then nothing is loaded and the interface works with what the page has).
 * A block that no slot asks for stays in the app as an inert <template data-block="name"> for the interface to copy
 * (block(): a journal row, a list item): the page can replace those as well.
 * Values:  {{name}} in a text or an attribute becomes values[name] ("" for an unknown name).
 * Lists:   an element whose whole text is {name} becomes one copy per item of the list "name" that the interface
 *          gives to fill(): <select><option>{popular}</option><option>{png}</option></select> — the popular picture
 *          formats and PNG; <ul class="dropdown-menu"><li><a class="dropdown-item">{all}</a></li></ul> — every one, in a
 *          Bootstrap menu; any other markup with data-ol-list on the element that holds the copies.
 *          Until then the list's holder carries data-ol-fill (hidden by layout.css), so "{popular}" never shows.
 *          Items with a group go into one <optgroup> per group in a <select>. A list that changes while the app runs
 *          (devices, fonts, pages) is filled again with refill(): the holder keeps its first content as the pattern.
 * States:  data-ol-states="ok: alert-success; error: alert-danger; off: d-none" says which classes each state of the
 *          element gives (its class attribute holds what all states share); the interface only names the state:
 *          state(el, "error"). So the look stays in the template, whatever the framework or plain CSS.
 * Comments in a template are for the people who read it: they are not copied into the page.
 *
 *   import { loadBlocks, pageBlocks, render, fill, block } from "../shared/tpl.js";
 *   const app = render("app", [pageBlocks(), await loadBlocks(appTplUrl), await loadBlocks(kitTplUrl)], { slug: "qr-code-generator" });
 *   document.body.append(app);
 *   fill(saveBlock, { popular: [{ value: "png", text: "PNG" }, { value: "jpeg", text: "JPEG" }] });
 *   const row = block(app, "journal-row");      // a copy of the inert block's content (a DocumentFragment)
 *   refill(micSelect, { mics: [{ value: id, text: label }, …] });   // again, from the select's first content
 *   state(statusLine, "error");                 // the classes the template gives the state "error"
 *   // a module's shared block (its own file of blocks), which a page or an app template may replace by name:
 *   const part = render("text-font", [nearBlocks(container), await loadBlocks(textFontUrl)], {}, { pieces: false });
 * License: MIT.
 */

const VALUE = /\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g;
const LIST = /^\s*\{([A-Za-z0-9_-]+)\}\s*$/;
const HOLDERS = /^(SELECT|OPTGROUP|DATALIST|UL|OL|MENU)$/;
const files = new Map();

/**
 * The blocks of a template file's text: a Map of name -> <template> element. Its `extends`: the address that a
 * <template data-extends="../parent/parent_tpl.html"> in the file gives (the template it builds on), if any.
 */
export function parseBlocks(text) {
    const doc = new DOMParser().parseFromString("<!doctype html><body>" + String(text || ""), "text/html");
    const out = new Map();
    for (const t of doc.body.children) {
        if (t.tagName !== "TEMPLATE") continue;
        if (!out.extends && t.getAttribute("data-extends")) out.extends = t.getAttribute("data-extends");
        const name = t.getAttribute("data-block");
        if (name && !out.has(name)) out.set(name, t);
    }
    return out;
}

/* The address of the template one builds on: next to it ("../diagram-editor/diagram-editor_tpl.html", as the site keeps
   them), or a file of a package ("@openlibsdev/diagram-editor/src/diagram-editor_tpl.html"): the page's import map finds
   it, else it is where npm and jsDelivr keep that package, next to the package of this template (../../<package>/...). */
function parentAddress(ref, key) {
    if (!/^@[a-z0-9-]+\/[a-z0-9-]+\//.test(ref)) return new URL(ref, key).href;
    try { const u = import.meta.resolve(ref); if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return u; } catch (_) { /* not in the import map */ }
    return new URL("../../" + ref.replace(/^@[a-z0-9-]+\//, ""), key).href;
}

/**
 * The blocks of a template file (fetched once per address). A template that builds on another
 * (<template data-extends="…">, an address next to it or a package's file) gets the blocks of that one it does not write itself:
 * a block changed there changes in every template built on it.
 */
export function loadBlocks(url, trail) {
    const key = String(url);
    trail = (trail || []).concat([key]);
    if (!files.has(key)) {
        files.set(key, fetch(key).then(function (r) {
            if (!r.ok) throw new Error("template " + key + ": HTTP " + r.status);
            return r.text();
        }).then(parseBlocks).then(function (own) {
            const up = own.extends ? parentAddress(own.extends, key) : null;
            if (!up || trail.indexOf(up) >= 0) return own;
            return loadBlocks(up, trail).then(function (parent) {
                const out = new Map(own);
                parent.forEach(function (t, n) { if (!out.has(n)) out.set(n, t); });
                return out;
            });
        }).catch(function (e) { files.delete(key); throw e; }));
    }
    return files.get(key);
}

/** The blocks the page itself brings: <template data-block> elements outside an app already in the page. */
export function pageBlocks(doc) {
    const out = new Map();
    (doc || document).querySelectorAll("template[data-block]").forEach(function (t) {
        const name = t.getAttribute("data-block");
        if (name && !out.has(name) && !t.closest("[data-ol-app]")) out.set(name, t);
    });
    return out;
}

/**
 * The blocks a page or an app brings for a part mounted at `el` (a shared block of a module, e.g. image-forge's Save
 * block, text-font's block): the inert blocks of the app holding `el` (App-Kit keeps there the blocks of the page and
 * of the app's template that no slot used), then the page's own. The first of a chain, before the module's own file.
 */
export function nearBlocks(el) {
    const out = new Map(), app = el && el.closest ? el.closest("[data-ol-app]") : null;
    if (app) app.querySelectorAll(":scope > template[data-block]").forEach(function (t) { const n = t.getAttribute("data-block"); if (n && !out.has(n)) out.set(n, t); });
    pageBlocks().forEach(function (t, n) { if (!out.has(n)) out.set(n, t); });
    return out;
}

/* {{name}} -> values[name], in the texts and attributes of a node and all it holds (inert templates too) */
function putValues(node, values) {
    const swap = function (s) { return s.replace(VALUE, function (m, k) { return values[k] != null ? String(values[k]) : ""; }); };
    if (node.nodeType === 3) { if (node.data.indexOf("{{") >= 0) node.data = swap(node.data); return; }
    if (node.nodeType === 1) {
        for (const a of Array.from(node.attributes)) if (a.value.indexOf("{{") >= 0) a.value = swap(a.value);
        if (node.tagName === "TEMPLATE") putValues(node.content, values);
    }
    for (const c of Array.from(node.childNodes)) putValues(c, values);
}
/* comments out; the holder of each list ({name}) marked data-ol-fill until fill() */
function tidy(node) {
    for (const c of Array.from(node.childNodes)) {
        if (c.nodeType === 8) { c.remove(); continue; }
        if (c.nodeType === 3) { if (LIST.test(c.data) && c.parentElement) holderOf(c).setAttribute("data-ol-fill", ""); continue; }
        if (c.nodeType === 1) tidy(c.tagName === "TEMPLATE" ? c.content : c);
    }
}
function holderOf(text) {
    for (let el = text.parentElement; el; el = el.parentElement) if (HOLDERS.test(el.tagName) || el.hasAttribute("data-ol-list")) return el;
    return text.parentElement;
}

/**
 * Renders block `name` with the blocks of `chain` (Maps, the most specific first: the page's, the app's, … App-Kit's)
 * and returns a DocumentFragment. The blocks no slot used are added to the first element as inert templates
 * (opts.pieces: false leaves them out, e.g. for a strip rendered on its own). values: { name: value } for {{name}}.
 */
export function render(name, chain, values, opts) {
    const maps = (chain || []).filter(Boolean);
    const winner = function (n) { for (const m of maps) if (m.has(n)) return m.get(n); return null; };
    const used = new Set([name]);
    const building = [];
    function build(n) {
        const t = winner(n);
        const frag = t ? document.importNode(t.content, true) : document.createDocumentFragment();
        building.push(n);
        resolve(frag);
        building.pop();
        return frag;
    }
    function resolve(node) {
        for (const el of Array.from(node.children)) {
            if (el.tagName === "TEMPLATE") continue;                        // inert markup: copied as it is
            const s = el.getAttribute("data-slot");
            if (s && building.indexOf(s) < 0 && winner(s)) { used.add(s); el.replaceChildren(build(s)); }
            else resolve(el);                                               // the default, and slots inside it
        }
    }
    const out = build(name);
    const root = out.firstElementChild || out;
    const names = [];
    maps.forEach(function (m) { m.forEach(function (_, k) { if (names.indexOf(k) < 0) names.push(k); }); });
    if (!opts || opts.pieces !== false) names.forEach(function (n) {
        if (used.has(n)) return;
        const t = document.createElement("template");
        t.setAttribute("data-block", n);
        t.content.append(build(n));
        root.append(t);
    });
    tidy(out);
    putValues(out, values || {});
    return out;
}

/**
 * Fills the lists of a rendered part: every element whose whole text is {name} becomes one copy per item of
 * lists[name] (items: { value, text, title?, disabled?, selected?, group? } or plain strings). The copy is the element itself,
 * or, going up, the outermost element that holds nothing else, up to the list's holder (a select, optgroup, datalist,
 * ul, ol, menu, or an element with data-ol-list). The value goes to an <option>'s value, to an <input> inside the copy,
 * or else to the copy's data-value. A value the holder already has is not repeated ({popular}{png}: PNG once);
 * in a <select>, the items of a group go into an <optgroup> with the group's name, and a value is repeated only in
 * another group ({popular}{all}: PNG among the popular formats and among all). A list nobody gives leaves no copy.
 * Returns the root.
 */
export function fill(root, lists) {
    lists = lists || {};
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const hits = [], seen = new Map();   // the values each holder has already got, and in which groups: {popular}{png} gives PNG once
    for (let n = walker.nextNode(); n; n = walker.nextNode()) { const m = LIST.exec(n.data); if (m && n.parentElement) hits.push([n, m[1]]); }
    hits.forEach(function (hit) {
        const text = hit[0], name = hit[1];
        let unit = text.parentElement;
        while (unit.parentElement && unit.parentElement !== root && !HOLDERS.test(unit.parentElement.tagName) && !unit.parentElement.hasAttribute("data-ol-list")
               && unit.parentElement.children.length === 1 && LIST.test(unit.parentElement.textContent)) unit = unit.parentElement;
        // the way from the copy down to the text, to find the text again in each copy
        const path = [];
        for (let n = text; n !== unit; n = n.parentNode) path.unshift(Array.prototype.indexOf.call(n.parentNode.childNodes, n));
        const items = Array.isArray(lists[name]) ? lists[name] : [];
        if (!Array.isArray(lists[name]) && typeof console !== "undefined") console.warn("tpl.js: no list {" + name + "}");
        const holder = unit.parentNode;
        if (!seen.has(holder)) seen.set(holder, new Map());
        const had = seen.get(holder);   // value -> its groups ("" for none): a value without a group comes once in all
        const copies = items.map(function (it) { return typeof it === "object" && it ? it : { value: String(it), text: String(it) }; })
                            .filter(function (item) {
                                const v = String(item.value != null ? item.value : item.text), g = item.group != null ? "g:" + item.group : "", in_ = had.get(v) || new Set();
                                if (in_.has(g) || (!g && in_.size)) return false;
                                in_.add(g); had.set(v, in_); return true;
                            })
                            .map(function (item) {
            const c = unit.cloneNode(true);
            let t = c; path.forEach(function (i) { t = t.childNodes[i]; });
            t.data = text.data.replace(LIST, function (m) { return m.replace(/\{[^}]*\}/, item.text != null ? String(item.text) : String(item.value)); });
            const value = item.value != null ? String(item.value) : String(item.text);
            const input = c.tagName === "OPTION" || c.tagName === "INPUT" ? c : c.querySelector("input, option");
            if (input) { input.value = value; if (item.selected) input.tagName === "OPTION" ? (input.selected = true) : (input.checked = true); if (item.disabled) input.disabled = true; }
            else c.setAttribute("data-value", value);
            if (!input && item.disabled) c.setAttribute("aria-disabled", "true");
            if (item.title) c.setAttribute("title", item.title);
            if (item.group != null) c.setAttribute("data-ol-group", String(item.group));
            return c;
        });
        unit.replaceWith.apply(unit, grouped(holder, copies));
    });
    if (root.removeAttribute) root.removeAttribute("data-ol-fill");
    root.querySelectorAll("[data-ol-fill]").forEach(function (el) { el.removeAttribute("data-ol-fill"); });
    return root;
}

/* the copies of a list in a <select>: the items of one group (data-ol-group) in one <optgroup label="group"> */
function grouped(holder, copies) {
    if (!holder || holder.tagName !== "SELECT" || !copies.some(function (c) { return c.hasAttribute("data-ol-group"); })) return copies;
    const out = [];
    let box = null;
    copies.forEach(function (c) {
        const g = c.getAttribute("data-ol-group");
        c.removeAttribute("data-ol-group");
        if (g == null) { box = null; out.push(c); return; }
        if (!box || box.label !== g) { box = document.createElement("optgroup"); box.label = g; out.push(box); }
        box.append(c);
    });
    return out;
}

const patterns = new WeakMap();
/**
 * Fills the lists of one holder (a select, a list, any element) again: the first time, its content is kept as the
 * pattern; each call puts a fresh copy of the pattern back and fills it (fill()). Returns the holder.
 */
export function refill(holder, lists) {
    if (!holder) return holder;
    if (!patterns.has(holder)) patterns.set(holder, Array.from(holder.childNodes, function (n) { return n.cloneNode(true); }));
    holder.replaceChildren.apply(holder, patterns.get(holder).map(function (n) { return n.cloneNode(true); }));
    return fill(holder, lists);
}

/**
 * Puts an element into one of its states, as its template says (data-ol-states="name: classes; name: classes"):
 * the classes of the other states go, those of this one come (none for a state the template does not name), and
 * data-ol-state="name" tells the state to a template that styles by the attribute. Returns the element.
 */
export function state(el, name) {
    if (!el) return el;
    const want = [], key = String(name == null ? "" : name);
    String(el.getAttribute("data-ol-states") || "").split(";").forEach(function (part) {
        const i = part.indexOf(":");
        if (i < 0) return;
        const k = part.slice(0, i).trim(), cls = part.slice(i + 1).trim().split(/\s+/).filter(Boolean);
        if (k === key) want.push.apply(want, cls); else cls.forEach(function (c) { el.classList.remove(c); });
    });
    want.forEach(function (c) { el.classList.add(c); });
    el.setAttribute("data-ol-state", key);
    return el;
}

/** A copy of an inert block (<template data-block="name">) of the app, or of the page: a DocumentFragment. */
export function block(root, name) {
    const sel = 'template[data-block="' + String(name).replace(/["\\]/g, "\\$&") + '"]';
    const t = (root && root.querySelector && root.querySelector(sel)) || pageBlocks().get(name) || document.querySelector(sel);
    return t ? document.importNode(t.content, true) : document.createDocumentFragment();
}

export default { parseBlocks, loadBlocks, pageBlocks, nearBlocks, render, fill, refill, state, block };
