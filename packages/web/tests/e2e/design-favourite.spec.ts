import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { MOCK_TOKEN_DESIGN_FAVOURITE } from './mocks/auth';
import { apiCreateDesign, apiDeleteDesign } from './utils/api-helpers';

const TOKEN = MOCK_TOKEN_DESIGN_FAVOURITE;

test.use({ authToken: TOKEN });

function findDesignCard(page: Page, designName: string) {
    return page.getByRole('article', { name: designName, exact: true });
}

test.describe.serial('Design card favouriting', () => {
    test('toggling favourite persists across reload', async ({ authenticatedPage: page }) => {
        const design = await apiCreateDesign(TOKEN, { name: 'Favourite Me Design', sellingPrice: 12.0 });

        try {
            await page.goto('/designs');
            await page.waitForLoadState('networkidle');

            const card = findDesignCard(page, 'Favourite Me Design');
            await expect(card).toBeVisible({ timeout: 10000 });

            await card.locator('button[aria-label="Add to favourites"]').click();
            await expect(card.locator('button[aria-label="Remove from favourites"]')).toBeVisible({ timeout: 10000 });

            await page.reload();
            await page.waitForLoadState('networkidle');

            const reloadedCard = findDesignCard(page, 'Favourite Me Design');
            await expect(reloadedCard.locator('button[aria-label="Remove from favourites"]')).toBeVisible({
                timeout: 10000,
            });
        } finally {
            await apiDeleteDesign(TOKEN, design.id);
        }
    });

    test('favourited designs are sorted to the top of the list', async ({ authenticatedPage: page }) => {
        const names = ['Sort Alpha Design', 'Sort Beta Design', 'Sort Gamma Design'];
        const created = [];

        for (const name of names) {
            created.push(await apiCreateDesign(TOKEN, { name, sellingPrice: 7.5 }));
        }

        try {
            await page.goto('/designs');
            await page.waitForLoadState('networkidle');

            const titles = page.getByRole('article').getByRole('heading');
            await expect(titles).toHaveCount(names.length, { timeout: 10000 });

            const initialOrder = await titles.allTextContents();
            const lastName = initialOrder[initialOrder.length - 1];
            expect(initialOrder[0]).not.toBe(lastName);

            const lastCard = findDesignCard(page, lastName);
            await lastCard.locator('button[aria-label="Add to favourites"]').click();
            await expect(lastCard.locator('button[aria-label="Remove from favourites"]')).toBeVisible({
                timeout: 10000,
            });

            await expect(titles.first()).toHaveText(lastName);

            await page.reload();
            await page.waitForLoadState('networkidle');

            await expect(titles.first()).toHaveText(lastName, { timeout: 10000 });
        } finally {
            for (const design of created) {
                await apiDeleteDesign(TOKEN, design.id);
            }
        }
    });
});
