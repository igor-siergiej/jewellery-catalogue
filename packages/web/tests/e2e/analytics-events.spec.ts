import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { ANALYTICS_WEBSITE_ID, type CollectedHit, mockAnalytics } from './mocks/analytics';
import {
    MOCK_TOKEN_ANALYTICS_CAPTURE,
    MOCK_TOKEN_ANALYTICS_DESIGN_SAVE,
    MOCK_TOKEN_ANALYTICS_DESIGN_VIEWED,
    MOCK_TOKEN_ANALYTICS_ETSY_PUSH,
    MOCK_TOKEN_ANALYTICS_EVENTS,
    MOCK_TOKEN_ANALYTICS_FAVOURITE,
} from './mocks/auth';
import { addSharedMaterial, TEST_PNG } from './utils/add-design-form';
import { apiCreateBead, apiCreateDesign, apiSetUserSettings } from './utils/api-helpers';
import { mockDraftImageUpload, stripDesignImageUploads } from './utils/upload-mocks';

const POLL = { timeout: 15000 };

// Unique per run: a design left over from an earlier run would make the
// name ambiguous on the Designs page.
const uniqueName = (label: string) => `${label} ${Date.now().toString(36)}`;

const named = (hits: Array<CollectedHit>, name: string) => hits.filter((h) => h.payload.name === name);

const changedFieldsOf = (hit: CollectedHit | undefined): Array<string> =>
    String(hit?.payload.data?.changedFields ?? '')
        .split(',')
        .filter(Boolean);

/** What the tracker has received so far, so a failed assertion says what actually arrived. */
const describeHits = (hits: Array<CollectedHit>): string =>
    JSON.stringify({
        eventNames: hits.map((h) => h.payload.name ?? h.type),
        design_updated: named(hits, 'design_updated').map((h) => h.payload.data),
        design_update_failed: named(hits, 'design_update_failed').map((h) => h.payload.data),
        etsy_push_failed: named(hits, 'etsy_push_failed').map((h) => h.payload.data),
    });

/** Runs the assertions and, when they fail, appends what the tracker received to the error. */
const withHitsOnFailure = async (hits: Array<CollectedHit>, assertions: () => Promise<void>): Promise<void> => {
    try {
        await assertions();
    } catch (e) {
        const reason = e instanceof Error ? e.message : String(e);
        throw new Error(`${reason}\n\nAnalytics received so far: ${describeHits(hits)}`, { cause: e });
    }
};

const designCard = (page: Page, name: string) => page.getByRole('article', { name, exact: true });

// Not tagged @smoke: these flows need a signed-in app and seeded data, so they
// only run against the local stack. The post-deploy smoke covers the page view
// (tests/e2e/analytics.spec.ts).
// Each test has its own token: the fixture wipes the catalogue it is given, so
// tests sharing one would delete each other's data.
test.describe.serial('Given the analytics events', () => {
    test.describe('when the user searches', () => {
        test.use({ authToken: MOCK_TOKEN_ANALYTICS_EVENTS });

        test('search_performed reaches the tracker', async ({ authenticatedPage: page }) => {
            const hits = await mockAnalytics(page);

            await page.goto('/designs');
            await page.getByPlaceholder('Search designs...').fill('ring');

            await expect
                .poll(() => hits.find((h) => h.payload.name === 'search_performed')?.payload.data?.scope, POLL)
                .toBe('designs');

            const data = hits.find((h) => h.payload.name === 'search_performed')?.payload.data;
            expect(typeof data?.results).toBe('number');
        });
    });

    test.describe('when a design is opened', () => {
        test.use({ authToken: MOCK_TOKEN_ANALYTICS_DESIGN_VIEWED });

        test('design_viewed carries its id and source', async ({ authenticatedPage: page }) => {
            const name = uniqueName('Analytics Event Ring');
            const design = await apiCreateDesign(MOCK_TOKEN_ANALYTICS_DESIGN_VIEWED, { name });
            const hits = await mockAnalytics(page);

            await page.goto('/designs');
            await page.getByText(name).click();

            await expect
                .poll(() => hits.find((h) => h.payload.name === 'design_viewed')?.payload.data, POLL)
                .toMatchObject({ designId: design.id, source: 'designs' });
        });
    });

    test.describe('when a design is favourited', () => {
        test.use({ authToken: MOCK_TOKEN_ANALYTICS_FAVOURITE });

        test('favourite_added reaches the tracker', async ({ authenticatedPage: page }) => {
            const name = uniqueName('Analytics Favourite Ring');
            const design = await apiCreateDesign(MOCK_TOKEN_ANALYTICS_FAVOURITE, { name });
            const hits = await mockAnalytics(page);

            await page.goto('/designs');
            await designCard(page, name).getByRole('button', { name: 'Add to favourites' }).click();

            await expect
                .poll(() => hits.find((h) => h.payload.name === 'favourite_added')?.payload.data, POLL)
                .toMatchObject({ designId: design.id });
            expect(hits.every((h) => h.payload.website === ANALYTICS_WEBSITE_ID)).toBe(true);
        });
    });

    test.describe('when a design is created', () => {
        test.use({ authToken: MOCK_TOKEN_ANALYTICS_DESIGN_SAVE });

        test('design_created carries the name, the materials and the fields that were filled in', async ({
            authenticatedPage: page,
        }) => {
            const name = uniqueName('Analytics Created Studs');
            await apiSetUserSettings(MOCK_TOKEN_ANALYTICS_DESIGN_SAVE, { hourlyWage: 12, profitMargin: 20 });
            await apiCreateBead(MOCK_TOKEN_ANALYTICS_DESIGN_SAVE, {
                name: 'Silver Spacer',
                pricePerPack: 5,
                quantity: 100,
            });
            const hits = await mockAnalytics(page);
            await stripDesignImageUploads(page);
            await mockDraftImageUpload(page);

            await page.goto('/addDesign');
            await page.getByPlaceholder('Enter design name').fill(name);
            await page.getByLabel('Hours').fill('0');
            await page.getByLabel('Minutes').fill('30');
            await page.locator('form').getByRole('radio', { name: 'Earrings' }).click();
            await page.locator('input[type="file"]').first().setInputFiles(TEST_PNG('studs.png'));
            await addSharedMaterial(page, 'Silver Spacer', 10);
            await page.getByRole('button', { name: 'Create design' }).click();

            await expect(page).toHaveURL(/\/designs$/);
            await expect
                .poll(() => named(hits, 'design_created')[0]?.payload.data, POLL)
                .toMatchObject({
                    designName: name,
                    designType: 'EARRINGS',
                    materialNames: 'Silver Spacer',
                    materialCount: 1,
                });
            expect(changedFieldsOf(named(hits, 'design_created')[0])).toEqual(
                expect.arrayContaining(['name', 'designType', 'materials', 'sellingPrice'])
            );
        });
    });

    test.describe('when a design is edited', () => {
        test.use({ authToken: MOCK_TOKEN_ANALYTICS_DESIGN_SAVE });

        test('design_updated carries the new name and only the fields that changed, with old and new values', async ({
            authenticatedPage: page,
        }) => {
            const name = uniqueName('Analytics Edited Ring');
            const bead = await apiCreateBead(MOCK_TOKEN_ANALYTICS_DESIGN_SAVE, { name: 'Edit Bead' });

            const design = await apiCreateDesign(MOCK_TOKEN_ANALYTICS_DESIGN_SAVE, {
                name,
                sellingPrice: 12,
                materials: [{ ...bead, requiredQuantity: 1 }],
                designType: 'RING',
            });

            const hits = await mockAnalytics(page);

            await page.goto(`/designs/${design.id}`);
            await page.waitForLoadState('networkidle');
            await page.getByRole('button', { name: 'Edit design' }).click();
            const dialog = page.getByRole('dialog', { name: 'Edit design' });
            await expect(dialog).toBeVisible({ timeout: 10000 });
            await dialog.getByPlaceholder('Enter design name').fill(`${name} Gold`);

            // The section opens by itself when the design already has data in it, so only open it when it is shut.
            const moreOptions = dialog.getByRole('button', { name: 'More options' });

            if ((await moreOptions.getAttribute('aria-expanded')) !== 'true') await moreOptions.click();
            await dialog.getByRole('spinbutton', { name: 'Low stock threshold' }).fill('5');

            const saved = page.waitForResponse(
                (res) => res.url().includes(`/api/designs/${design.id}`) && res.request().method() === 'PATCH'
            );

            await page.getByRole('button', { name: 'Save changes' }).click();
            expect((await saved).ok()).toBe(true);

            await withHitsOnFailure(hits, async () => {
                await expect
                    .poll(() => named(hits, 'design_updated')[0]?.payload.data, POLL)
                    .toMatchObject({
                        designId: design.id,
                        designName: `${name} Gold`,
                        'changes.name.from': name,
                        'changes.name.to': `${name} Gold`,
                        'changes.lowStockThreshold.to': 5,
                    });
                const fields = changedFieldsOf(named(hits, 'design_updated')[0]);
                expect(fields).toEqual(expect.arrayContaining(['name', 'lowStockThreshold']));
                expect(fields).not.toContain('materials');
                expect(fields).not.toContain('designType');
            });
        });
    });

    test.describe('when sending a design to Etsy fails', () => {
        test.use({ authToken: MOCK_TOKEN_ANALYTICS_ETSY_PUSH });

        test('etsy_push_failed carries the design, the listing title and the error message', async ({
            authenticatedPage: page,
        }) => {
            const name = uniqueName('Analytics Etsy Studs');
            await apiSetUserSettings(MOCK_TOKEN_ANALYTICS_ETSY_PUSH, {
                etsyDescriptionTemplate: '{description}',
                etsyTaxonomyMap: { EARRINGS: 1234 },
            });

            const design = await apiCreateDesign(MOCK_TOKEN_ANALYTICS_ETSY_PUSH, {
                name,
                designType: 'EARRINGS',
                sellingPrice: 24,
                description: '<p>Purple studs.</p>',
            });

            const hits = await mockAnalytics(page);
            await page.route('**/api/etsy/connection', (route) =>
                route.fulfill({ json: { connected: true, shopName: 'Test Shop' } })
            );
            await page.route('**/api/designs/*/etsy-push', (route) =>
                route.fulfill({ status: 502, json: { message: 'Etsy is down' } })
            );

            const settingsLoaded = page.waitForResponse('**/api/user-settings');
            await page.goto(`/designs/${design.id}`);
            await settingsLoaded;
            await page.getByRole('button', { name: 'Send to Etsy' }).click();
            await page
                .getByRole('dialog', { name: 'Send to Etsy' })
                .getByRole('button', { name: 'Send to Etsy' })
                .click();

            await withHitsOnFailure(hits, async () => {
                await expect
                    .poll(() => named(hits, 'etsy_push_failed')[0]?.payload.data, POLL)
                    .toMatchObject({ designId: design.id, designName: name, listingTitle: name });
                expect(String(named(hits, 'etsy_push_failed')[0]?.payload.data?.errorMessage)).toContain('502');
                expect(named(hits, 'etsy_push_started')).toHaveLength(1);
            });
        });
    });
});

// Everything below is captured without the components asking (utils/analytics/autoCapture.ts).
test.describe('Given the automatic capture', () => {
    test.describe('when a visitor uses the sign-in page', () => {
        test('clicks, typed text and a password field reach the tracker, the password itself never does', async ({
            page,
        }) => {
            const hits = await mockAnalytics(page);
            const named = (name: string) => hits.filter((h) => h.payload.name === name).map((h) => h.payload.data);

            await page.goto('/');
            await page.locator('#username').fill('mari-the-maker');
            await page.locator('#password').fill('hunter2-secret');
            await page.locator('#password').press('Tab');
            await page.getByRole('button', { name: 'Create an account' }).click();

            await expect
                .poll(() => named('click').find((d) => d?.text === 'Create an account')?.tag, POLL)
                .toBe('button');
            await expect
                .poll(() => named('input_changed').find((d) => d?.field_name === 'username')?.value, POLL)
                .toBe('mari-the-maker');
            await expect
                .poll(() => named('input_changed').find((d) => d?.field_type === 'password')?.value, POLL)
                .toBe('[password]');
            expect(JSON.stringify(hits)).not.toContain('hunter2-secret');
        });
    });

    test.describe('when an API call fails', () => {
        test.use({ authToken: MOCK_TOKEN_ANALYTICS_CAPTURE });

        test('api_request carries its status and error message, and the session is identified', async ({
            authenticatedPage: page,
        }) => {
            const hits = await mockAnalytics(page);
            await page.route(/\/api\/materials(\?|$)/, (route) =>
                route.fulfill({
                    status: 500,
                    contentType: 'application/json',
                    body: JSON.stringify({ message: 'boom' }),
                })
            );

            await page.goto('/materials');

            await expect
                .poll(
                    () =>
                        hits.find((h) => h.payload.name === 'api_request' && h.payload.data?.path === '/api/materials')
                            ?.payload.data,
                    POLL
                )
                .toMatchObject({ method: 'GET', status: 500, ok: false, error_message: 'boom', route: '/materials' });
            await expect
                .poll(() => hits.find((h) => h.type === 'identify')?.payload.data, POLL)
                .toMatchObject({ username: 'testuser' });
        });
    });
});
