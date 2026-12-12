import type { Material } from '@jewellery-catalogue/types';
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vite-plus/test';

import { getLowStockMaterials } from '../utils/lowStock';
import { installPreviewApi } from './installPreviewApi';

const ORIGIN = 'https://jewellery-catalogue.imapps.uk';
const REFRESH_URL = 'https://kivo.imapps.uk/refresh';

const decodeJwtPayload = (token: string): Record<string, unknown> =>
    JSON.parse(atob(token.split('.')[1])) as Record<string, unknown>;

describe('heatmap preview fetch shim', () => {
    const originalFetch = window.fetch;
    let realFetch: Mock<typeof fetch>;

    beforeEach(() => {
        realFetch = vi.fn<typeof fetch>(async () => new Response('real', { status: 200 }));
        installPreviewApi({ realFetch, origin: ORIGIN, refreshUrl: () => REFRESH_URL });
    });

    afterEach(() => {
        window.fetch = originalFetch;
    });

    it('answers the auth refresh with a token that decodes to a user with an id', async () => {
        const response = await window.fetch(REFRESH_URL, { method: 'POST', credentials: 'include' });
        const { accessToken } = (await response.json()) as { accessToken: string };
        const payload = decodeJwtPayload(accessToken);

        expect(response.status).toBe(200);
        expect(payload.id).toBe('68c6f0f5b97c946129015116');
        expect(payload.username).toBe('preview');
        expect(payload.exp).toBeGreaterThan(Date.now() / 1000 + 10 * 365 * 24 * 3600);
        expect(realFetch).not.toHaveBeenCalled();
    });

    it('refuses a write with a 404 and never reaches the real fetch', async () => {
        const response = await window.fetch(`${ORIGIN}/api/designs`, {
            method: 'POST',
            headers: { Authorization: 'Bearer x', 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: 'Sample' }),
        });

        expect(response.status).toBe(404);
        expect(realFetch).not.toHaveBeenCalled();
    });

    it.each([
        ['PUT', '/api/designs/abc'],
        ['PATCH', '/api/designs/abc'],
        ['DELETE', '/api/materials/abc'],
        ['POST', '/api/images'],
        ['POST', '/api/designs/abc/etsy-push'],
        ['POST', '/api/designs/abc/price-suggestion'],
        ['GET', '/api/etsy/oauth/start'],
        ['DELETE', '/api/etsy/connection'],
    ])('refuses %s %s', async (method, path) => {
        const response = await window.fetch(path, { method });

        expect(response.status).toBe(404);
        expect(realFetch).not.toHaveBeenCalled();
    });

    it('serves a fixture under the asked-for id for an unknown design', async () => {
        const response = await window.fetch('/api/designs/64b7f0f5b97c946129019999');
        const design = (await response.json()) as { id: string; name: string };

        expect(response.status).toBe(200);
        expect(design.id).toBe('64b7f0f5b97c946129019999');
        expect(design.name).toMatch(/^Sample /);
        expect(realFetch).not.toHaveBeenCalled();
    });

    it('serves the design list with a mix of Etsy-linked and unlinked designs', async () => {
        const designs = (await (await window.fetch('/api/designs')).json()) as Array<{ etsy?: unknown }>;

        expect(designs).toHaveLength(12);
        expect(designs.some((d) => d.etsy)).toBe(true);
        expect(designs.some((d) => !d.etsy)).toBe(true);
    });

    it('serves exactly one low-stock material among the materials', async () => {
        const materials = (await (await window.fetch('/api/materials')).json()) as Material[];

        expect(materials).toHaveLength(15);
        expect(getLowStockMaterials(materials).map((m) => m.name)).toEqual(['Sample gold wire 0.6mm']);
    });

    it('serves an image as an SVG', async () => {
        const response = await window.fetch('/api/image/abc123?token=x');

        expect(response.headers.get('Content-Type')).toBe('image/svg+xml');
        expect(await response.text()).toContain('<svg');
    });

    it('accepts log lines with a 204', async () => {
        const response = await window.fetch('/api/logs', { method: 'POST', body: '[]' });

        expect(response.status).toBe(204);
    });

    it('passes a request to another origin through unchanged', async () => {
        const init = { headers: { Accept: 'text/javascript' } };
        const response = await window.fetch('https://analytics.imapps.uk/pulse/p.js', init);

        expect(await response.text()).toBe('real');
        expect(realFetch).toHaveBeenCalledWith('https://analytics.imapps.uk/pulse/p.js', init);
    });

    it('passes a same-origin request outside /api through', async () => {
        await window.fetch('/config.json');

        expect(realFetch).toHaveBeenCalledWith('/config.json', undefined);
    });
});
