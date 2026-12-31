/*!
 * autosave - saves the work of a page to the browser automatically and
 * restores it. Shared by all pages: the page says WHAT to save and HOW to
 * apply it back; where it is stored and when it is written is decided here.
 *
 * Storage is IndexedDB (not localStorage): projects with images and audio do
 * not fit the localStorage limit, and IndexedDB can store Blobs. One record
 * per page key; a new one replaces the previous one.
 *
 * Restoring is never offered on page load: the "Restore unsaved work" button
 * sits in the page's Import window (wireRestore below) and is enabled only
 * when there is something to restore.
 */
const DB_NAME = "app-autosave";
const STORE = "work";

/* one connection, opened once and kept: a write asked for while the page closes starts at once */
let dbOpen = null;
function openDb() {
    if (dbOpen) return dbOpen;
    dbOpen = new Promise(function (resolve, reject) {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = function () { req.result.createObjectStore(STORE, { keyPath: "key" }); };
        req.onsuccess = function () {
            const db = req.result;
            // a newer version of this storage opened in another tab, or the browser closing it: open again next time
            db.onversionchange = function () { db.close(); dbOpen = null; };
            db.onclose = function () { dbOpen = null; };
            resolve(db);
        };
        req.onerror = function () { dbOpen = null; reject(req.error); };
    });
    return dbOpen;
}

function tx(mode, fn) {
    return openDb().then(function (db) {
        return new Promise(function (resolve, reject) {
            const t = db.transaction(STORE, mode);
            const req = fn(t.objectStore(STORE));
            t.oncomplete = function () { resolve(req && req.result); };
            t.onerror = t.onabort = function () { reject(t.error); };
            if (mode === "readwrite" && t.commit) t.commit();   // written now, not when the page has a moment
        });
    });
}

/* Save the work of a page. data is anything IndexedDB can store
   (objects, strings, Blob/File). */
function saveWork(key, data) {
    return tx("readwrite", function (s) { return s.put({ key: key, savedAt: Date.now(), data: data }); });
}

/* Read: { key, savedAt, data } or null. */
function loadWork(key) {
    return tx("readonly", function (s) { return s.get(key); }).then(function (rec) { return rec || null; });
}

function clearWork(key) {
    return tx("readwrite", function (s) { return s.delete(key); });
}

/* Debounced autosave: call touch() after every change; the record is written
   once changes have stopped for `delay` ms.
     collect()  - return the data to save (may be a Promise); null/undefined
                  means "nothing to save", the previous record stays.
     opts.delay - delay, ms (default 1500).
     opts.skipUntilChanged - for pages whose empty state is data too (a default
                  chart, an empty artboard): do not write until the state
                  differs from the one at page load. Otherwise just opening the
                  page would overwrite work the user has not restored yet.
     opts.startEmpty - collect() gives null while there is no work yet (no
                  pages, an empty queue): the first work after that is a
                  change, and it is saved.
   A change still waiting is written at once when the page is hidden or
   closed (another tab, the browser closed, the page reloaded). */
function createAutosave(key, collect, opts) {
    opts = opts || {};
    const delay = opts.delay || 1500;
    let timer = null, baseline, hasBaseline = false, changed = !opts.skipUntilChanged;

    function fingerprint(data) { try { return JSON.stringify(data); } catch (e) { return null; } }

    if (opts.skipUntilChanged) {
        try {
            Promise.resolve(collect()).then(function (data) {
                if (hasBaseline) return;
                if (data != null) { baseline = fingerprint(data); hasBaseline = true; }
                else if (opts.startEmpty) { baseline = null; hasBaseline = true; }
            }).catch(function () {});
        } catch (e) { /* the page is not ready yet; the first state from run() becomes the baseline */ }
    }

    async function run() {
        try {
            const data = await collect();
            if (data == null) return;
            if (!changed) {
                const fp = fingerprint(data);
                if (!hasBaseline) { baseline = fp; hasBaseline = true; return; }
                if (fp === baseline) return;
                changed = true;
            }
            await saveWork(key, data);
        } catch (e) {
            console.warn("autosave(" + key + "): could not save", e);
        }
    }

    // the page hidden or closed with a change not kept yet: kept now, not lost with the page
    function now() { if (timer) { clearTimeout(timer); timer = null; run(); } }
    if (typeof document !== "undefined" && document.addEventListener) {
        document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") now(); });
        window.addEventListener("pagehide", now);
    }

    return {
        touch: function () { clearTimeout(timer); timer = setTimeout(function () { timer = null; run(); }, delay); },
        flush: function () { clearTimeout(timer); timer = null; return run(); }
    };
}

/* The "Restore unsaved work" button in the Import window.
     button - the button; disabled while there is nothing to restore;
     info   - optional element for the save date;
     key    - page key; apply(data, record) - apply the saved work;
     legacy - optional function returning a record from an older storage
              place ({savedAt, data} or null) when the new one is empty. */
function wireRestore(o) {
    const button = o.button;
    if (!button) return;

    async function find() {
        let rec = null;
        try { rec = await loadWork(o.key); } catch (e) {}
        if (!rec && o.legacy) { try { rec = o.legacy(); } catch (e) { rec = null; } }
        button.disabled = !rec;
        if (o.info) o.info.textContent = rec && rec.savedAt ? new Date(rec.savedAt).toLocaleString() : "";
        return rec;
    }

    const modal = button.closest(".modal");
    if (modal) modal.addEventListener("show.bs.modal", find);
    find();
    button.addEventListener("click", async function () {
        const rec = await find();
        if (rec) await o.apply(rec.data, rec);
    });
}

export { saveWork, loadWork, clearWork, createAutosave, wireRestore };
