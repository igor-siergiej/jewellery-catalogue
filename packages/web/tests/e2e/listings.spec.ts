import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { MOCK_TOKEN_LISTINGS } from './mocks/auth';

const TOKEN = MOCK_TOKEN_LISTINGS;

test.use({ authToken: TOKEN });

const LISTINGS = [
    {
        listingId: 1,
        title: 'Silver Moon Pendant Necklace',
        price: 24.99,
        url: 'https://etsy.com/listing/1',
        state: 'active',
        imageUrl: null,
        linkedDesignId: null,
    },
    {
        listingId: 2,
        title: 'Gold Hoop Earrings',
        price: 18.5,
        url: 'https://etsy.com/listing/2',
        state: 'active',
        imageUrl: null,
        linkedDesignId: null,
    },
    {
        listingId: 3,
        title: 'Beaded Charm Bracelet',
        price: 12.0,
        url: 'https://etsy.com/listing/3',
        state: 'active',
        imageUrl: null,
        linkedDesignId: null,
    },
];

const SOLD_OUT_LISTING = {
    listingId: 4,
    title: 'Vintage Rose Brooch',
    price: 32.0,
    url: 'https://etsy.com/listing/4',
    state: 'sold_out',
    imageUrl: 'https://i.etsy.com/4-75x75.jpg',
    linkedDesignId: null,
};

async function mockConnectedListings(page: Page, extra: unknown[] = []) {
    await page.route('**/api/etsy/connection', (route) =>
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ connected: true }) })
    );
    await page.route('**/api/etsy/listings', (route) =>
        route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify([...LISTINGS, ...extra]),
        })
    );
}

test.describe('Etsy listings', () => {
    test('search filters listings by title, clearing restores full list', async ({ authenticatedPage: page }) => {
        await mockConnectedListings(page);

        await page.goto('/listings');
        await page.waitForLoadState('networkidle');

        for (const listing of LISTINGS) {
            await expect(page.getByText(listing.title)).toBeVisible({ timeout: 10000 });
        }

        await page.getByPlaceholder('Search listings...').fill('Hoop');

        await expect(page.getByText('Gold Hoop Earrings')).toBeVisible();
        await expect(page.getByText('Silver Moon Pendant Necklace')).not.toBeVisible();
        await expect(page.getByText('Beaded Charm Bracelet')).not.toBeVisible();

        await page.getByPlaceholder('Search listings...').fill('');

        for (const listing of LISTINGS) {
            await expect(page.getByText(listing.title)).toBeVisible({ timeout: 10000 });
        }
    });

    test('search with no matches shows empty state', async ({ authenticatedPage: page }) => {
        await mockConnectedListings(page);

        await page.goto('/listings');
        await page.waitForLoadState('networkidle');

        await page.getByPlaceholder('Search listings...').fill('nonexistent listing xyz');

        await expect(page.getByText('No matching listings', { exact: true })).toBeVisible({ timeout: 10000 });
    });

    test('an unlinked listing shows a "Not linked" tag and a Link button', async ({ authenticatedPage: page }) => {
        await mockConnectedListings(page);

        await page.goto('/listings');

        await expect(page.getByRole('heading', { level: 1, name: 'Etsy', exact: true })).toBeVisible();
        const row = page.getByRole('row', { name: /Gold Hoop Earrings/ });
        await expect(row.getByText('Not linked')).toBeVisible({ timeout: 10000 });
        await expect(row.getByRole('button', { name: 'Link', exact: true })).toBeVisible();
    });

    test('sold-out listing shows a "Sold out" tag and its image', async ({ authenticatedPage: page }) => {
        await mockConnectedListings(page, [SOLD_OUT_LISTING]);

        await page.goto('/listings');
        await page.waitForLoadState('networkidle');

        const soldOutRow = page.locator('tr').filter({ hasText: SOLD_OUT_LISTING.title });
        await expect(soldOutRow).toBeVisible({ timeout: 10000 });
        await expect(soldOutRow.getByText('Sold out')).toBeVisible();
        await expect(soldOutRow.locator('img')).toHaveAttribute('src', SOLD_OUT_LISTING.imageUrl);
        await expect(soldOutRow.getByRole('link', { name: 'View on Etsy' })).toHaveAttribute(
            'href',
            SOLD_OUT_LISTING.url
        );

        const activeRow = page.locator('tr').filter({ hasText: 'Silver Moon Pendant Necklace' });
        await expect(activeRow.getByText('Sold out')).not.toBeVisible();
    });
});

test.describe('Etsy listings that fail to load', () => {
    const failListings = async (page: Page, status: number, error: string) => {
        await page.route('**/api/etsy/connection', (route) =>
            route.fulfill({ json: { connected: true, shopName: 'Bead Shop' } })
        );
        await page.route('**/api/etsy/listings', (route) => route.fulfill({ status, json: { error } }));
    };

    test('a connection that needs re-authorising shows Reconnect Etsy instead of Try again', async ({
        authenticatedPage: page,
    }) => {
        await failListings(page, 409, 'Etsy connection is broken — reconnect required');
        let started = false;
        await page.route('**/api/etsy/oauth/start', (route) => {
            started = true;

            return route.fulfill({ json: { url: 'http://localhost:3000/settings' } });
        });

        await page.goto('/listings');

        await expect(page.getByText('reconnect required')).toBeVisible();
        await expect(page.getByText("Couldn't load your Etsy listings")).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
        await page.getByRole('button', { name: 'Reconnect Etsy' }).click();
        await expect.poll(() => started).toBe(true);
    });

    test('other failures keep the generic error with Try again', async ({ authenticatedPage: page }) => {
        await failListings(page, 502, 'Etsy getShopListingsByState failed: 503');

        await page.goto('/listings');

        await expect(page.getByText("Couldn't load your Etsy listings")).toBeVisible();
        await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Reconnect Etsy' })).toHaveCount(0);
    });
});

test.describe('Needs linking', () => {
    const SALE = {
        userId: 'u',
        receiptId: 1,
        quantity: 2,
        price: 15,
        soldAt: Date.UTC(2026, 9, 1),
        status: 'unmatched',
    };

    const mockUnmatchedSales = (page: Page, sales: unknown[]) =>
        page.route('**/api/etsy/sales/unmatched', (route) =>
            route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(sales) })
        );

    test('lists one row per listing with its sales, busiest first, and keeps the view design path for a missing option', async ({
        authenticatedPage: page,
    }) => {
        await mockConnectedListings(page);
        await mockUnmatchedSales(page, [
            { ...SALE, transactionId: 1, listingId: 9, title: 'Mystery Ring', designId: null, variantId: null },
            {
                ...SALE,
                transactionId: 2,
                listingId: 10,
                title: 'Opal Pendant',
                designId: 'design-42',
                variantId: null,
                variationLabel: 'Stone: Ruby',
            },
            {
                ...SALE,
                transactionId: 3,
                listingId: 9,
                title: 'Mystery Ring',
                price: 10,
                quantity: 1,
                soldAt: Date.UTC(2026, 9, 5),
                designId: null,
                variantId: null,
            },
        ]);

        await page.goto('/listings');

        const section = page.getByTestId('needs-linking');
        await expect(section.getByRole('heading', { name: 'Needs linking' })).toBeVisible();
        await expect(page.getByText('Unmatched Etsy sales')).toHaveCount(0);
        await expect(page.getByTestId('needs-linking-totals')).toHaveText('2 listings, 3 sales');

        const rows = section.getByRole('listitem');
        await expect(rows).toHaveCount(2);
        await expect(rows.nth(0)).toContainText('Mystery Ring');
        await expect(rows.nth(0)).toContainText('2 sales · £40.00 · last sale 5 Oct 2026');
        await expect(rows.nth(0).getByRole('button', { name: 'Link to another design' })).toBeVisible();
        await expect(rows.nth(0).getByRole('button', { name: 'Create design from listing' })).toHaveCount(0);

        await expect(rows.nth(1)).toContainText('Opal Pendant');
        await expect(rows.nth(1)).toContainText('Option not on the design: Stone: Ruby');
        await expect(rows.nth(1).getByRole('link', { name: /view design/i })).toHaveAttribute('href', /design-42/);
        await expect(rows.nth(1).getByRole('button', { name: 'Ignore' })).toHaveCount(0);
    });

    test('hides the section when every sale was matched', async ({ authenticatedPage: page }) => {
        await mockConnectedListings(page);
        await mockUnmatchedSales(page, []);

        await page.goto('/listings');

        await expect(page.getByText('Silver Moon Pendant Necklace').first()).toBeVisible();
        await expect(page.getByTestId('needs-linking')).toHaveCount(0);
    });
});
