import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { MOCK_TOKEN_PRODUCTION_PLAN } from './mocks/auth';
import { apiCleanup, apiCreateBead, apiCreateDesign } from './utils/api-helpers';

const TOKEN = MOCK_TOKEN_PRODUCTION_PLAN;

test.use({ authToken: TOKEN });

function findDesignCard(page: Page, designName: string) {
    return page.getByRole('article', { name: designName, exact: true });
}

test.describe.serial('What can I make?', () => {
    test.beforeEach(async () => {
        await apiCleanup(TOKEN);
    });

    test.afterAll(async () => {
        await apiCleanup(TOKEN);
    });

    test('shows how many can be made', async ({ authenticatedPage: page }) => {
        // 50 beads in stock, 20 per piece: can make 2.
        const bead = await apiCreateBead(TOKEN, { name: 'Plan Bead', quantity: 50, packs: 1, pricePerPack: 5 });

        const design = await apiCreateDesign(TOKEN, {
            name: 'Plan Bracelet',
            materials: [{ ...bead, requiredQuantity: 20 }],
        });

        await page.goto('/designs');
        await expect(findDesignCard(page, 'Plan Bracelet').getByTestId('can-make')).toHaveText('Can make 2');

        await page.goto(`/designs/${design.id}`);
        await expect(page.getByTestId('can-make')).toHaveText('Can make 2');
    });
});
