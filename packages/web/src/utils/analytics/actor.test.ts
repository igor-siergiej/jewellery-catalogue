import { afterEach, describe, expect, it } from 'vite-plus/test';

import { getActor } from './actor';

const setUrl = (search: string): void => window.history.replaceState({}, '', `/${search}`);

describe('getActor', () => {
    afterEach(() => {
        localStorage.clear();
        setUrl('');
        Object.defineProperty(navigator, 'webdriver', { value: false, configurable: true });
    });

    it('is human for an ordinary browser', () => {
        expect(getActor()).toBe('human');
    });

    it('is claude when the browser is automated', () => {
        Object.defineProperty(navigator, 'webdriver', { value: true, configurable: true });

        expect(getActor()).toBe('claude');
    });

    it('remembers ?actor= for later page loads, normalised', () => {
        setUrl('?actor=%20Claude-Smoke%20');

        expect(getActor()).toBe('claude-smoke');

        setUrl('');

        expect(getActor()).toBe('claude-smoke');
    });

    it('lets an explicit actor win over automation detection', () => {
        Object.defineProperty(navigator, 'webdriver', { value: true, configurable: true });
        setUrl('?actor=mari');

        expect(getActor()).toBe('mari');
    });
});
