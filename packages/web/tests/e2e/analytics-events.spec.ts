import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { ANALYTICS_WEBSITE_ID, mockAnalytics } from './mocks/analytics';
import {
    MOCK_TOKEN_ANALYTICS_CAPTURE,
    MOCK_TOKEN_ANALYTICS_DESIGN_VIEWED,
    MOCK_TOKEN_ANALYTICS_EVENTS,
    MOCK_TOKEN_ANALYTICS_FAVOURITE,
} from './mocks/auth';
import { apiCreateDesign } from './utils/api-helpers';

const POLL = { timeout: 15000 };

// Unique per run: a design left over from an earlier run would make the
// name ambiguous on the Designs page.
const uniqueName = (label: string) => `${label} ${Date.now().toString(36)}`;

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
