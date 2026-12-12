/**
 * Makes the app render real screens inside Umami's heatmap frame, where it has no session: the auth
 * refresh is a third-party cookie request that never succeeds, so every route would show the login
 * page. A `window.fetch` shim answers the refresh with a decodable unsigned token and serves each
 * read-only `GET /api/*` from `fixtures.ts`. Writes, Etsy OAuth, AI calls and any other `/api/*` path get a
 * 404, so the preview can never reach the real API or change data. Requests to other origins and
 * non-API paths (`/config.json`, assets) pass through unchanged. See docs/analytics.md.
 */
import { getAuthConfig } from '../utils/authConfig';
import {
    PREVIEW_USER_ID,
    PREVIEW_USERNAME,
    previewDesign,
    previewDesigns,
    previewEtsyConnection,
    previewEtsyListings,
    previewEtsyShippingProfiles,
    previewEtsyTaxonomy,
    previewGoals,
    previewMaterial,
    previewMaterials,
    previewProducible,
    previewSalesReport,
    previewShoppingList,
    previewTasks,
    previewUnmatchedSales,
    previewUserSettings,
} from './fixtures';
import { PREVIEW_IMAGE_SVG } from './previewImage';

const PREVIEW_CATALOGUE_ID = `${PREVIEW_USER_ID.slice(0, -1)}7`;

const base64 = (value: object | string): string => btoa(typeof value === 'string' ? value : JSON.stringify(value));

/** An unsigned JWT the app decodes into a user (same shape as `makeMockToken` in the e2e mocks). */
const makePreviewToken = (): string =>
    [
        base64({ alg: 'HS256', typ: 'JWT' }),
        base64({
            username: PREVIEW_USERNAME,
            id: PREVIEW_USER_ID,
            catalogueId: PREVIEW_CATALOGUE_ID,
            exp: 9999999999,
            iat: 1700000000,
        }),
        base64('preview-signature'),
    ].join('.');

const json = (body: unknown, status = 200): Response =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const notAvailable = (): Response => json({ message: 'Not available in the heatmap preview' }, 404);

const DESIGN_PATH = /^\/api\/designs\/([^/]+)(\/etsy-status)?$/;
const MATERIAL_PATH = /^\/api\/materials\/([^/]+)$/;
const IMAGE_PATH = /^\/api\/images?\//;

const FIXED_GETS: Record<string, unknown> = {
    '/api/designs': previewDesigns,
    '/api/designs/producible': previewProducible,
    '/api/materials': previewMaterials,
    '/api/drafts': [],
    '/api/goals': previewGoals,
    '/api/tasks': previewTasks,
    '/api/user-settings': previewUserSettings,
    '/api/sales/report': previewSalesReport,
    '/api/etsy/connection': previewEtsyConnection,
    '/api/etsy/listings': previewEtsyListings,
    '/api/etsy/sales/unmatched': previewUnmatchedSales,
    '/api/etsy/taxonomy': previewEtsyTaxonomy,
    '/api/etsy/shipping-profiles': previewEtsyShippingProfiles,
};

const getResponse = (pathname: string): Response => {
    if (IMAGE_PATH.test(pathname)) {
        return new Response(PREVIEW_IMAGE_SVG, { headers: { 'Content-Type': 'image/svg+xml' } });
    }

    if (pathname in FIXED_GETS) return json(FIXED_GETS[pathname]);

    const design = DESIGN_PATH.exec(pathname);

    if (design) return json(previewDesign(decodeURIComponent(design[1])));

    const material = MATERIAL_PATH.exec(pathname);

    return material ? json(previewMaterial(decodeURIComponent(material[1]))) : notAvailable();
};

// Building a shopping list is a read: a POST that only computes from the catalogue.
const postResponse = (pathname: string): Response => {
    if (pathname === '/api/logs') return new Response(null, { status: 204 });

    return pathname === '/api/shopping-list' ? json(previewShoppingList) : notAvailable();
};

const requestOf = (input: RequestInfo | URL, init: RequestInit | undefined, origin: string) => {
    const url = new URL(input instanceof Request ? input.url : String(input), origin);
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();

    return { url, method };
};

/** The auth service's refresh URL, once the runtime config has loaded; null before. */
const configuredRefreshUrl = (): string | null => {
    try {
        const { authUrl, endpoints } = getAuthConfig();

        return `${authUrl}${endpoints?.refresh ?? '/refresh'}`;
    } catch {
        return null;
    }
};

interface PreviewApiOptions {
    /** The fetch to pass other origins and non-API requests to. */
    realFetch?: typeof fetch;
    origin?: string;
    refreshUrl?: () => string | null;
}

/** Replaces `window.fetch` with the preview shim and returns it. */
export const installPreviewApi = ({
    realFetch = window.fetch.bind(window),
    origin = window.location.origin,
    refreshUrl = configuredRefreshUrl,
}: PreviewApiOptions = {}): typeof fetch => {
    const previewFetch: typeof fetch = async (input, init) => {
        const { url, method } = requestOf(input, init, origin);

        if (url.href === refreshUrl()) return json({ accessToken: makePreviewToken() });

        if (url.origin !== origin || !url.pathname.startsWith('/api/')) return realFetch(input, init);

        if (method === 'GET') return getResponse(url.pathname);

        return method === 'POST' ? postResponse(url.pathname) : notAvailable();
    };

    window.fetch = previewFetch;

    return previewFetch;
};
