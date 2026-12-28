/*!
 * one-line.js — a row on one line: the toolbar of an app (.ol-tb), the filters of its journal, the breadcrumbs of the
 * site's pages and the path of a folder in OpenLibs OS (.ol-line; the styles are in layout.css).
 *
 * Where the row is wider than its place it moves sideways: a finger and a trackpad move it by themselves, the mouse wheel
 * moves it here (to its end, then the page scrolls on). It has no scrollbar: its edge fades where something is hidden
 * (the classes ol-more-start and ol-more-end). A row with data-ol-end (a path) shows its end, the place you are in, as a
 * file manager does: a name wider than the row from its first letter. It shows the end again when what it holds changes,
 * and when its size changes, unless it was moved. On a right-to-left page a row starts at the right (scrollLeft runs from
 * 0 to minus the hidden width).
 * An ES module. License: MIT.
 */

/** The width of the fading edge in pixels (layout.css: --ol-fade, 2rem). */
function fadeWidth(el) {
    const v = getComputedStyle(el).getPropertyValue("--ol-fade").trim(), n = parseFloat(v) || 0;
    if (/rem$/.test(v)) return n * parseFloat(getComputedStyle(document.documentElement).fontSize);
    if (/em$/.test(v)) return n * parseFloat(getComputedStyle(el).fontSize);
    return n;
}

/**
 * Makes `el` a row on one line that moves sideways. Once for each element: calling it again does nothing.
 * @param {HTMLElement} el
 * @param {{ end?: boolean }} [opts] end: the row shows its end (by default when the element has data-ol-end)
 */
export function oneLine(el, opts) {
    if (!el || el.olLine) return;
    el.olLine = true;
    const end = opts && "end" in opts ? !!opts.end : el.hasAttribute("data-ol-end");
    const rtl = function () { return getComputedStyle(el).direction === "rtl"; };
    const hidden = function () { return el.scrollWidth - el.clientWidth; };
    const fade = function () {
        const max = hidden(), x = Math.abs(el.scrollLeft);
        el.classList.toggle("ol-more-start", max > 1 && x > 1);
        el.classList.toggle("ol-more-end", max > 1 && x < max - 1);
    };
    let put = null;   // where the row was put at its end: moved from there (a finger, the wheel), it stays where it was moved
    const toEnd = function () {
        const max = hidden(), last = el.lastElementChild;
        let x = max;
        if (max > 0 && last) {
            // the last name itself, without the "/" before it (a breadcrumb's ::before)
            const name = document.createRange();
            name.selectNodeContents(last);
            const cs = getComputedStyle(el), r = el.getBoundingClientRect(), it = name.getBoundingClientRect();
            const padStart = parseFloat(rtl() ? cs.paddingRight : cs.paddingLeft);
            if (it.width > el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) {
                // a name wider than the row: from its first letter, what comes before it under the fading edge
                const at = (rtl() ? r.right - padStart - it.right : it.left - r.left - padStart) + Math.abs(el.scrollLeft);
                x = Math.max(0, Math.min(max, at > 1 ? at - fadeWidth(el) : 0));
            }
        }
        if (max > 0) el.scrollLeft = rtl() ? -x : x;
        put = Math.abs(el.scrollLeft);
        fade();
    };
    const again = end ? function () { if (put !== null && Math.abs(Math.abs(el.scrollLeft) - put) > 1) fade(); else toEnd(); } : fade;
    el.addEventListener("scroll", fade, { passive: true });
    el.addEventListener("wheel", function (e) {
        const max = hidden(), x = Math.abs(el.scrollLeft), d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
        if (max <= 1 || e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;   // a sideways swipe moves it by itself
        if ((d < 0 && x <= 1) || (d > 0 && x >= max - 1)) return;                          // at its end the page scrolls on
        e.preventDefault();
        el.scrollLeft += rtl() ? -d : d;
    }, { passive: false });
    // its size changes (the window, the toolbar's labels from 992 px, a window of the OS) and what it holds (buttons an app
    // hides or adds, a language with longer words, another folder)
    if (typeof ResizeObserver === "function") new ResizeObserver(again).observe(el);
    else window.addEventListener("resize", again);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(again);   // the icons' font makes the buttons wider
    if (typeof MutationObserver === "function") new MutationObserver(function (list) {
        if (end && list.some(function (m) { return m.type !== "attributes"; })) toEnd(); else again();
    }).observe(el, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["class", "hidden"] });
    if (end) toEnd(); else fade();
}
