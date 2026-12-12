const STORAGE_KEY = 'analytics.actor';
const QUERY_PARAM = 'actor';

const clean = (value: string | null | undefined): string | undefined => {
    const actor = value?.trim().toLowerCase().slice(0, 40);

    return actor || undefined;
};

const stored = (): string | undefined => {
    try {
        return clean(localStorage.getItem(STORAGE_KEY));
    } catch {
        return undefined;
    }
};

const remember = (actor: string): void => {
    try {
        localStorage.setItem(STORAGE_KEY, actor);
    } catch {
        // Storage is blocked: the tag still applies to this page load.
    }
};

/**
 * Who is driving this session, so test traffic never reads as the real user. An explicit
 * `?actor=<name>` is remembered in localStorage and wins; otherwise a stored value; otherwise a
 * browser under automation (Playwright, the agent's browser: `navigator.webdriver`) is `claude`.
 * Everyone else is `human`.
 */
export const getActor = (): string => {
    const fromUrl = clean(new URLSearchParams(window.location.search).get(QUERY_PARAM));

    if (fromUrl) {
        remember(fromUrl);

        return fromUrl;
    }

    return stored() ?? (navigator.webdriver ? 'claude' : 'human');
};
