import { expect, test } from './fixtures';
import { MOCK_TOKEN_ETSY_MOCK } from './mocks/auth';
import { apiCreateBead, apiCreateDesign, apiSetUserSettings, apiUploadImage } from './utils/api-helpers';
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
