/*!
 * os-settings.js — the settings of OpenLibs OS as any page of the site reads them:
 * the person's profile, for an app that needs their own data (the health calculator: sex, age, height, weight), and
 * what an administrator allowed outside the browser (external access).
 * They are kept in this browser only (localStorage "openlibs-os"): the OS writes them, and so does its settings file
 * when the person loads it on any page. Nothing leaves the browser. Without them every app works as it always did:
 * the person enters their data themselves, and nobody else's data is ever shown as theirs.
 *
 *   import { osSettings, osProfile, externalAllowed, onOsSettings } from "../shared/os-settings.js";
 *   osSettings()       -> the settings object, or null when there are none
 *   osProfile()        -> { sex: "male" | "female" | "", age, height, weight, birthDate } | null
 *                         (height in cm, weight in kg; age in years, counted from birthDate "YYYY-MM-DD" when given)
 *   externalAllowed(kind) -> true only when the OS settings make the person an administrator (admin: true) and turn
 *                         this external access on (external: { device, cloud, url, api }): "device" = the system share
 *                         menu (other apps of the device: messengers, mail, cloud drives), "cloud", "url", "api".
 *                         Without OS settings it is always false: files go only between the site's apps and the
 *                         person's own files (downloads), and never leave the browser by accident.
 *   onOsSettings(fn)   -> fn(settings | null) when they change (in this page, or in another tab of this browser)
 *   readOsSettings(text) -> the settings in the text of a settings file, or null when it is not one
 *   externalOn(s)      -> the external access the settings s turn on: ["device", "url", …] (an administrator's only)
 *   saveOsSettings(s)  -> keeps them in this browser for every page of the site (the OS, and the settings file
 *                         loaded in any app); removeOsSettings() forgets them (every app works as without them)
 * A settings file (the OS saves it): { "openlibs": "os-settings", "version": 1, "profile": {…}, "admin": false,
 *   "external": { "device": false, "cloud": false, "url": false, "api": false }, "appearance": {…}, "files": {…},
 *   "layout": {…}, "voice": { "voices": { "<language>": "<voice id>" }, "rate": 1, "local": false, "notes": false } }
 *   (only the OS reads appearance, files and layout; the voice is also how the blog reads an article aloud:
 *   assets/site/listen.js takes the voice chosen for the page's language, the speed and "only this device's voices").
 *
 * The users of the OS (several people in one browser, each with their own settings, desktop and files):
 *   osUsers()          -> { current: id, users: [{ id, created, current, settings }] } (one user, "main", until the
 *                         administrator adds others); the current user's settings are always the ones above
 *   osUser()           -> the id of the current user
 *   osUserSettings(id) -> that user's settings, or null
 *   saveOsUser(id, s)  -> keeps the settings of that user (the current one: saveOsSettings)
 *   addOsUser(s)       -> a new user with these settings (or none): their id, "" when the browser refuses
 *   switchOsUser(id)   -> that user becomes the current one: every page reads their settings from now on
 *   removeOsUser(id)   -> forgets a user (never the current one)
 *   mayAdmin()         -> whether the current user may have administrator rights: they have them, or no other user
 *                         of this browser has (then the person turns them on themselves)
 * The list: localStorage "openlibs-os-users" = { "openlibs": "os-users", "version": 1, "current": id, "users": [{ "id",
 *   "created", "settings" }] }; the entry of the current user keeps a copy of their settings from the last switch.
 * License: MIT.
 */
const KEY = "openlibs-os", EVENT = "ol:os-settings", KINDS = ["device", "cloud", "url", "api"];
const USERS = "openlibs-os-users", MAIN = "main";

function read() {
    try {
        const s = JSON.parse(localStorage.getItem(KEY) || "null");
        return s && typeof s === "object" && !Array.isArray(s) ? s : null;
    } catch (_) { return null; }
}
function osSettings() { return read(); }

/* whole years from a "YYYY-MM-DD" birth date to today, or 0 */
function yearsSince(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
    if (!m) return 0;
    const now = new Date();
    let y = now.getFullYear() - +m[1];
    if (now.getMonth() + 1 < +m[2] || (now.getMonth() + 1 === +m[2] && now.getDate() < +m[3])) y--;
    return y >= 0 && y <= 130 ? y : 0;
}
function osProfile() {
    const s = read(), p = s && s.profile;
    if (!p || typeof p !== "object") return null;
    const num = function (v, lo, hi) { v = +v; return v >= lo && v <= hi ? v : 0; };
    const out = {
        sex: p.sex === "male" || p.sex === "female" ? p.sex : "",
        age: yearsSince(p.birthDate) || num(p.age, 1, 130),
        height: num(p.height, 30, 272),
        weight: num(p.weight, 1, 650),
        birthDate: typeof p.birthDate === "string" ? p.birthDate : ""
    };
    return out.sex || out.age || out.height || out.weight ? out : null;
}
function externalAllowed(kind) {
    const s = read();
    return !!(s && s.admin === true && s.external && typeof s.external === "object" && s.external[kind] === true);
}
function onOsSettings(fn) {
    if (typeof fn !== "function") return function () {};
    const h = function (e) { if (e.key === KEY || e.key === USERS || e.key === null) fn(read()); };   // another tab
    const here = function () { fn(read()); };                                     // this page (saveOsSettings / removeOsSettings)
    window.addEventListener("storage", h);
    window.addEventListener(EVENT, here);
    return function () { window.removeEventListener("storage", h); window.removeEventListener(EVENT, here); };
}
/* the settings in the text of a settings file: a plain object marked "openlibs": "os-settings", else null */
function readOsSettings(text) {
    let s = null;
    try { s = typeof text === "string" ? JSON.parse(text) : text; } catch (_) { return null; }
    if (!s || typeof s !== "object" || Array.isArray(s) || s.openlibs !== "os-settings") return null;
    return s;
}
/* the external access these settings turn on (only an administrator's settings turn any on) */
function externalOn(s) {
    if (!s || s.admin !== true || !s.external || typeof s.external !== "object") return [];
    return KINDS.filter(function (k) { return s.external[k] === true; });
}
function changed() { try { window.dispatchEvent(new CustomEvent(EVENT)); } catch (_) {} }
function saveOsSettings(s) {
    if (!s || typeof s !== "object") return false;
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (_) { return false; }
    changed();
    return true;
}
function removeOsSettings() {
    try { localStorage.removeItem(KEY); } catch (_) {}
    changed();
}

/* ----- the users ----- */
function plainObject(o) { return !!o && typeof o === "object" && !Array.isArray(o); }
function readUsers() {
    try {
        const l = JSON.parse(localStorage.getItem(USERS) || "null");
        if (plainObject(l) && l.openlibs === "os-users" && Array.isArray(l.users)) {
            const users = l.users.filter(function (u) { return plainObject(u) && typeof u.id === "string" && u.id; });
            if (users.some(function (u) { return u.id === l.current; })) return { openlibs: "os-users", version: 1, current: l.current, users: users };
        }
    } catch (_) {}
    return { openlibs: "os-users", version: 1, current: MAIN, users: [{ id: MAIN, created: 0, settings: null }] };
}
function writeUsers(l) {
    try { localStorage.setItem(USERS, JSON.stringify(l)); } catch (_) { return false; }
    changed();
    return true;
}
function osUser() { return readUsers().current; }
function osUsers() {
    const l = readUsers(), cur = read();
    return { current: l.current, users: l.users.map(function (u) {
        const me = u.id === l.current;
        return { id: u.id, created: +u.created || 0, current: me, settings: me ? cur : (plainObject(u.settings) ? u.settings : null) };
    }) };
}
function osUserSettings(id) {
    const u = osUsers().users.find(function (x) { return x.id === id; });
    return u ? u.settings : null;
}
function saveOsUser(id, s) {
    const l = readUsers(), u = l.users.find(function (x) { return x.id === id; });
    if (!u || !plainObject(s)) return false;
    if (id === l.current) return saveOsSettings(s);
    u.settings = s;
    return writeUsers(l);
}
function addOsUser(s) {
    const l = readUsers(), id = "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    l.users.push({ id: id, created: Date.now(), settings: plainObject(s) ? s : null });
    return writeUsers(l) ? id : "";
}
function switchOsUser(id) {
    const l = readUsers(), to = l.users.find(function (x) { return x.id === id; });
    if (!to) return false;
    if (id === l.current) return true;
    const from = l.users.find(function (x) { return x.id === l.current; });
    from.settings = read();
    const next = plainObject(to.settings) ? to.settings : null;
    l.current = id;
    try {
        localStorage.setItem(USERS, JSON.stringify(l));
        if (next) localStorage.setItem(KEY, JSON.stringify(next)); else localStorage.removeItem(KEY);
    } catch (_) { return false; }
    changed();
    return true;
}
function removeOsUser(id) {
    const l = readUsers();
    if (id === l.current || !l.users.some(function (x) { return x.id === id; })) return false;
    l.users = l.users.filter(function (x) { return x.id !== id; });
    return writeUsers(l);
}
function mayAdmin() {
    const l = osUsers();
    return l.users.every(function (u) { return u.current || !(u.settings && u.settings.admin === true); }) ||
           !!(read() && read().admin === true);
}

export { osSettings, osProfile, externalAllowed, onOsSettings, readOsSettings, externalOn, saveOsSettings, removeOsSettings,
         osUsers, osUser, osUserSettings, saveOsUser, addOsUser, switchOsUser, removeOsUser, mayAdmin,
         KEY as OS_SETTINGS_KEY, USERS as OS_USERS_KEY, KINDS as EXTERNAL_KINDS };
export default { osSettings: osSettings, osProfile: osProfile, externalAllowed: externalAllowed, onOsSettings: onOsSettings,
                 readOsSettings: readOsSettings, externalOn: externalOn, saveOsSettings: saveOsSettings, removeOsSettings: removeOsSettings,
                 osUsers: osUsers, osUser: osUser, osUserSettings: osUserSettings, saveOsUser: saveOsUser, addOsUser: addOsUser,
                 switchOsUser: switchOsUser, removeOsUser: removeOsUser, mayAdmin: mayAdmin,
                 OS_SETTINGS_KEY: KEY, OS_USERS_KEY: USERS, EXTERNAL_KINDS: KINDS };
