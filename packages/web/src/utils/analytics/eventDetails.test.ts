import { describe, expect, it } from 'vite-plus/test';

import { crossedMilestones, describeElement, describeError, shortcutCombo } from './eventDetails';

describe('describeError stack', () => {
    it('keeps the first five frames and drops the message line', () => {
        const stack = ['Error: boom', ...Array.from({ length: 8 }, (_, i) => `    at fn${i} (app.js:${i}:1)`)].join(
            '\n'
        );

        expect(describeError(Object.assign(new Error('boom'), { stack })).stack).toBe(
            [
                'at fn0 (app.js:0:1)',
                'at fn1 (app.js:1:1)',
                'at fn2 (app.js:2:1)',
                'at fn3 (app.js:3:1)',
                'at fn4 (app.js:4:1)',
            ].join('\n')
        );
    });
});

describe('describeError', () => {
    it('reads an Error, a string and a plain object', () => {
        expect(describeError(new TypeError('bad')).message).toBe('bad');
        expect(describeError(new TypeError('bad')).name).toBe('TypeError');
        expect(describeError('nope')).toEqual({ message: 'nope', name: 'string' });
        expect(describeError({ code: 7 })).toEqual({ message: '{"code":7}', name: 'object' });
    });
});

describe('crossedMilestones', () => {
    it('reports every milestone a fast scroll passed, once', () => {
        const reached = new Set<number>();

        expect(crossedMilestones(60, reached)).toEqual([25, 50]);
        expect(crossedMilestones(60, new Set([25, 50]))).toEqual([]);
        expect(crossedMilestones(100, new Set([25, 50]))).toEqual([75, 100]);
        expect(crossedMilestones(10, reached)).toEqual([]);
    });
});

describe('shortcutCombo', () => {
    const key = (init: Partial<KeyboardEvent> & { key: string }) => ({
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        shiftKey: false,
        ...init,
    });

    it('names modifier shortcuts', () => {
        expect(shortcutCombo(key({ key: 'k', ctrlKey: true }))).toBe('Ctrl+K');
        expect(shortcutCombo(key({ key: 'p', metaKey: true, shiftKey: true }))).toBe('Meta+Shift+P');
        expect(shortcutCombo(key({ key: 'ArrowLeft', altKey: true }))).toBe('Alt+ArrowLeft');
    });

    it('ignores plain typing, capitals, lone modifiers and AltGr characters', () => {
        expect(shortcutCombo(key({ key: 'a' }))).toBeNull();
        expect(shortcutCombo(key({ key: 'A', shiftKey: true }))).toBeNull();
        expect(shortcutCombo(key({ key: 'Control', ctrlKey: true }))).toBeNull();
        expect(shortcutCombo(key({ key: '@', ctrlKey: true, altKey: true }))).toBeNull();
    });
});

describe('describeElement', () => {
    it('describes the button around a clicked icon, with its visible text and test id', () => {
        document.body.innerHTML =
            '<div id="root"><button data-testid="save" aria-label="Save design" name="save"><svg id="icon"></svg>Save  design</button></div>';

        expect(describeElement(document.getElementById('icon') as unknown as Element)).toEqual({
            tag: 'button',
            role: '',
            'aria-label': 'Save design',
            text: 'Save design',
            id: '',
            name: 'save',
            'data-testid': 'save',
            href: '',
            selector: '#root > button',
        });
    });

    it('never reads the text of a form control', () => {
        document.body.innerHTML = '<input id="pw" type="password" value="hunter2">';

        expect(describeElement(document.getElementById('pw')!).text).toBe('');
    });
});
