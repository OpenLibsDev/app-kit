/*!
 * card_ui.js - the demo of App-Kit: a small app built on it, a greeting card (a text, its size, two colors, a plain or a
 * gradient background). The app writes only its own part: the settings, the card and its state. App-Kit gives the rest:
 * the title bar and the toolbar, undo and redo, the project file (Export / Import), the autosave and "Restore", the
 * Journal, the Instructions window, the texts in 29 languages and the light and the dark theme. Its two color fields are
 * App-Kit's shared color picker (src/shared/color-picker.js), as in every OpenLibs app.
 *
 * Its files are the ones an app of your own needs: this interface, its template (card_tpl.html: the blocks that go into
 * App-Kit's frame), its styles (card.css) and its texts (locales/<lang>.json, locales/intro/, locales/help/).
 * License: MIT.
 */
import { createApp, VERSION } from "@openlibsdev/app-kit";
import { autoEnhance } from "@openlibsdev/app-kit/shared/color-picker.js";       // the color fields of every OpenLibs app
import { listNamedColors, namedColorTexts } from "@openlibsdev/image-forge";     // ... with the named colors in 29 languages

const $ = (id) => document.getElementById(id);
/* the state is all the app is: undo, redo, the project file and the autosave keep it.
   text: null is the greeting of the app's language ("Hello!", "Привет!" …) until the user writes their own */
const DEFAULTS = { text: null, size: 56, bg: "#6f42c1", color: "#ffffff", style: "gradient" };
let app = null, state = Object.assign({}, DEFAULTS), started = null;

/* the app's own styles, next to this file */
function ownCss() {
    if (document.querySelector('link[href$="card.css"]')) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = new URL("./card.css", import.meta.url).href;
    document.head.appendChild(link);
}

const words = () => (state.text === null ? (app ? app.t("defaultText") : "") : state.text);
/* a state from a project file or the autosave, made safe: anything missing or wrong becomes the default */
function valid(s) {
    const d = DEFAULTS, hex = (v, def) => (/^#[0-9a-f]{6}$/i.test(v) ? v : def);
    if (!s || typeof s !== "object") return Object.assign({}, d);
    return { text: typeof s.text === "string" ? s.text : null, size: Math.min(96, Math.max(16, Number(s.size) || d.size)),
             bg: hex(s.bg, d.bg), color: hex(s.color, d.color), style: s.style === "plain" ? "plain" : "gradient" };
}

/* the second color of the gradient: the card color turned a little on the color wheel and darker */
function partner(hex) {
    const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
    let h = 0, s = 0;
    if (d) {
        s = d / (1 - Math.abs(2 * l - 1));
        h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    }
    return `hsl(${Math.round(h * 60 + 40)} ${Math.round(s * 100)}% ${Math.round(Math.max(0.12, l - 0.18) * 100)}%)`;
}

function draw() {
    const card = $("cardOut");
    card.textContent = words();
    card.style.setProperty("--card-size", state.size);
    card.style.color = state.color;
    card.style.background = state.style === "gradient" ? `linear-gradient(135deg, ${state.bg}, ${partner(state.bg)})` : state.bg;
    card.setAttribute("aria-label", words());
}
function fields() {
    $("cardText").value = words();
    $("cardSize").value = state.size;
    $("cardSizeOut").textContent = state.size;
    $("cardBg").value = state.bg;
    $("cardColor").value = state.color;
    (state.style === "plain" ? $("cardPlain") : $("cardGradient")).checked = true;
}

/* a field changes the card as it moves ("input") and becomes one undo step when it is let go ("change") */
function wire() {
    const live = (key, read) => (e) => {
        state = Object.assign({}, state, { [key]: read(e.target) });
        if (key === "size") $("cardSizeOut").textContent = state.size;
        draw();
    };
    [["cardText", "text", (el) => el.value], ["cardSize", "size", (el) => Number(el.value)],
     ["cardBg", "bg", (el) => el.value], ["cardColor", "color", (el) => el.value]].forEach(([id, key, read]) => {
        $(id).addEventListener("input", live(key, read));
        $(id).addEventListener("change", () => app.commit());
    });
    document.querySelectorAll('[name="cardStyle"]').forEach((el) => el.addEventListener("change", (e) => {
        live("style", (x) => x.value)(e);
        app.commit();
    }));
}

/**
 * Builds the app: init({ lang, mount, template }) resolves with App-Kit's app (app.t, app.log, app.setLang, app.commit …).
 */
export function init(o = {}) {
    if (started) return started;
    started = (async () => {
        ownCss();
        app = await createApp({
            slug: "app-kit-demo", name: "App-Kit demo", version: VERSION,
            base: new URL("./", import.meta.url), lang: o.lang || "en",
            template: o.template || new URL("./card_tpl.html", import.meta.url), mount: o.mount,
            state: { get: () => state, set: (s) => { state = valid(s); fields(); draw(); } },
            project: { name: "greeting-card.json" },
            onText: () => { if (app && state.text === null) { $("cardText").value = words(); draw(); } },   // the greeting follows the language
            features: { share: false },                // no file to hand to another app: the card is the project itself
            values: { icon: new URL("./icon.svg", import.meta.url).href }   // the icon in the title bar (else icons/<slug>.svg)
        });
        autoEnhance({ colors: listNamedColors, texts: namedColorTexts });
        state = Object.assign({}, DEFAULTS);
        fields();
        draw();
        wire();
        app.reset();                                   // the card as it starts is the first undo step
        return app;
    })();
    return started;
}

export default { init };
