import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { MOCK_TOKEN_ETSY_MOCK } from './mocks/auth';
import { apiCreateBead, apiCreateDesign, apiGetDesigns, apiSetUserSettings, apiUploadImage } from './utils/api-helpers';
import {
    ETSY_MOCK_URL,
    expireMockTokens,
    findMockShop,
    mockShopListings,
    setMockListingState,
} from './utils/etsy-mock';

const API_URL = process.env.E2E_API_SERVICE_URL || 'http://localhost:3001';

const TOKEN = MOCK_TOKEN_ETSY_MOCK;

test.use({ authToken: TOKEN });

// Reset the in-memory mock once before this file's spec, so parallel specs don't
// see each other's users/shops/tokens.
test.beforeAll(async () => {
    await fetch(`${ETSY_MOCK_URL}/__mock/reset`, { method: 'POST' });
});

test.describe.serial('Etsy integration against the mock', () => {
    const shopName = `E2E Shop ${Date.now()}`;

    test('connects through the OAuth consent page', async ({ authenticatedPage: page }) => {
        // Wipe any connection from a prior run before the page even loads —
        // the page's React Query cache keeps 'connected' state otherwise.
        const res = await fetch(`${API_URL}/api/etsy/connection`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${TOKEN}` },
        });

        if (!res.ok && res.status !== 404) throw new Error(`Failed to clear connection: ${res.status}`);

        await page.goto('/settings');
        await expect(page.getByRole('button', { name: 'Connect Etsy' })).toBeVisible({ timeout: 15000 });

        await page.getByRole('button', { name: 'Connect Etsy' }).click();
        await expect(page.getByRole('heading', { name: 'Mock Etsy' })).toBeVisible();
        await page.getByLabel('Shop name').fill(shopName);
        await page.getByLabel('Scenario').selectOption('established');
        await page.getByRole('button', { name: 'Allow access' }).click();

        await expect(page.getByText('Etsy connected successfully.')).toBeVisible({ timeout: 15000 });
        await expect(page.getByText(shopName)).toBeVisible();
    });

    test('shows the shop listings', async ({ authenticatedPage: page }) => {
        await page.goto('/listings');
        await expect(page.getByText('Silver Moon Pendant Necklace').first()).toBeVisible();
        await expect(page.getByText('Pearl Studs').first()).toBeVisible();
        await expect(page.getByText('Sold out').first()).toBeVisible();
    });

    // The sales feed is the only thing stood in for: it comes from the order sync, which only runs on a timer.
    // Listings, linking and ignoring all go through the real API, and linking through the mock Etsy.
    async function mockUnmatchedSales(page: Page, sales: Array<{ listingId: number; title: string }>) {
        await page.route('**/api/etsy/sales/unmatched', (route) =>
            route.fulfill({
                json: sales.map((sale, i) => ({
                    userId: 'u',
                    designId: null,
                    variantId: null,
                    receiptId: 9000 + i,
                    transactionId: 9000 + i,
                    quantity: 1,
                    price: 20,
                    soldAt: Date.UTC(2026, 11, 1 + i),
                    status: 'unmatched',
                    ...sale,
                })),
            })
        );
    }

    async function listingIdOf(title: string): Promise<number> {
        const { shopId } = await findMockShop(shopName);
        const listing = (await mockShopListings(shopId)).find((l) => l.title === title);

        if (!listing) throw new Error(`Mock shop has no listing titled ${title}`);

        return listing.listing_id;
    }

    test('links an unmatched listing to the suggested design', async ({ authenticatedPage: page }) => {
        const design = await apiCreateDesign(TOKEN, { name: 'Silver moon necklace' });
        const moonId = await listingIdOf('Silver Moon Pendant Necklace');
        const earringsId = await listingIdOf('Amethyst Drop Earrings');

        await mockUnmatchedSales(page, [
            { listingId: moonId, title: 'Silver Moon Pendant Necklace' },
            { listingId: moonId, title: 'Silver Moon Pendant Necklace' },
            { listingId: earringsId, title: 'Amethyst Drop Earrings' },
        ]);
        await page.goto('/listings');

        const panel = page.getByTestId('needs-linking');
        await expect(page.getByTestId('needs-linking-totals')).toHaveText('2 listings, 3 sales');

        const moonRow = panel.getByRole('listitem').filter({ hasText: 'Silver Moon Pendant Necklace' });
        await expect(moonRow).toContainText('Suggested design: Silver moon necklace');
        await expect(moonRow).toContainText('2 sales · £40.00');
        const earringsRow = panel.getByRole('listitem').filter({ hasText: 'Amethyst Drop Earrings' });
        await expect(earringsRow.getByRole('button', { name: 'Link to suggested design' })).toHaveCount(0);

        // A suggestion is only offered: nothing is linked until she confirms it.
        expect((await apiGetDesigns(TOKEN)).find((d) => d.id === design.id)?.etsy?.listingId).toBeUndefined();

        await moonRow.getByRole('button', { name: 'Link to suggested design' }).click();

        await expect(moonRow).toHaveCount(0);
        await expect(page.getByTestId('needs-linking-totals')).toHaveText('1 listing, 1 sale');
        expect((await apiGetDesigns(TOKEN)).find((d) => d.id === design.id)?.etsy?.listingId).toBe(moonId);
    });

    test('ignoring a listing hides it, and the Stock count, until it is unignored', async ({
        authenticatedPage: page,
    }) => {
        const braceletId = await listingIdOf('Rose Quartz Bead Bracelet');
        // The Stock side panel only renders once there is a ledger to sit beside.
        await apiCreateDesign(TOKEN, { name: 'Ignore Stock Design' });

        const stockCount = page.locator('section', {
            has: page.getByRole('heading', { name: 'Unlinked Etsy listings' }),
        });

        await page.goto('/home');
        const countBefore = Number(await stockCount.locator('span').first().innerText());

        await mockUnmatchedSales(page, [{ listingId: braceletId, title: 'Rose Quartz Bead Bracelet' }]);
        await page.goto('/listings');

        const row = page.getByTestId('needs-linking').getByRole('listitem').filter({ hasText: 'Rose Quartz Bead' });
        await row.getByRole('button', { name: 'Ignore' }).click();

        await expect(row).toHaveCount(0);
        await expect(page.getByTestId('needs-linking-totals')).toHaveText('0 listings, 0 sales');

        // Stored on the server, so it survives a reload and shows on the Stock page.
        await page.reload();
        await expect(row).toHaveCount(0);
        await page.goto('/home');
        await expect(stockCount.locator('span').first()).toHaveText(String(countBefore - 1));

        await page.goto('/listings');
        await page.getByRole('button', { name: 'Ignored (1)' }).click();
        await expect(row).toBeVisible();
        await row.getByRole('button', { name: 'Unignore' }).click();

        await expect(page.getByRole('button', { name: /^Ignored/ })).toHaveCount(0);
        await expect(row.getByRole('button', { name: 'Ignore' })).toBeVisible();
        await expect(page.getByTestId('needs-linking-totals')).toHaveText('1 listing, 1 sale');
        await page.goto('/home');
        await expect(stockCount.locator('span').first()).toHaveText(String(countBefore));
    });

    test('sends a design as a draft, then reflects it going live', async ({ authenticatedPage: page }) => {
        await apiSetUserSettings(TOKEN, {
            etsyDescriptionTemplate: '{description}',
            etsyTaxonomyMap: { EARRINGS: 1211 },
        });
        const bead = await apiCreateBead(TOKEN, { name: 'Amethyst Bead' });
        const imageId = await apiUploadImage(TOKEN);

        const design = await apiCreateDesign(TOKEN, {
            name: 'Mock Amethyst Studs',
            designType: 'EARRINGS',
            sellingPrice: 24,
            description: '<p>Purple studs.</p>',
            materials: [{ ...bead, requiredQuantity: 2 }],
            existingImageIds: JSON.stringify([imageId]),
        });

        const settingsLoaded = page.waitForResponse('**/api/user-settings');
        await page.goto(`/designs/${design.id}`);
        await settingsLoaded;
        await page.getByRole('button', { name: 'Send to Etsy' }).click();
        const dialog = page.getByRole('dialog', { name: 'Send to Etsy' });
        await dialog.getByRole('button', { name: 'Send to Etsy' }).click();
        await expect(dialog).toBeHidden({ timeout: 15000 });
        const etsyBlock = page.getByRole('region', { name: 'Etsy' });
        await expect(etsyBlock.getByText('Etsy draft')).toBeVisible();
        await expect(etsyBlock.getByRole('link', { name: 'View on Etsy' })).toBeVisible();

        const { shopId } = await findMockShop(shopName);
        const pushed = (await mockShopListings(shopId)).find((l) => l.title === 'Mock Amethyst Studs');
        expect(pushed).toMatchObject({ state: 'draft', price: { amount: 2400 } });

        await setMockListingState(pushed?.listing_id as number, 'active');
        await page.reload();
        await expect(etsyBlock.getByText('Listed', { exact: true })).toBeVisible();
        await expect(etsyBlock.getByRole('link', { name: 'View on Etsy' })).toBeVisible();
    });

    test('an expired connection asks to reconnect on the Etsy page', async ({ authenticatedPage: page }) => {
        await expireMockTokens((await findMockShop(shopName)).userId);

        await page.goto('/listings');

        await expect(page.getByText('reconnect required')).toBeVisible({ timeout: 15000 });
        await expect(page.getByText("Couldn't load your Etsy listings")).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);

        await page.getByRole('button', { name: 'Reconnect Etsy' }).click();
        await expect(page.getByRole('heading', { name: 'Mock Etsy' })).toBeVisible();
    });

    test('an expired connection asks to reconnect on the Stock page side cards and sales panel', async ({
        authenticatedPage: page,
    }) => {
        // The side cards only render once there is a ledger to sit beside.
        await apiCreateDesign(TOKEN, { name: 'Reconnect Stock Design' });
        await expireMockTokens((await findMockShop(shopName)).userId);

        await page.goto('/home');

        const prompts = page.getByRole('alert').filter({ hasText: 'reconnect required' });
        await expect(prompts).toHaveCount(2, { timeout: 15000 });
        await expect(page.getByRole('heading', { name: 'Unlinked Etsy listings' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Reconnect Etsy' })).toHaveCount(2);
    });
});
