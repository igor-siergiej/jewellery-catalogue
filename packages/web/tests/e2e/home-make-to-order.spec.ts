import { expect, test } from './fixtures';
import { MOCK_TOKEN_HOME_MAKE_TO_ORDER } from './mocks/auth';
import { SALES_REPORT } from './mocks/salesReport';
import { apiCreateBead, apiCreateDesign, apiSetUserSettings } from './utils/api-helpers';
import { expectNoHorizontalScroll } from './utils/visual-helpers';

const TOKEN = MOCK_TOKEN_HOME_MAKE_TO_ORDER;

test.use({ authToken: TOKEN });

test.describe.serial('Home when the seller makes pieces to order', () => {
    test('the Settings switch is off by default and turning it on changes the Stock page', async ({
        authenticatedPage: page,
    }) => {
        await apiCreateDesign(TOKEN, { name: 'Switch Design', lowStockThreshold: 2 });

        await page.goto('/home');
        await expect(page.getByRole('table')).toBeVisible();
        await expect(page.getByRole('heading', { name: 'Materials running low' })).toHaveCount(0);

        await page.goto('/settings');
        const toggle = page.getByRole('checkbox', { name: 'I make pieces to order' });
        await expect(toggle).not.toBeChecked();
        // The switch saves to the server and only then shows as checked, so `check()` would see no change yet.
        await toggle.click();
        await expect(toggle).toBeChecked();

        await page.goto('/home');
        await expect(page.getByRole('heading', { name: 'Materials running low' })).toBeVisible();
        await expect(page.getByRole('table')).toHaveCount(0);
        await expect(page.getByText('Switch Design')).toHaveCount(0);
    });

    test('a material below its threshold is listed with its numbers and the designs that use it', async ({
        authenticatedPage: page,
    }) => {
        await apiSetUserSettings(TOKEN, { makeToOrder: true });
        const bead = await apiCreateBead(TOKEN, { name: 'Listed Bead', quantity: 50, packs: 1, lowStockThreshold: 3 });
        await apiCreateBead(TOKEN, { name: 'Plenty Bead', quantity: 50, packs: 5, lowStockThreshold: 3 });
        await apiCreateDesign(TOKEN, {
            name: 'Beaded Ring',
            materials: [{ ...bead, requiredQuantity: 10 }],
        });
        await page.goto('/home');

        const list = page.getByRole('list', { name: 'Materials running low' });
        const row = list.getByRole('listitem').filter({ hasText: 'Listed Bead' });
        await expect(row).toContainText('50 pcs (1 pack)');
        await expect(row).toContainText('3 packs');
        await expect(row.getByRole('link', { name: 'Beaded Ring' })).toBeVisible();
        await expect(list.getByText('Plenty Bead')).toHaveCount(0);
        await expect(page.getByRole('heading', { name: 'Unlinked Etsy listings' })).toHaveCount(0);
        await expect(page.getByRole('heading', { name: 'Not on Etsy yet' })).toHaveCount(0);
    });

    test('ticking a low material puts it on the shopping list, and Add all adds the rest', async ({
        authenticatedPage: page,
    }) => {
        await apiSetUserSettings(TOKEN, { makeToOrder: true });
        await apiCreateBead(TOKEN, { name: 'Listed Bead', quantity: 50, packs: 1, lowStockThreshold: 3 });
        await apiCreateBead(TOKEN, { name: 'Second Bead', quantity: 10, packs: 1, lowStockThreshold: 2 });
        await page.goto('/home');

        const list = page.getByRole('list', { name: 'Materials running low' });
        await expect(list.getByRole('checkbox', { name: 'Listed Bead' })).toBeVisible();

        await list.getByRole('checkbox', { name: 'Listed Bead' }).check();
        await expect(page.getByRole('link', { name: 'Shopping list (1)' })).toBeVisible();

        await page.getByRole('button', { name: 'Add all to shopping list' }).click();
        await expect(page.getByRole('link', { name: 'Shopping list (2)' })).toBeVisible();
        await expect(list.getByRole('checkbox', { name: 'Second Bead' })).toBeChecked();

        await page.getByRole('link', { name: 'Shopping list (2)' }).click();
        await expect(page).toHaveURL('/shopping-list');
        const result = page.getByTestId('shopping-list-result');
        await expect(result.getByRole('row', { name: /Listed Bead/ })).toBeVisible();
        await expect(result.getByRole('row', { name: /Second Bead/ })).toBeVisible();
    });

    test('works on a phone without horizontal scroll', async ({ authenticatedPage: page }) => {
        await apiSetUserSettings(TOKEN, { makeToOrder: true });
        await apiCreateBead(TOKEN, { name: 'Listed Bead', quantity: 50, packs: 1, lowStockThreshold: 3 });
        await page.setViewportSize({ width: 360, height: 800 });
        await page.goto('/home');

        await expect(page.getByRole('checkbox', { name: 'Listed Bead' })).toBeVisible();
        await expect(page.getByText('Left:').first()).toBeVisible();
        await expectNoHorizontalScroll(page);
    });

    test('the sales panel stays', async ({ authenticatedPage: page }) => {
        await apiSetUserSettings(TOKEN, { makeToOrder: true });
        await page.route('**/api/etsy/connection', (route) =>
            route.fulfill({ json: { connected: true, shopName: 'Test Shop' } })
        );
        await page.route('**/api/sales/report**', (route) =>
            route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(SALES_REPORT) })
        );
        await page.goto('/home');

        await expect(page.getByTestId('sales-dashboard')).toBeVisible();
        await expect(page.getByRole('link', { name: 'Add design' })).toHaveCount(0);
    });

    test('says all materials are stocked when none is below its threshold', async ({ authenticatedPage: page }) => {
        await apiSetUserSettings(TOKEN, { makeToOrder: true });
        await page.route('**/api/materials', (route) =>
            route.request().method() === 'GET' ? route.fulfill({ json: [] }) : route.fallback()
        );
        await page.goto('/home');

        await expect(page.getByText('All materials stocked', { exact: true }).first()).toBeVisible();
        await expect(page.getByRole('button', { name: 'Add all to shopping list' })).toHaveCount(0);
    });
});
