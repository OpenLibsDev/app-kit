/*!
 * places - where the apps of OpenLibs are, for the modules that lead to another app: the "Open in another app" window
 * (share.js), {{app.<slug>}} in a template and the link to the OS (App-Kit), the apps in the windows of the OS.
 *
 *   on openlibs.dev                        an app's page, /<lang>/app/<slug>/, in the page's language
 *   on a page of the site's code           the module page next to it, src/<slug>/<slug>.html
 *   anywhere else (a package from npm      only the apps your page has, from setPlaces():
 *   or a CDN, in your own page)
 *       import { setPlaces } from "@openlibsdev/app-kit/shared/places.js";
 *       setPlaces({ app: (slug) => slug === "video-editor" ? "/tools/video/" : "" });   // "" or null: not on this site
 *
 * appPage(slug) is the page of an app on this site (same origin), "" when there is none: a file can only be passed
 * to an app there (it goes through the browser's storage of this site), and the OS opens only those. appLink(slug)
 * is for a plain link: the page here, else the app on openlibs.dev. The icons of the apps come with App-Kit
 * (icons/<slug>.svg next to src/). An ES module. License: MIT.
 */
const HERE = new URL(import.meta.url);
const SITE = typeof location === "object" ? location.pathname.match(/^\/([A-Za-z]{2,3}(?:-[A-Za-z]{2,4})?)\/app\//) : null;
const CODE = /\/assets\/openlibs\/src\/shared\/places\.js$/.test(HERE.pathname);   // the site's code tree
const ICONS = new URL("../../icons/", HERE);
let own = null;

/* the apps of your page: { app(slug) -> address | "" }; null goes back to the rules above */
export function setPlaces(o) { own = o && typeof o.app === "function" ? o : null; }

/* the page of an app on this site, with more of the address (params: { os: "1" }); "" when this site has none */
export function appPage(slug, params) {
    let href = "";
    if (own) { const u = own.app(slug); href = u ? new URL(String(u), location.href).href : ""; }
    else if (SITE) href = new URL("/" + SITE[1] + "/app/" + slug + "/", location.href).href;
    else if (CODE) href = new URL("../" + slug + "/" + slug + ".html", HERE).href;
    if (!href || !params) return href;
    const u = new URL(href);
    Object.keys(params).forEach(function (k) { u.searchParams.set(k, params[k]); });
    return u.href;
}

/* an address for a plain link to an app: its page here, else the app on openlibs.dev in the page's language */
export function appLink(slug) {
    const here = appPage(slug);
    if (here) return here;
    const lang = (typeof document === "object" && document.documentElement.lang) || "en";
    return "https://openlibs.dev/" + encodeURIComponent(lang) + "/app/" + slug + "/";
}

/* the icon of an app (an SVG) */
export function appIcon(slug) { return new URL(slug + ".svg", ICONS).href; }

export default { setPlaces, appPage, appLink, appIcon };
