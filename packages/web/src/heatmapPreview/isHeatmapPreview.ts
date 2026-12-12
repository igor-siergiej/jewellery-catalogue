/**
 * True when the app runs inside a frame on another origin: Umami's heatmap view frames the recorded page
 * from its own origin. A top-level page and a same-origin frame can read `window.top.location`; a
 * cross-origin frame cannot, so the read throws.
 */
export const isHeatmapPreview = (win: Window = window): boolean => {
    if (win.self === win.top) return false;

    try {
        void win.top?.location.href;

        return false;
    } catch {
        return true;
    }
};
