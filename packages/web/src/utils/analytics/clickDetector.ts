export const RAGE_CLICK_COUNT = 3;
export const RAGE_CLICK_WINDOW_MS = 700;
export const DEAD_CLICK_TIMEOUT_MS = 1000;

/**
 * Feed every click in. Returns true on the click that makes three on the same element within 700 ms
 * (once per burst: the fourth click of the same burst returns false).
 */
export const createRageDetector = (): ((target: unknown, at: number) => boolean) => {
    let streak: Array<{ target: unknown; at: number }> = [];

    return (target, at) => {
        streak = streak.filter((click) => click.target === target && at - click.at <= RAGE_CLICK_WINDOW_MS);
        streak.push({ target, at });

        return streak.length === RAGE_CLICK_COUNT;
    };
};

const ACTS_ON_CLICK = 'a[href], button, summary, [role="button"], [role="link"], [role="tab"], [role="menuitem"]';

/**
 * Clicks on plain text or whitespace legitimately do nothing, and form controls change state without
 * touching the DOM, and links to a new tab or a download leave the page alone, so only clicks on
 * something that should visibly react count as dead.
 */
export const shouldReact = (target: Element): Element | null => {
    const el = target.closest(ACTS_ON_CLICK);

    if (!el || el.matches(':disabled, [aria-disabled="true"]')) return null;

    if (el.matches('a[target="_blank"], a[download], a[href^="mailto:"], a[href^="tel:"]')) return null;

    return el;
};

/**
 * Watches for any DOM change for `timeoutMs` after a click; calls `onDead` if there was none and
 * `hasNavigated()` is still false. Returns a cancel function.
 */
export const watchForDeadClick = (
    onDead: () => void,
    hasNavigated: () => boolean,
    timeoutMs = DEAD_CLICK_TIMEOUT_MS
): (() => void) => {
    let mutated = false;

    const observer = new MutationObserver(() => {
        mutated = true;
    });

    observer.observe(document.documentElement, {
        subtree: true,
        childList: true,
        attributes: true,
        characterData: true,
    });

    const timer = window.setTimeout(() => {
        observer.disconnect();

        if (!mutated && !hasNavigated()) onDead();
    }, timeoutMs);

    return () => {
        window.clearTimeout(timer);
        observer.disconnect();
    };
};
