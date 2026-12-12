/**
 * Thin Umami tracker wrapper. Reads `analytics.{host,websiteId,enabled}` from
 * the runtime config (served at /config.json) and lazily injects the tracker
 * script `<host>/p.js` on first use (the Umami instance must set
 * `TRACKER_SCRIPT_NAME=p.js`). If `enabled` is false, the host is missing, or
 * `window.umami` hasn't loaded yet, every method is a no-op — callers can fire
 * events without sprinkling null checks. Events fired before the script has
 * loaded are held (up to MAX_PENDING) and sent once it has; if it never loads
 * (offline, blocked) they are dropped.
 *
 * Umami v3 script global API: `umami.track(event, data)`,
 * `umami.identify(id, data)`, `umami.startSessionReplay()`. The tracker only
 * installs `window.umami` if nothing else has, so this module must never
 * define it. The tracker also records page views itself (it patches
 * history.pushState), so `loadTracker()` only makes sure the script is loaded.
 *
 * This is an internal tool with one user, so analytics captures everything:
 * typed text (design and material names, search terms, prices, free text),
 * clicks, scrolling, API timings and errors. The one thing never sent is a
 * password field's value, which is also the sign-in credential. See
 * docs/analytics.md for the full list of events (`autoCapture.ts` produces
 * most of them).
 *
 * Event data is flattened before it is sent: nested objects become dotted
 * keys, strings are cut to 500 characters (Umami's limit) and only strings,
 * numbers and booleans are kept. The functions registered with
 * `setSuperProperties` are merged into every event (route, viewport, ...);
 * the event's own data wins on a clash.
 *
 * Once the tracker has loaded, `<host>/recorder.js` follows and session replay
 * is started (the recorder still obeys the website's settings on the Umami
 * side). Neither happens for visitors who opted out via Umami's own
 * `localStorage['umami.disabled']` flag.
 */
import { isHeatmapPreview } from '../../heatmapPreview/isHeatmapPreview';
import { getConfig } from '../loadConfig';
import { type EventArgs, type EventName } from './events';
import { type EventPayload, MAX_PROPERTIES, toEventPayload } from './payload';

export { EVENTS } from './events';

type EventData = Record<string, unknown>;

declare global {
    interface Window {
        umami?: {
            track: (event: string, data?: EventPayload) => void;
            identify: (id: string, data?: EventPayload) => void;
            reset?: () => void;
            startSessionReplay?: () => void;
            stopSessionReplay?: () => void;
        };
    }
}

let injected = false;
let injectStarted = false;
let pending: Array<[string, EventPayload | undefined]> = [];
let pendingIdentity: [string, EventPayload | undefined] | null = null;
let replayStarted = false;
let superProperties: () => EventData = () => ({});

// Events fired before the tracker script has loaded are held here and sent
// once it has, so an early click is not lost. Auto-capture is chatty, hence the size.
const MAX_PENDING = 200;

const sendIdentity = (id: string, data: EventPayload | undefined): void => {
    if (data) window.umami?.identify(id, data);
    else window.umami?.identify(id);
};

const flushPending = (): void => {
    const queued = pending;
    pending = [];

    if (pendingIdentity) sendIdentity(...pendingIdentity);
    pendingIdentity = null;

    for (const [event, data] of queued) window.umami?.track(event, data);
};

const appendScript = (src: string, websiteId: string, onLoad?: () => void): void => {
    const script = document.createElement('script');
    script.async = true;
    script.defer = true;
    script.dataset.websiteId = websiteId;
    script.src = src;

    if (onLoad) script.addEventListener('load', onLoad);
    document.head.appendChild(script);
};

const optedOut = (): boolean => {
    try {
        return Boolean(localStorage.getItem('umami.disabled'));
    } catch {
        return false;
    }
};

const injectScript = (host: string, websiteId: string): void => {
    if (injected || injectStarted) return;

    if (typeof document === 'undefined') return;

    injectStarted = true;
    const base = host.replace(/\/$/, '');
    // Never pre-define window.umami: the tracker skips installing its API when
    // the global already exists, which would silently drop every event.
    appendScript(`${base}/p.js`, websiteId, () => {
        injected = true;
        flushPending();

        if (optedOut()) return;
        startReplay();
        // Some tracker builds only define startSessionReplay once the recorder is in.
        appendScript(`${base}/recorder.js`, websiteId, startReplay);
    });
};

const HTTP_PROTOCOLS: Record<string, true> = { 'http:': true, 'https:': true };

/**
 * The tracker settings when analytics is on and the host is http(s); otherwise null. Always null in
 * Umami's heatmap frame, so the preview records nothing (docs/analytics.md).
 */
// One guard per config field; each is covered in index.test.ts.
// fallow-ignore-next-line complexity
const trackerConfig = (): { host: string; websiteId: string } | null => {
    if (isHeatmapPreview()) return null;

    try {
        const a = getConfig().analytics;

        if (a?.enabled === false || !a?.host || !a.websiteId) return null;

        return HTTP_PROTOCOLS[new URL(a.host).protocol] ? { host: a.host, websiteId: a.websiteId } : null;
    } catch {
        // Config not loaded yet, or a malformed host.
        return null;
    }
};

const ensureInjected = (): boolean => {
    if (injected) return true;
    const c = trackerConfig();

    if (!c) return false;
    injectScript(c.host, c.websiteId);

    return true;
};

/**
 * Loads the tracker once the runtime config is in. Umami itself records the
 * initial view and every later history.pushState as a page view, so this
 * sends nothing of its own.
 */
export const loadTracker = (): void => {
    ensureInjected();
};

/**
 * Registers what is merged into every event. The auto-capture layer uses it for the route, viewport,
 * connection and so on, so callers never repeat them.
 */
export const setSuperProperties = (provider: () => EventData): void => {
    superProperties = provider;
};

const buildPayload = (data: object | undefined): EventPayload | undefined => {
    // The event's own data comes first so it survives the 50-property cap and wins on a clash;
    // super properties only fill the room it leaves.
    const merged: EventPayload = toEventPayload(data);

    for (const [key, value] of Object.entries(toEventPayload(superProperties()))) {
        if (!(key in merged)) merged[key] = value;
    }
    const entries = Object.entries(merged).slice(0, MAX_PROPERTIES);

    return entries.length ? Object.fromEntries(entries) : undefined;
};

/**
 * Fire-and-forget event. Safe to call before config is loaded; the
 * wrapper is a no-op until then. Events fired before the tracker script has
 * loaded are held and sent once it has.
 */
export const track = <N extends EventName>(event: N, ...[data]: EventArgs<N>): void => {
    if (!ensureInjected()) return;
    const payload = buildPayload(data);

    if (window.umami) {
        window.umami.track(event, payload);

        return;
    }

    if (pending.length < MAX_PENDING) pending.push([event, payload]);
};

/**
 * Ties the session to a user (id plus whatever profile fields are known: email, name, ...). Call it
 * again when the login changes. Held until the tracker has loaded; the latest call wins.
 */
export const identify = (id: string, data?: EventData): void => {
    if (!ensureInjected()) return;
    const payload = data ? toEventPayload(data) : undefined;

    if (window.umami) sendIdentity(id, payload);
    else pendingIdentity = [id, payload];
};

/**
 * Starts the session-replay recorder once. Skipped for visitors who opted out via
 * `localStorage['umami.disabled']`. Whether it records is decided by the Umami website settings.
 */
// fallow-ignore-next-line unused-export
export const startReplay = (): void => {
    if (replayStarted || !ensureInjected() || optedOut()) return;

    if (!window.umami?.startSessionReplay) return;
    replayStarted = true;
    window.umami.startSessionReplay();
};

// fallow-ignore-next-line unused-export
export const stopReplay = (): void => {
    if (!ensureInjected()) return;
    replayStarted = false;
    window.umami?.stopSessionReplay?.();
};
