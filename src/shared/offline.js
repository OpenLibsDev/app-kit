/*!
 * offline - the "Offline" button of an app on a site of your own: it keeps the app and everything it needs on the device,
 * so the app opens and works without the network. App-Kit puts it into the toolbar (the "offline" slot of its frame).
 *
 * It needs the site's own service worker: App-Kit's src/app-kit/offline-worker.js, copied next to the app's page as sw.js
 * and registered by the page (navigator.serviceWorker.register("./sw.js")). The button shows only when that worker is in
 * charge of the page (it answers { type: "ol-offline-ping" }), so a site without it never shows a button that cannot work.
 * On openlibs.dev the site prints its own button into the slot and its own worker serves the page: this piece then does
 * nothing.
 *
 * The work (prepare()): every module of the page's import map with all it imports (import()), the other files of the
 * import map by their address (WebAssembly, styles, data, fonts; the DejaVu fonts of PDF and image export when the import
 * map has "dejavu-fonts/"), the page itself and every file of the page's own site
 * and of its import map's sites that the page has loaded so far; the worker keeps them
 * ({ type: "cache", urls } -> { type: "cached", ok, failed }). An app adds work of its own by the event "ol:offline"
 * (e.detail.wait.push(promise); a promise may resolve to { ok, failed }). The OS asks with the event "ol:prepare"
 * (App-Kit's method offline()). An ES module. License: MIT.
 */
const FONTS = ["DejaVuSans.ttf", "DejaVuSans-Bold.ttf", "DejaVuSans-Oblique.ttf", "DejaVuSans-BoldOblique.ttf"];   // PDF and image export
const FONT_FILE = /\.(woff2?|ttf|otf)(\?|$)|^https:\/\/fonts\.gstatic\.com\//i;
const FILE = /\.(wasm|css|json|ttf|otf|woff2?|png|jpe?g|webp|gif|svg|ico|data|bin|txt|xml)(\?|$)|worker[^/]*\.m?js(\?|$)/i;   // not a module to import

// the page's list of loaded files keeps 250 by default: an app with its libraries loads more
try { if (typeof performance === "object" && performance.setResourceTimingBufferSize) performance.setResourceTimingBufferSize(5000); } catch (_) {}

/* a question to the worker in charge of the page; null when it does not answer in time */
function ask(sw, msg, ms) {
    return new Promise(function (resolve) {
        const ch = new MessageChannel();
        const timer = setTimeout(function () { ch.port1.onmessage = null; resolve(null); }, ms);
        ch.port1.onmessage = function (e) { clearTimeout(timer); resolve(e.data || null); };
        try { sw.postMessage(msg, [ch.port2]); } catch (_) { clearTimeout(timer); resolve(null); }
    });
}

/* the files a page's styles name (fonts, pictures, @import): the browser does not list what a style from another site
   loads (the icon font from the CDN), so the styles are read here; of one font in several forms only WOFF2 is kept */
async function styleFiles(hrefs) {
    const out = [];
    await Promise.all(hrefs.map(async function (href) {
        try {
            const r = await fetch(href);
            if (!r.ok) return;
            const css = await r.text(), re = /url\(\s*(['"]?)([^'")]+)\1\s*\)|@import\s+(['"])([^'"]+)\3/g;
            let m;
            while ((m = re.exec(css))) {
                const ref = (m[2] || m[4] || "").trim();
                if (ref && !/^(data:|blob:|#)/i.test(ref)) out.push(new URL(ref, href).href.split("#")[0]);
            }
        } catch (_) {}
    }));
    const woff2 = new Set(out.filter(function (u) { return /\.woff2(\?|$)/i.test(u); }).map(function (u) { return u.replace(/\.woff2(\?.*)?$/i, ""); }));
    return out.filter(function (u) { const m = /\.(woff|ttf|otf|eot)(\?.*)?$/i.exec(u); return !m || !woff2.has(u.slice(0, m.index)); });
}

/* the worker of App-Kit in charge of this page: its version, or "" */
export async function workerReady() {
    if (typeof navigator !== "object" || !("serviceWorker" in navigator) || !navigator.serviceWorker.controller) return "";
    const r = await ask(navigator.serviceWorker.controller, { type: "ol-offline-ping" }, 3000);
    return r && r.type === "ol-offline-pong" ? String(r.version || "1") : "";
}

/**
 * Loads everything the page may need later and asks the worker to keep it.
 * Resolves { ok, failed } (files kept, files that could not be loaded) or { status: "later" } when no worker serves the page.
 */
export async function prepare() {
    const sw = (await workerReady()) ? navigator.serviceWorker.controller : null;
    if (!sw) return { status: "later" };
    const map = {};
    document.querySelectorAll('script[type="importmap"]').forEach(function (s) { try { Object.assign(map, JSON.parse(s.textContent).imports || {}); } catch (_) {} });
    const page = location.href.split("#")[0], urls = [page], loads = [];
    // the sites the app's files come from: this one, those of the import map and of the page's styles
    const sites = new Set([location.origin]);
    for (const [key, addr] of Object.entries(map)) {
        let abs;
        try { abs = new URL(addr, page).href; } catch (_) { continue; }
        sites.add(new URL(abs).origin);
        if (key.endsWith("/")) {                                // a folder: its files are kept as the page loads them, and
            if (key === "dejavu-fonts/") FONTS.forEach(function (f) { urls.push(abs + f); });   // the default fonts of export
            continue;
        }
        if (FILE.test(abs)) urls.push(abs);
        else loads.push(import(key).catch(function () { return null; }));   // the module and all it imports
    }
    const styles = [];
    document.querySelectorAll('link[rel~="stylesheet"][href], link[rel~="icon"][href], link[rel="modulepreload"][href]').forEach(function (l) {
        try {
            const u = new URL(l.href, page);
            sites.add(u.origin); urls.push(u.href);
            if (/\bstylesheet\b/.test(l.rel)) styles.push(u.href);
        } catch (_) {}
    });
    const ev = new CustomEvent("ol:offline", { detail: { wait: [] } });
    document.dispatchEvent(ev);
    const extra = await Promise.allSettled(ev.detail.wait);
    await Promise.all(loads);
    (await styleFiles(styles)).forEach(function (u) { urls.push(u); });
    // ... and the fonts the page has loaded, wherever they come from (Google Fonts: the styles from fonts.googleapis.com,
    // the font files from fonts.gstatic.com)
    performance.getEntriesByType("resource").forEach(function (r) {
        try { if (sites.has(new URL(r.name).origin) || FONT_FILE.test(r.name)) urls.push(r.name); } catch (_) {}
    });
    const list = urls.filter(function (u, i, all) { return /^https?:/.test(u) && !/\/cdn-cgi\//.test(u) && all.indexOf(u) === i; });
    const res = (await ask(sw, { type: "cache", urls: list }, 180000)) || { ok: 0, failed: list.length };
    let ok = +res.ok || 0, failed = +res.failed || 0;
    for (const x of extra) {
        if (x.status === "rejected") failed++;
        else if (x.value && typeof x.value === "object") { ok += +x.value.ok || 0; failed += +x.value.failed || 0; }
    }
    return { ok: ok, failed: failed };
}

/**
 * The button in App-Kit's toolbar. o: { slot, status, t(key, params), name() }: the "offline" slot of the toolbar, the
 * "offline-status" slot under it, App-Kit's texts and the app's name in the page language.
 * Returns { text() } (the texts again, after the language changed), or null where the site has its own button.
 */
export function wireOffline(o) {
    if (!o || !o.slot || o.slot.childElementCount || typeof navigator !== "object" || !("serviceWorker" in navigator)) return null;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "olOfflineBtn";
    btn.className = "btn btn-outline-secondary d-inline-flex align-items-center gap-1 d-none";
    btn.innerHTML = '<i class="bi bi-cloud-download" aria-hidden="true"></i><span class="ol-tb-label"></span>';
    o.slot.appendChild(btn);
    let line = null;
    if (o.status && !o.status.childElementCount) {
        line = document.createElement("div");
        line.id = "olOfflineStatus";
        line.className = "w-100 small d-none";
        line.setAttribute("role", "status");
        line.setAttribute("aria-live", "polite");
        o.status.appendChild(line);
    }
    const name = function () { return (o.name && o.name()) || document.title; };
    const say = function (cls, key, p) {
        if (!line) return;
        line.className = "w-100 small " + cls;
        line.textContent = o.t(key, Object.assign({ name: name() }, p || {}));
    };
    const text = function () {
        btn.querySelector(".ol-tb-label").textContent = o.t("offBtn");
        btn.title = o.t("offTitle", { name: name() });
    };
    text();
    btn.addEventListener("click", async function () {
        btn.disabled = true;
        say("text-secondary", "offWait");
        try {
            const r = await prepare();
            if (r.status) say("text-warning-emphasis", "offLater");
            else if (r.failed) say("text-warning-emphasis", "offPart", { n: r.ok, m: r.failed });
            else say("text-success", "offDone", { n: r.ok });
        } catch (_) {
            say("text-warning-emphasis", "offLater");
        } finally { btn.disabled = false; }
    });
    // the button shows once the worker of App-Kit is in charge of the page (on a first visit: once it has started)
    let on = false;
    const check = async function () {
        if (on || !(await workerReady())) return;
        on = true;
        btn.classList.remove("d-none");
        // the OS gets its apps ready with the same work (App-Kit's method offline() asks with "ol:prepare")
        document.addEventListener("ol:prepare", function (e) { if (e.detail && !e.detail.work) e.detail.work = prepare(); });
    };
    navigator.serviceWorker.addEventListener("controllerchange", check);
    check();
    return { text: text };
}

export default { prepare, workerReady, wireOffline };
