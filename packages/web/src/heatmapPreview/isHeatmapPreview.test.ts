import { describe, expect, it } from 'vite-plus/test';

import { isHeatmapPreview } from './isHeatmapPreview';

const frameWindow = (top: unknown): Window => {
    const win = { top } as unknown as Window;

    return Object.assign(win, { self: win });
};

describe('isHeatmapPreview', () => {
    it('is false for a top-level page', () => {
        const win = {} as Record<string, unknown>;
        win.self = win;
        win.top = win;

        expect(isHeatmapPreview(win as unknown as Window)).toBe(false);
    });

    it('is false in a frame on the same origin', () => {
        expect(isHeatmapPreview(frameWindow({ location: { href: 'https://same.example/' } }))).toBe(false);
    });

    it('is true in a frame on another origin, where reading the top location throws', () => {
        const crossOriginTop = {
            get location(): never {
                throw new DOMException('Blocked a frame from accessing a cross-origin frame.', 'SecurityError');
            },
        };

        expect(isHeatmapPreview(frameWindow(crossOriginTop))).toBe(true);
    });
});
