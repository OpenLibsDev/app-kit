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

function openDb() {
    return new Promise(function (resolve, reject) {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = function () { req.result.createObjectStore(STORE, { keyPath: "key" }); };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error); };
    });
}

function tx(mode, fn) {
    return openDb().then(function (db) {
        return new Promise(function (resolve, reject) {
            const t = db.transaction(STORE, mode);
            const req = fn(t.objectStore(STORE));
            t.oncomplete = function () { db.close(); resolve(req && req.result); };
            t.onerror = t.onabort = function () { db.close(); reject(t.error); };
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
                  change, and it is saved. */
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

    return {
        touch: function () { clearTimeout(timer); timer = setTimeout(run, delay); },
        flush: function () { clearTimeout(timer); return run(); }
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
