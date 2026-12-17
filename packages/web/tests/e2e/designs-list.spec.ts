import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { MOCK_TOKEN_DESIGNS_LIST } from './mocks/auth';
import { apiCreateBead, apiCreateDesign, apiGetDesigns } from './utils/api-helpers';

const TOKEN = MOCK_TOKEN_DESIGNS_LIST;

test.use({ authToken: TOKEN });

const cardTitle = (page: Page, name: string) => page.getByRole('article', { name, exact: true });

test.describe.serial('Designs list', () => {
    test('fresh user sees the empty state', async ({ authenticatedPage: page }) => {
        await page.goto('/designs');
        await expect(page.getByText('No designs yet')).toBeVisible();
        await expect(page.getByRole('tab', { name: 'All 0' })).toBeVisible();
    });

    test('search filters designs by name and shows a no-match state', async ({ authenticatedPage: page }) => {
        await apiCreateDesign(TOKEN, { name: 'Amethyst Drops' });
        await apiCreateDesign(TOKEN, { name: 'Copper Cuff' });
        await page.goto('/designs');

        const search = page.getByPlaceholder('Search designs...');
        await search.fill('amethist');
        await expect(cardTitle(page, 'Amethyst Drops')).toBeVisible();
        await expect(cardTitle(page, 'Copper Cuff')).toHaveCount(0);

        await search.fill('zzzzzz');
        await expect(page.getByText('No matching designs')).toBeVisible();

        await search.fill('');
        await expect(cardTitle(page, 'Amethyst Drops')).toBeVisible();
        await expect(cardTitle(page, 'Copper Cuff')).toBeVisible();
    });

    test('type tabs filter designs and show per-type counts', async ({ authenticatedPage: page }) => {
        await apiCreateDesign(TOKEN, { name: 'Drop Earrings', designType: 'EARRINGS' });
        await apiCreateDesign(TOKEN, { name: 'Stud Earrings', designType: 'EARRINGS' });
        await apiCreateDesign(TOKEN, { name: 'Band Ring', designType: 'RING' });
        await page.goto('/designs');

        await expect(page.getByRole('tab', { name: 'All 3' })).toBeVisible();
        await page.getByRole('tab', { name: 'Rings 1' }).click();
        await expect(cardTitle(page, 'Band Ring')).toBeVisible();
        await expect(cardTitle(page, 'Drop Earrings')).toHaveCount(0);

        await page.getByRole('tab', { name: 'Earrings 2' }).click();
        await expect(cardTitle(page, 'Drop Earrings')).toBeVisible();
        await expect(cardTitle(page, 'Stud Earrings')).toBeVisible();
        await expect(cardTitle(page, 'Band Ring')).toHaveCount(0);

        await page.getByRole('tab', { name: 'Bracelets 0' }).click();
        await expect(page.getByText('No matching designs')).toBeVisible();
    });

    test('the price filter keeps only designs whose selling price differs from the suggestion', async ({
        authenticatedPage: page,
    }) => {
        await apiCreateDesign(TOKEN, { name: 'Drifted Ring', sellingPrice: 6, suggestedPrice: 19.55 });
        await apiCreateDesign(TOKEN, { name: 'On Suggestion Ring', sellingPrice: 10, suggestedPrice: 10 });
        await apiCreateDesign(TOKEN, { name: 'Never Suggested Ring', sellingPrice: 8 });
        await page.goto('/designs');

        const filter = page.getByRole('button', { name: /Price differs from suggestion/ });
        await expect(filter).toContainText('1');
        await filter.click();

        await expect(cardTitle(page, 'Drifted Ring')).toBeVisible();
        await expect(cardTitle(page, 'On Suggestion Ring')).toHaveCount(0);
        await expect(cardTitle(page, 'Never Suggested Ring')).toHaveCount(0);
        await expect(page).toHaveURL(/price=differs/);

        await filter.click();
        await expect(cardTitle(page, 'On Suggestion Ring')).toBeVisible();
    });

    test('cards show stock and how many can be made from material stock', async ({ authenticatedPage: page }) => {
        const bead = await apiCreateBead(TOKEN, { name: 'Card Bead', quantity: 25 });
        await apiCreateDesign(TOKEN, { name: 'Makeable', materials: [{ ...bead, requiredQuantity: 10 }] });
        await apiCreateDesign(TOKEN, { name: 'No Materials' });
        await page.goto('/designs');

        const makeable = cardTitle(page, 'Makeable');
        await expect(makeable).toContainText('0 in stock');
        await expect(makeable.getByTestId('can-make')).toHaveText('Can make 2');
        // A design with no materials has no limit, so no badge
        const noMaterials = cardTitle(page, 'No Materials');
        await expect(noMaterials.getByTestId('can-make')).toHaveCount(0);
    });

    test('cancelling delete keeps the design', async ({ authenticatedPage: page }) => {
        await apiCreateDesign(TOKEN, { name: 'Keep Me' });
        await page.goto('/designs');

        await page.getByRole('button', { name: 'More actions for Keep Me' }).click();
        await page.getByRole('menuitem', { name: 'Delete' }).click();
        const dialog = page.getByRole('alertdialog', { name: 'Delete "Keep Me"?' });
        await dialog.getByRole('button', { name: 'Cancel' }).click();

        await expect(dialog).toBeHidden();
        await expect(cardTitle(page, 'Keep Me')).toBeVisible();
        expect(await apiGetDesigns(TOKEN)).toHaveLength(1);
    });

    test('closing a dialog opened from the card menu leaves the page clickable', async ({
        authenticatedPage: page,
    }) => {
        await apiCreateDesign(TOKEN, { name: 'Menu Dialog Design' });
        await page.goto('/designs');

        const menu = page.getByRole('button', { name: 'More actions for Menu Dialog Design' });
        const bodyBlocksClicks = () => page.evaluate(() => document.body.style.pointerEvents === 'none');

        await menu.click();
        await page.getByRole('menuitem', { name: 'Manage inventory' }).click();
        const inventory = page.getByRole('dialog');
        await expect(inventory).toBeVisible();
        await inventory.getByRole('button', { name: 'Close' }).first().click();
        await expect(inventory).toBeHidden();
        expect(await bodyBlocksClicks()).toBe(false);

        await menu.click();
        await page.getByRole('menuitem', { name: 'Delete' }).click();
        const confirm = page.getByRole('alertdialog');
        await confirm.getByRole('button', { name: 'Cancel' }).click();
        await expect(confirm).toBeHidden();
        expect(await bodyBlocksClicks()).toBe(false);

        await page.getByRole('link', { name: 'Shopping list' }).click();
        await expect(page).toHaveURL(/\/shopping-list$/);
    });

    test('card icon buttons are 32px but keep a 44px tap area on a phone', async ({ authenticatedPage: page }) => {
        await apiCreateDesign(TOKEN, { name: 'Tap Area Design' });
        await page.setViewportSize({ width: 412, height: 915 });
        await page.goto('/designs');

        for (const label of ['Add to favourites', 'More actions for Tap Area Design']) {
            const button = page.getByRole('button', { name: label });
            const box = (await button.boundingBox())!;
            expect(box.width).toBeLessThanOrEqual(32);

            const hits = await button.evaluate((el) => {
                const { left, top, width, height } = el.getBoundingClientRect();
                const inset = 5;

                return [
                    [left - inset, top - inset],
                    [left + width + inset, top - inset],
                    [left - inset, top + height + inset],
                    [left + width + inset, top + height + inset],
                ].map(([x, y]) => el.contains(document.elementFromPoint(x, y)));
            });

            expect({ label, hits }).toEqual({ label, hits: [true, true, true, true] });
        }
    });

    test('clicking a card opens the design', async ({ authenticatedPage: page }) => {
        const design = await apiCreateDesign(TOKEN, { name: 'Open Me' });
        await page.goto('/designs');

        await cardTitle(page, 'Open Me').click();
        await expect(page).toHaveURL(`/designs/${design.id}`);
        await expect(page.getByRole('heading', { level: 1, name: 'Open Me' })).toBeVisible();
    });

    test('the Etsy filter comes from the URL and survives reload', async ({ authenticatedPage: page }) => {
        const listed = await apiCreateDesign(TOKEN, { name: 'Linked One' });
        await apiCreateDesign(TOKEN, { name: 'Unlinked One' });

        const res = await fetch(
            `${process.env.E2E_API_SERVICE_URL || 'http://localhost:3001'}/api/designs/${listed.id}`,
            {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN}` },
                body: JSON.stringify({ etsy: { listingId: 99, state: 'active', lastPushedAt: null } }),
            }
        );

        expect(res.ok).toBe(true);

        await page.goto('/designs?etsy=none');
        await expect(cardTitle(page, 'Unlinked One')).toBeVisible();
        await expect(cardTitle(page, 'Linked One')).toHaveCount(0);
        await expect(page.getByRole('combobox', { name: 'Etsy status' })).toHaveText('Not on Etsy');

        await page.reload();
        await expect(cardTitle(page, 'Unlinked One')).toBeVisible();
        await expect(cardTitle(page, 'Linked One')).toHaveCount(0);
        await expect(page.getByRole('combobox', { name: 'Etsy status' })).toHaveText('Not on Etsy');
    });

    test('the shopping list link opens the shopping list', async ({ authenticatedPage: page }) => {
        await page.goto('/designs');
        await page.getByRole('link', { name: 'Shopping list' }).click();
        await expect(page).toHaveURL(/\/shopping-list$/);
    });
});
