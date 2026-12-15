import { readFile } from 'node:fs/promises';

import { expect, test } from './fixtures';
import { MOCK_TOKEN_SHOPPING_LIST } from './mocks/auth';
import { apiCreateBead, apiCreateDesign } from './utils/api-helpers';

const TOKEN = MOCK_TOKEN_SHOPPING_LIST;

test.use({ authToken: TOKEN });

// One 50-bead pack at £5 in stock.
const seedBead = (overrides: Parameters<typeof apiCreateBead>[1] = {}) =>
    apiCreateBead(TOKEN, {
        name: 'Shared Bead',
        brand: 'BeadCo',
        purchaseUrl: 'http://example.com/shared-bead',
        quantity: 50,
        packs: 1,
        pricePerPack: 5,
        ...overrides,
    });

test.describe.serial('Shopping list', () => {
    test('is empty until a material is added', async ({ authenticatedPage: page }) => {
        await seedBead();
        await page.goto('/shopping-list');

        await expect(page.getByText('Nothing on the list yet')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Add material', exact: true })).toBeDisabled();
    });

    test('lists the materials added, costs the packs and removes them', async ({ authenticatedPage: page }) => {
        await seedBead();
        await page.goto('/shopping-list');

        await page.getByRole('combobox', { name: 'Material', exact: true }).selectOption({ label: 'Shared Bead' });
        await page.getByRole('button', { name: 'Add material', exact: true }).click();

        const result = page.getByTestId('shopping-list-result');
        const line = result.getByRole('row', { name: /Shared Bead/ });
        await expect(result.getByText('Estimated cost £5.00')).toBeVisible();
        await expect(line.getByRole('cell').nth(1)).toHaveText('50 pcs');
        await expect(line.getByRole('cell').nth(2)).toHaveText('50 pcs');
        await expect(line.getByRole('link', { name: 'Shared Bead' })).toHaveAttribute(
            'href',
            'http://example.com/shared-bead'
        );
        // Already on the list, so it can't be picked again.
        await expect(page.getByRole('combobox', { name: 'Material', exact: true })).toBeDisabled();

        await line.getByRole('spinbutton', { name: 'Packs of Shared Bead' }).fill('3');
        await expect(result.getByText('Estimated cost £15.00')).toBeVisible();

        // The list is kept across a reload.
        await page.reload();
        await expect(result.getByRole('spinbutton', { name: 'Packs of Shared Bead' })).toHaveValue('3');

        await result.getByRole('button', { name: 'Remove Shared Bead' }).click();
        await expect(page.getByText('Nothing on the list yet')).toBeVisible();
    });

    test('materials ticked under Running low on the stock page land on the list', async ({
        authenticatedPage: page,
    }) => {
        await apiCreateDesign(TOKEN, { name: 'Shopping Design' });
        await seedBead({ name: 'Critical Bead', lowStockThreshold: 3 });
        await seedBead({ name: 'Fine Bead', packs: 5, quantity: 250, lowStockThreshold: 3 });
        await page.goto('/home');

        const panel = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Running low' }) });
        await expect(panel.getByRole('checkbox', { name: 'Fine Bead' })).toHaveCount(0);
        await panel.getByRole('checkbox', { name: 'Critical Bead' }).check();
        await expect(panel.getByRole('link', { name: 'Shopping list (1)' })).toBeVisible();

        await panel.getByRole('link', { name: 'Shopping list (1)' }).click();
        await expect(page).toHaveURL('/shopping-list');
        await expect(
            page.getByTestId('shopping-list-result').getByRole('row', { name: /Critical Bead/ })
        ).toBeVisible();

        await page.goBack();
        await panel.getByRole('checkbox', { name: 'Critical Bead' }).uncheck();
        await panel.getByRole('link', { name: 'Shopping list' }).click();
        await expect(page.getByText('Nothing on the list yet')).toBeVisible();
    });

    test('adds every material that is running low in one go', async ({ authenticatedPage: page }) => {
        await seedBead({ name: 'Low Bead One', lowStockThreshold: 3 });
        await seedBead({ name: 'Low Bead Two', lowStockThreshold: 3 });
        await seedBead({ name: 'Fine Bead', packs: 5, quantity: 250, lowStockThreshold: 3 });
        await page.goto('/shopping-list');

        await page.getByRole('button', { name: 'Add all running low (2)' }).click();

        const result = page.getByTestId('shopping-list-result');
        await expect(result.getByRole('row', { name: /Low Bead One/ })).toBeVisible();
        await expect(result.getByRole('row', { name: /Low Bead Two/ })).toBeVisible();
        await expect(result.getByRole('row', { name: /Fine Bead/ })).toHaveCount(0);
        await expect(page.getByRole('button', { name: /Add all running low/ })).toHaveCount(0);
    });

    test('the list can be copied and downloaded', async ({ authenticatedPage: page, context }) => {
        await context.grantPermissions(['clipboard-read', 'clipboard-write']);
        await seedBead();
        await page.goto('/shopping-list');
        await page.getByRole('combobox', { name: 'Material', exact: true }).selectOption({ label: 'Shared Bead' });
        await page.getByRole('button', { name: 'Add material', exact: true }).click();

        const result = page.getByTestId('shopping-list-result');
        await result.getByRole('spinbutton', { name: 'Packs of Shared Bead' }).fill('2');
        await result.getByRole('button', { name: 'Copy' }).click();
        await expect(result.getByRole('button', { name: 'Copied' })).toBeVisible();
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
            'Shared Bead (BeadCo): 2 pack(s) of 50 pcs, £10.00 - http://example.com/shared-bead\nTotal: £10.00'
        );

        const downloadPromise = page.waitForEvent('download');
        await result.getByRole('button', { name: 'Download CSV' }).click();
        const download = await downloadPromise;
        expect(download.suggestedFilename()).toBe('shopping-list.csv');
        const csv = await readFile((await download.path()) as string, 'utf8');
        const [header, row] = csv.split('\n');
        expect(header).toBe(
            '"Material","Brand","Unit","In stock","Pack size","Packs to buy","Price per pack","Cost","Purchase URL"'
        );
        expect(row).toBe('"Shared Bead","BeadCo","pcs","50","50","2","5","10","http://example.com/shared-bead"');
    });
});
