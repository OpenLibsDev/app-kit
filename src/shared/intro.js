/*!
 * intro — the page heading (#h1) and lead (#lead) of a module page, in the
 * page language (and the app's name in its title bar, #appName, which is the same name). For modules whose own
 * locales do not cover all 29 site languages: their h1/lead live in <module>/locales/intro/<lang>.json
 * ({ "h1": "...", "lead": "..." }; "h1" is the app's name, an optional "heading" a longer page heading in its place);
 * a language without a file falls back to
 * English. The text follows the page language (<html lang>) without a reload.
 *
 *   import { wireIntro } from "../shared/intro.js";
 *   wireIntro(new URL("./locales/intro/", import.meta.url));   // from the module's *_ui.js
 */
function wireIntro(base) {
    const h1 = document.getElementById("h1"), lead = document.getElementById("lead"), name = document.getElementById("appName");
    if (!h1 && !lead) return;
    const cache = {};
    function load(lang) {
        if (!cache[lang]) {
            cache[lang] = fetch(new URL(lang + ".json", base))
                .then(function (r) { return r.ok ? r.json() : null; })
                .catch(function () { return null; })
                .then(function (d) { return d || (lang === "en" ? {} : load("en")); });
        }
        return cache[lang];
    }
    function apply() {
        const lang = document.documentElement.getAttribute("lang") || "en";
        load(lang).then(function (d) {
            if (lang !== (document.documentElement.getAttribute("lang") || "en")) return;   // the language changed again meanwhile
            if (h1 && (d.heading || d.h1)) h1.textContent = d.heading || d.h1;
            if (name && d.h1) name.textContent = d.h1;
            if (lead && d.lead) lead.textContent = d.lead;
        });
    }
    apply();
    new MutationObserver(apply).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
}
export { wireIntro };
