import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { identify, loadTracker, setSuperProperties, startReplay, stopReplay, track } from './index';

// Mock the config module so analytics can resolve getConfig().
const configState = vi.hoisted(() => ({
    value: {} as { analytics?: { host?: string; websiteId?: string; enabled?: boolean } } | null,
}));

vi.mock('../loadConfig', () => ({
    getConfig: () => {
        if (!configState.value) throw new Error('Configuration not loaded.');

        return configState.value;
    },
}));

const RING = { designId: 'd1', designName: 'Silver ring' };

describe('analytics', () => {
    beforeEach(() => {
        configState.value = {};
        delete window.umami;
        document.head.innerHTML = '';
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('is a no-op when analytics config is missing', () => {
        configState.value = {};
        expect(() => track('favourite_added', RING)).not.toThrow();
        expect(document.querySelector('script[data-website-id]')).toBeNull();
    });

    it('is a no-op when analytics.enabled is false', () => {
        configState.value = {
            analytics: { host: 'https://jewellery-catalogue.imapps.uk/pulse', websiteId: 'abc', enabled: false },
        };
        track('sw_update_available');
        expect(document.querySelector('script[data-website-id]')).toBeNull();
    });

    it('rejects non-http(s) hosts without injecting the script', () => {
        configState.value = {
            analytics: { host: 'javascript:alert(1)', websiteId: 'abc' },
        };
        track('sw_update_available');
        expect(document.querySelector('script[data-website-id]')).toBeNull();
    });

    // Must run before any other test injects: the injected flag is module state.
    it('loads the tracker without claiming window.umami, so the real tracker can install itself', () => {
        configState.value = {
            analytics: { host: 'https://jewellery-catalogue.imapps.uk/pulse/', websiteId: 'site-1' },
        };

        loadTracker();

        const script = document.querySelector<HTMLScriptElement>('script[data-website-id="site-1"]');
        expect(script?.src).toBe('https://jewellery-catalogue.imapps.uk/pulse/p.js');
        expect(window.umami).toBeUndefined();

        // Umami's tracker only defines its API when window.umami is unset.
        const sent: Array<[string, unknown]> = [];
        window.umami ??= { track: (e, d) => sent.push([e, d]), identify: vi.fn() };
        script?.dispatchEvent(new Event('load'));

        track('favourite_added', RING);
        expect(sent).toEqual([['favourite_added', RING]]);

        // The heatmap recorder follows the tracker, never before it: it needs the tracker's session.
        const recorder = document.querySelector<HTMLScriptElement>('script[src$="/recorder.js"]');
        expect(recorder?.src).toBe('https://jewellery-catalogue.imapps.uk/pulse/recorder.js');
        expect(recorder?.dataset.websiteId).toBe('site-1');
    });

    it('forwards events to the loaded tracker', () => {
        configState.value = {
            analytics: { host: 'https://jewellery-catalogue.imapps.uk/pulse', websiteId: 'site-1' },
        };
        const calls: Array<[string, unknown]> = [];
        window.umami = { track: (e, d) => calls.push([e, d]), identify: vi.fn() };

        track('favourite_added', RING);
        track('sw_update_available');

        expect(calls).toEqual([
            ['favourite_added', RING],
            ['sw_update_available', undefined],
        ]);
    });

    it('identify() forwards to window.umami.identify', () => {
        configState.value = {
            analytics: { host: 'https://jewellery-catalogue.imapps.uk/pulse', websiteId: 'site-1' },
        };
        const identifyMock = vi.fn();
        window.umami = { track: vi.fn(), identify: identifyMock };

        identify('user-123');
        expect(identifyMock).toHaveBeenCalledWith('user-123');
    });

    it('startReplay/stopReplay are no-ops when the tracker lacks the methods', () => {
        configState.value = {
            analytics: { host: 'https://jewellery-catalogue.imapps.uk/pulse', websiteId: 'site-1' },
        };
        window.umami = { track: vi.fn(), identify: vi.fn() };
        expect(() => startReplay()).not.toThrow();
        expect(() => stopReplay()).not.toThrow();
    });
});

describe('analytics payloads', () => {
    beforeEach(() => {
        configState.value = {
            analytics: { host: 'https://jewellery-catalogue.imapps.uk/pulse', websiteId: 'site-1' },
        };
    });

    afterEach(() => {
        setSuperProperties(() => ({}));
        delete window.umami;
    });

    it('sends typed text, flattens nested data and lets the event win over super-properties', () => {
        const calls: Array<[string, unknown]> = [];
        window.umami = { track: (e, d) => calls.push([e, d]), identify: vi.fn() };
        setSuperProperties(() => ({ route: '/designs/:id', connection: { rtt: 50 }, pathname: '/designs/1' }));

        track('input_changed', { value: 'Silver hoop', route: '/override', nested: { n: 1 }, skip: undefined });

        expect(calls).toEqual([
            [
                'input_changed',
                {
                    value: 'Silver hoop',
                    route: '/override',
                    'nested.n': 1,
                    'connection.rtt': 50,
                    pathname: '/designs/1',
                },
            ],
        ]);
    });

    it('keeps every key of a large event and cuts the super-properties when the cap is hit', () => {
        const calls: Array<[string, Record<string, unknown>]> = [];
        window.umami = { track: (e, d) => calls.push([e, d as Record<string, unknown>]), identify: vi.fn() };
        const superProps = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`super${i}`, i]));
        setSuperProperties(() => ({ ...superProps, clash: 'super' }));
        const own = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`own${i}`, i]));

        track('input_changed', { ...own, clash: 'event' });

        const sent = calls[0][1];
        expect(Object.keys(sent)).toHaveLength(50);
        for (const key of Object.keys(own)) expect(sent[key]).toBe(own[key]);
        expect(sent.clash).toBe('event');
        expect(sent.super0).toBe(0);
        expect(sent.super29).toBeUndefined();
    });

    it('identify() sends the profile alongside the id', () => {
        const identifyMock = vi.fn();
        window.umami = { track: vi.fn(), identify: identifyMock };

        identify('user-123', { email: 'mari@example.com', name: 'Mari' });

        expect(identifyMock).toHaveBeenCalledWith('user-123', { email: 'mari@example.com', name: 'Mari' });
    });

    it('starts session replay once the tracker is there, and only once', () => {
        const start = vi.fn();
        window.umami = { track: vi.fn(), identify: vi.fn(), startSessionReplay: start };

        startReplay();
        startReplay();

        expect(start).toHaveBeenCalledOnce();
    });
});

describe('analytics pending events', () => {
    beforeEach(() => {
        configState.value = {};
        delete window.umami;
        document.head.innerHTML = '';
    });

    afterEach(() => {
        document.head.innerHTML = '';
    });

    it('holds an event fired before the tracker loads and sends it once it has', async () => {
        // Fresh module: the injected flags are module state and the suite above already injected.
        // A static import cannot work here — vi.resetModules() needs a new module instance.
        vi.resetModules();
        const fresh = await import('./index');
        configState.value = {
            analytics: { host: 'https://jewellery-catalogue.imapps.uk/pulse', websiteId: 'site-1' },
        };

        const sent: Array<[string, unknown]> = [];

        fresh.track('favourite_added', RING);
        expect(sent).toEqual([]);

        const script = document.querySelector<HTMLScriptElement>('script[data-website-id="site-1"]');
        window.umami = { track: (e, d) => sent.push([e, d]), identify: vi.fn() };
        script?.dispatchEvent(new Event('load'));

        expect(sent).toEqual([['favourite_added', RING]]);
    });

    it('holds the identity until the tracker has loaded, then sends it before the events', async () => {
        vi.resetModules();
        const fresh = await import('./index');
        configState.value = {
            analytics: { host: 'https://jewellery-catalogue.imapps.uk/pulse', websiteId: 'site-1' },
        };
        const sent: Array<[string, ...unknown[]]> = [];

        fresh.track('sw_update_available');
        fresh.identify('user-1', { name: 'Mari' });
        fresh.identify('user-2', { name: 'Other' });

        const script = document.querySelector<HTMLScriptElement>('script[data-website-id="site-1"]');
        window.umami = {
            track: (e) => sent.push([e]),
            identify: (id, d) => sent.push(['identify', id, d]),
        };
        script?.dispatchEvent(new Event('load'));

        expect(sent).toEqual([['identify', 'user-2', { name: 'Other' }], ['sw_update_available']]);
    });

    it('keeps up to 200 events held for a slow tracker and drops the rest', async () => {
        vi.resetModules();
        const fresh = await import('./index');
        configState.value = {
            analytics: { host: 'https://jewellery-catalogue.imapps.uk/pulse', websiteId: 'site-1' },
        };
        const sent: unknown[] = [];

        for (let i = 0; i < 230; i++) fresh.track('favourite_added', { designId: `d${i}`, designName: 'Ring' });

        const script = document.querySelector<HTMLScriptElement>('script[data-website-id="site-1"]');
        window.umami = { track: (_e, d) => sent.push(d?.designId), identify: vi.fn() };
        script?.dispatchEvent(new Event('load'));

        expect(sent).toHaveLength(200);
        expect(sent[199]).toBe('d199');
    });
});

describe('analytics opt-out', () => {
    afterEach(() => {
        localStorage.clear();
        document.head.innerHTML = '';
    });

    it('skips the heatmap recorder when the visitor opted out via umami.disabled', async () => {
        // Fresh module: the injected flags are module state and the suite above already injected.
        // A static import cannot work here — vi.resetModules() needs a new module instance.
        vi.resetModules();
        const fresh = await import('./index');
        configState.value = {
            analytics: { host: 'https://jewellery-catalogue.imapps.uk/pulse', websiteId: 'site-1' },
        };
        localStorage.setItem('umami.disabled', '1');

        fresh.loadTracker();
        document.querySelector('script[src$="/p.js"]')?.dispatchEvent(new Event('load'));

        expect(document.querySelector('script[src$="/recorder.js"]')).toBeNull();
    });

    it('does not start session replay when the visitor opted out via umami.disabled', async () => {
        vi.resetModules();
        const fresh = await import('./index');
        configState.value = {
            analytics: { host: 'https://jewellery-catalogue.imapps.uk/pulse', websiteId: 'site-1' },
        };
        localStorage.setItem('umami.disabled', '1');
        const start = vi.fn();

        fresh.loadTracker();
        window.umami = { track: vi.fn(), identify: vi.fn(), startSessionReplay: start };
        document.querySelector('script[src$="/p.js"]')?.dispatchEvent(new Event('load'));
        fresh.startReplay();

        expect(start).not.toHaveBeenCalled();
    });
});
