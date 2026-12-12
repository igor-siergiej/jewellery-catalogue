/**
 * Everything the app reports without any component asking: clicks, typed text, scrolling, time on
 * page, navigation, errors, API calls, web vitals and device events. All of it goes through `track()`,
 * so it carries the super-properties and waits for the tracker like any other event. The list of
 * events and their fields is in docs/analytics.md. Never throws into the app: every listener swallows
 * its own failures.
 */
import { createRageDetector, shouldReact, watchForDeadClick } from './clickDetector';
import { crossedMilestones, describeElement, describeError, shortcutCombo } from './eventDetails';
import { type FieldElement, fieldLabel, fieldType, fieldValue, isField, PASSWORD_PLACEHOLDER } from './fields';
import { EVENTS, setSuperProperties, track } from './index';
import { buildSuperProperties } from './superProperties';
import { normalisePath, routePattern } from './urlPattern';

const INPUT_DEBOUNCE_MS = 800;
const SCROLL_DEBOUNCE_MS = 150;
const RESIZE_DEBOUNCE_MS = 500;
const MAX_FORM_FIELDS = 25;
const MAX_CONSOLE_ARGS_CHARS = 500;

type Data = Record<string, unknown>;

let installed = false;

// Bumped on every route change; a click that changes the route is not dead.
let navigationCount = 0;

const attempt = (fn: () => void): void => {
    try {
        fn();
    } catch {
        // Analytics must never break the app.
    }
};

const safely =
    <E extends Event>(handler: (event: E) => void) =>
    (event: E): void =>
        attempt(() => handler(event));

const listen = <E extends Event>(
    target: EventTarget,
    type: string,
    handler: (event: E) => void,
    options: AddEventListenerOptions = {}
): void => {
    target.addEventListener(type, safely(handler) as EventListener, { capture: true, passive: true, ...options });
};

const debounced = (fn: () => void, wait: number): (() => void) => {
    let timer: number | undefined;

    return () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(fn, wait);
    };
};

const targetElement = (event: Event): Element | null => (event.target instanceof Element ? event.target : null);

// ---- clicks ---------------------------------------------------------------

const installClicks = (): void => {
    const isRage = createRageDetector();

    listen<MouseEvent>(document, 'click', (event) => {
        const target = targetElement(event);

        if (!target) return;

        const details = {
            ...describeElement(target),
            x: Math.round(event.clientX),
            y: Math.round(event.clientY),
        };

        track(EVENTS.click, details);

        if (isRage(shouldReact(target) ?? target, Date.now())) track(EVENTS.rageClick, details);

        if (shouldReact(target)) {
            const clickedAt = navigationCount;
            watchForDeadClick(
                () => track(EVENTS.deadClick, details),
                () => navigationCount !== clickedAt
            );
        }
    });

    listen<MouseEvent>(document, 'contextmenu', (event) => {
        const target = targetElement(event);

        if (target)
            track(EVENTS.contextmenu, {
                ...describeElement(target),
                x: Math.round(event.clientX),
                y: Math.round(event.clientY),
            });
    });
};

// ---- fields and forms -----------------------------------------------------

const fieldDetails = (el: FieldElement): Data => {
    const form = el instanceof HTMLElement && 'form' in el ? (el.form as HTMLFormElement | null) : null;

    return {
        field_name: el.getAttribute('name') ?? el.id,
        field_type: fieldType(el),
        field_label: fieldLabel(el),
        form_id: form?.id,
        form_name: form?.getAttribute('name') ?? undefined,
    };
};

const TEXT_ENTRY =
    /^(?:text|search|email|url|tel|number|password|date|time|datetime-local|month|week|textarea|richtext)$/;

const installFields = (): void => {
    const focusedAt = new WeakMap<Element, number>();
    const pendingInput = new Map<Element, { timer: number; events: number }>();

    const reportChange = (el: FieldElement, events: number): void => {
        track(EVENTS.inputChanged, { ...fieldDetails(el), value: fieldValue(el), input_events: events });
    };

    const flushInput = (el: Element): void => {
        const pending = pendingInput.get(el);

        if (!pending) return;
        window.clearTimeout(pending.timer);
        pendingInput.delete(el);
        reportChange(el as FieldElement, pending.events);
    };

    listen<FocusEvent>(document, 'focusin', (event) => {
        if (!isField(event.target)) return;
        focusedAt.set(event.target, Date.now());
        track(EVENTS.fieldFocused, fieldDetails(event.target));
    });

    listen<FocusEvent>(document, 'focusout', (event) => {
        const el = event.target;

        if (!isField(el)) return;
        flushInput(el);
        const since = focusedAt.get(el);
        focusedAt.delete(el);
        track(EVENTS.fieldBlurred, {
            ...fieldDetails(el),
            value: fieldValue(el),
            time_in_field_ms: since === undefined ? undefined : Date.now() - since,
        });
    });

    // Text is debounced per field so a sentence is one event, not one per keystroke.
    listen<Event>(document, 'input', (event) => {
        const el = event.target;

        if (!isField(el) || !TEXT_ENTRY.test(fieldType(el))) return;
        const events = (pendingInput.get(el)?.events ?? 0) + 1;
        window.clearTimeout(pendingInput.get(el)?.timer);
        pendingInput.set(el, { events, timer: window.setTimeout(() => flushInput(el), INPUT_DEBOUNCE_MS) });
    });

    // Toggles, selects and file pickers are one deliberate action each.
    listen<Event>(document, 'change', (event) => {
        const el = event.target;

        if (!isField(el) || TEXT_ENTRY.test(fieldType(el))) return;
        reportChange(el, 1);
    });

    listen<SubmitEvent>(document, 'submit', (event) => {
        const form = event.target;

        if (!(form instanceof HTMLFormElement)) return;
        const values: Data = {};

        for (const el of [...form.elements].filter(isField).slice(0, MAX_FORM_FIELDS)) {
            const type = fieldType(el);

            if (type === 'submit' || type === 'button' || type === 'reset') continue;
            values[el.getAttribute('name') || el.id || `field${Object.keys(values).length}`] = fieldValue(el);
        }

        track(EVENTS.formSubmitted, {
            form_id: form.id,
            form_name: form.getAttribute('name') ?? undefined,
            action: form.getAttribute('action') ?? undefined,
            method: form.method,
            field_count: form.elements.length,
            values,
        });
    });
};

// ---- scrolling, time on page, tab visibility -------------------------------

const scrollPercent = (target: EventTarget | null): number | null => {
    const el =
        target === document || target === window || !(target instanceof Element) ? document.documentElement : target;

    // Small inner scrollers (menus, lists) are not the page.
    if (el !== document.documentElement && el.clientHeight < window.innerHeight / 2) return null;

    if (el.scrollHeight <= el.clientHeight) return null;

    return Math.min(100, ((el.scrollTop + el.clientHeight) / el.scrollHeight) * 100);
};

interface RouteView {
    route: string;
    pathname: string;
    search: string;
    reached: Set<number>;
    activeMs: number;
    activeSince: number | null;
}

const newRouteView = (): RouteView => ({
    route: routePattern(window.location.pathname),
    pathname: window.location.pathname,
    search: window.location.search,
    reached: new Set(),
    activeMs: 0,
    activeSince: document.visibilityState === 'visible' ? performance.now() : null,
});

let view: RouteView;

/** Active (tab visible) milliseconds on the current route view since the last call. */
const takeActiveMs = (): number => {
    const now = performance.now();
    const ms = view.activeMs + (view.activeSince === null ? 0 : now - view.activeSince);
    view.activeMs = 0;

    if (view.activeSince !== null) view.activeSince = now;

    return Math.round(ms);
};

const reportTimeOnPage = (reason: string): void => {
    const activeMs = takeActiveMs();

    if (activeMs === 0 && reason !== 'route_change') return;
    track(EVENTS.timeOnPage, {
        active_ms: activeMs,
        reason,
        route: view.route,
        pathname: view.pathname,
        search: view.search,
    });
};

const installScrollAndVisibility = (): void => {
    let lastPercent = 0;

    // A fast scroll crosses several milestones before the debounce fires: one event, the deepest.
    const flushScroll = debounced(() => {
        const crossed = crossedMilestones(lastPercent, view.reached);

        if (crossed.length === 0) return;

        for (const milestone of crossed) view.reached.add(milestone);
        track(EVENTS.scrollDepth, {
            depth: crossed[crossed.length - 1],
            milestones: crossed.join(','),
            percent: Math.round(lastPercent),
        });
    }, SCROLL_DEBOUNCE_MS);

    listen<Event>(window, 'scroll', (event) => {
        const percent = scrollPercent(event.target);

        if (percent === null) return;
        lastPercent = percent;
        flushScroll();
    });

    let hiddenAt: number | null = null;
    listen<Event>(document, 'visibilitychange', () => {
        const now = performance.now();

        if (document.visibilityState === 'hidden') {
            // Close the active stretch first so time_on_page counts up to the moment of hiding.
            reportTimeOnPage('hidden');
            view.activeSince = null;
            hiddenAt = now;
            track(EVENTS.tabHidden);
        } else {
            view.activeSince = now;
            track(EVENTS.tabVisible, { hidden_ms: hiddenAt === null ? undefined : Math.round(now - hiddenAt) });
            hiddenAt = null;
        }
    });

    // Umami's tracker sends with a keepalive fetch, so these survive the page going away.
    listen<PageTransitionEvent>(window, 'pagehide', (event) => {
        reportTimeOnPage('pagehide');
        track(EVENTS.pageUnload, { persisted: event.persisted, session_ms: Math.round(performance.now()) });
    });
};

// ---- navigation ---------------------------------------------------------------

const afterPaint = (fn: () => void): void => {
    let done = false;

    const once = (): void => {
        if (done) return;
        done = true;
        fn();
    };

    requestAnimationFrame(() => requestAnimationFrame(once));
    // A hidden tab never paints; do not lose the event.
    window.setTimeout(once, 250);
};

const installNavigation = (): void => {
    let currentUrl = window.location.pathname + window.location.search;

    const navigated = (trigger: string): void => {
        const from = currentUrl;
        const to = window.location.pathname + window.location.search;

        if (from === to) return;
        const startedAt = performance.now();
        const fromRoute = view.route;
        reportTimeOnPage('route_change');
        currentUrl = to;
        navigationCount++;
        view = newRouteView();
        afterPaint(() =>
            track(EVENTS.routeChanged, {
                from,
                to,
                from_route: fromRoute,
                to_route: view.route,
                trigger,
                navigation_duration_ms: Math.round(performance.now() - startedAt),
            })
        );
    };

    for (const method of ['pushState', 'replaceState'] as const) {
        const original = history[method];
        history[method] = function (this: History, ...args: Parameters<History['pushState']>) {
            const result = original.apply(this, args);
            attempt(() => navigated(method === 'pushState' ? 'push' : 'replace'));

            return result;
        };
    }

    listen<PopStateEvent>(window, 'popstate', () => navigated('pop'));
};

// ---- errors ----------------------------------------------------------------------

const installErrors = (): void => {
    listen<ErrorEvent>(window, 'error', (event) => {
        const target = event.target;

        if (target instanceof Element) {
            // Resource failures (images, scripts, stylesheets) do not bubble; the capture phase sees them.
            const url = target.getAttribute('src') ?? target.getAttribute('href') ?? '';
            track(EVENTS.resourceError, { tag: target.tagName.toLowerCase(), url });

            return;
        }

        track(EVENTS.jsError, {
            ...describeError(event.error ?? event.message),
            message: event.message,
            source: event.filename,
            line: event.lineno,
            col: event.colno,
        });
    });

    listen<PromiseRejectionEvent>(window, 'unhandledrejection', (event) => {
        track(EVENTS.unhandledRejection, describeError(event.reason));
    });

    let reporting = false;
    const original = console.error;
    console.error = (...args: unknown[]): void => {
        if (!reporting) {
            reporting = true;

            try {
                const message = args
                    .map((arg) => (typeof arg === 'string' ? arg : describeError(arg).message))
                    .join(' ')
                    .slice(0, MAX_CONSOLE_ARGS_CHARS);

                track(EVENTS.consoleError, { message, args: args.length });
            } catch {
                // Reporting must not hide the original error.
            } finally {
                reporting = false;
            }
        }

        original.apply(console, args);
    };
};

// ---- API requests ----------------------------------------------------------------------

const requestUrl = (input: RequestInfo | URL): URL | null => {
    try {
        return new URL(input instanceof Request ? input.url : String(input), window.location.href);
    } catch {
        return null;
    }
};

/** The app's own `/api` calls, except the log shipper; never the analytics host. */
const isTrackedApiCall = (url: URL | null): url is URL =>
    url !== null &&
    url.origin === window.location.origin &&
    url.pathname.startsWith('/api/') &&
    url.pathname !== '/api/logs';

const bodySize = (body: BodyInit | null | undefined): number | undefined => {
    if (typeof body === 'string') return new TextEncoder().encode(body).length;

    if (body instanceof Blob) return body.size;

    if (body instanceof ArrayBuffer) return body.byteLength;

    if (body instanceof URLSearchParams) return new TextEncoder().encode(body.toString()).length;

    return undefined;
};

const errorMessage = (text: string): string => {
    try {
        const parsed = JSON.parse(text) as { message?: unknown; error?: unknown };

        return String(parsed.message ?? parsed.error ?? text);
    } catch {
        return text;
    }
};

const responseDetails = async (response: Response): Promise<Data> => {
    const declared = Number(response.headers.get('content-length'));
    const textual = /json|text/.test(response.headers.get('content-type') ?? '');

    if (response.ok && (declared > 0 || !textual)) return { response_size: declared > 0 ? declared : undefined };
    const text = await response.clone().text();

    return {
        response_size: declared > 0 ? declared : new TextEncoder().encode(text).length,
        error_message: response.ok ? undefined : errorMessage(text),
    };
};

const installApiRequests = (): void => {
    const original = window.fetch.bind(window);

    window.fetch = async (input, init) => {
        const url = requestUrl(input);

        if (!isTrackedApiCall(url)) return original(input, init);

        const startedAt = performance.now();

        const details: Data = {
            method: (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase(),
            path: normalisePath(url.pathname),
            url: url.pathname + url.search,
            request_size: bodySize(init?.body),
        };

        try {
            const response = await original(input, init);
            const duration = Math.round(performance.now() - startedAt);
            void responseDetails(response)
                .catch(() => ({}))
                .then((extra) =>
                    track(EVENTS.apiRequest, {
                        ...details,
                        status: response.status,
                        ok: response.ok,
                        duration_ms: duration,
                        ...extra,
                    })
                );

            return response;
        } catch (error) {
            track(EVENTS.apiRequest, {
                ...details,
                status: 0,
                ok: false,
                duration_ms: Math.round(performance.now() - startedAt),
                error_message: describeError(error).message,
            });
            throw error;
        }
    };
};

// ---- web vitals -------------------------------------------------------------------------

const installWebVitals = (): void => {
    void import('web-vitals').then(({ onCLS, onFCP, onINP, onLCP, onTTFB }) => {
        for (const observe of [onLCP, onCLS, onINP, onFCP, onTTFB]) {
            observe((metric) =>
                track(EVENTS.webVital, {
                    metric: metric.name,
                    value: metric.value,
                    rating: metric.rating,
                    delta: metric.delta,
                    navigation_type: metric.navigationType,
                })
            );
        }
    });
};

// ---- clipboard, keyboard, device -------------------------------------------------------------

const clipboardDetails = (event: ClipboardEvent, text: string): Data => {
    const target = targetElement(event);
    const field = isField(target) ? fieldDetails(target) : {};
    // Whatever is copied out of or pasted into a password field is the password.
    const secret = isField(target) && fieldValue(target) === PASSWORD_PLACEHOLDER;

    return { ...field, length: text.length, text: secret ? PASSWORD_PLACEHOLDER : text };
};

const installDeviceAndInput = (): void => {
    listen<ClipboardEvent>(document, 'copy', (event) =>
        track(EVENTS.copy, clipboardDetails(event, window.getSelection()?.toString() ?? ''))
    );
    listen<ClipboardEvent>(document, 'cut', (event) =>
        track(EVENTS.cut, clipboardDetails(event, window.getSelection()?.toString() ?? ''))
    );
    listen<ClipboardEvent>(document, 'paste', (event) =>
        track(EVENTS.paste, clipboardDetails(event, event.clipboardData?.getData('text') ?? ''))
    );

    listen<KeyboardEvent>(document, 'keydown', (event) => {
        const target = event.target;

        if (isField(target) && fieldValue(target) === PASSWORD_PLACEHOLDER) return;
        const combo = shortcutCombo(event);

        if (combo)
            track(EVENTS.keyboardShortcut, { combo, key: event.key, ...(isField(target) ? fieldDetails(target) : {}) });
    });

    listen<Event>(window, 'beforeprint', () => track(EVENTS.beforePrint));
    listen<Event>(window, 'online', () => track(EVENTS.online));
    listen<Event>(window, 'offline', () => track(EVENTS.offline));
    listen<Event>(window, 'appinstalled', () => track(EVENTS.pwaInstalled));

    let lastSize = `${window.innerWidth}x${window.innerHeight}`;

    const reportResize = debounced(() => {
        const from = lastSize;
        lastSize = `${window.innerWidth}x${window.innerHeight}`;
        track(EVENTS.windowResized, {
            from,
            to: lastSize,
            orientation: window.innerWidth >= window.innerHeight ? 'landscape' : 'portrait',
        });
    }, RESIZE_DEBOUNCE_MS);

    listen<Event>(window, 'resize', reportResize);
};

/** Starts every automatic capture. Call once, after the tracker has been asked to load. */
export const installAutoCapture = (): void => {
    if (installed) return;
    installed = true;
    view = newRouteView();
    setSuperProperties(buildSuperProperties);
    installClicks();
    installFields();
    installScrollAndVisibility();
    installNavigation();
    installErrors();
    installApiRequests();
    installWebVitals();
    installDeviceAndInput();
};
