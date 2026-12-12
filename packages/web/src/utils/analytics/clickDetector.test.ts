import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { createRageDetector, shouldReact, watchForDeadClick } from './clickDetector';

describe('createRageDetector', () => {
    it('fires on the third click on the same element within 700 ms, once per burst', () => {
        const detect = createRageDetector();
        const target = {};

        expect([0, 200, 400, 600].map((at) => detect(target, at))).toEqual([false, false, true, false]);
    });

    it('does not fire when the clicks are too slow or hit different elements', () => {
        const detect = createRageDetector();
        const a = {};
        const b = {};

        expect([0, 400, 800].map((at) => detect(a, at))).toEqual([false, false, false]);
        expect([5000, 5100, 5200].map((at, i) => detect(i === 1 ? b : a, at))).toEqual([false, false, false]);
    });
});

describe('shouldReact', () => {
    it('picks buttons and links, and ignores plain text, disabled buttons and new-tab links', () => {
        document.body.innerHTML = `
            <button id="go"><span id="inner">Go</span></button>
            <button id="off" disabled>Off</button>
            <a id="ext" href="https://example.com" target="_blank">Out</a>
            <p id="text">Words</p>`;
        const $ = (id: string) => document.getElementById(id)!;

        expect(shouldReact($('inner'))).toBe($('go'));
        expect(shouldReact($('off'))).toBeNull();
        expect(shouldReact($('ext'))).toBeNull();
        expect(shouldReact($('text'))).toBeNull();
    });
});

describe('watchForDeadClick', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        document.body.innerHTML = '<div id="box"></div>';
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('reports a click that changes nothing within a second', async () => {
        const onDead = vi.fn();
        watchForDeadClick(onDead, () => false);

        await vi.advanceTimersByTimeAsync(1000);

        expect(onDead).toHaveBeenCalledOnce();
    });

    it('stays quiet when the page changed, or the route did', async () => {
        const changed = vi.fn();
        watchForDeadClick(changed, () => false);
        document.getElementById('box')!.textContent = 'opened';
        const navigated = vi.fn();
        watchForDeadClick(navigated, () => true);

        await vi.advanceTimersByTimeAsync(1000);

        expect(changed).not.toHaveBeenCalled();
        expect(navigated).not.toHaveBeenCalled();
    });
});
