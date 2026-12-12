import { expect, test } from '@playwright/test';

// Umami's heatmap view frames the app from its own origin, where the app has no session. A stub page on
// another origin plays Umami; the app must show real screens from fixtures without reaching the API or auth.
const STUB_ORIGIN = 'http://umami-stub.test';
const STUB_URL = `${STUB_ORIGIN}/heatmap`;

const AUTH_ORIGIN = new URL(process.env.E2E_AUTH_SERVICE_URL || 'http://localhost:3008').origin;
const API_ORIGIN = new URL(process.env.E2E_API_SERVICE_URL || 'http://localhost:3001').origin;

// The stub is a public origin framing localhost, which Chrome's local network access check blocks. Umami in
// production frames a public app, so the check does not apply there.
test.use({ launchOptions: { args: ['--disable-features=LocalNetworkAccessChecks'] } });

const SCREENS = [
    { path: '/', heading: 'Stock', content: 'Sample pendant 1' },
    { path: '/designs', heading: 'Designs', content: 'Sample pendant 1' },
    { path: '/materials', heading: 'Materials', content: 'Sample silver wire 0.8mm' },
    { path: '/board', heading: 'Board', content: 'Sample task: photograph new pendants' },
];

test.describe('Heatmap preview in a cross-origin frame', () => {
    for (const { path, heading, content } of SCREENS) {
        test(`${path} renders its page from fixtures, not the login form`, async ({ page, baseURL }) => {
            const appUrl = `${new URL(baseURL!).origin}${path}`;
            const requests: URL[] = [];

            page.on('request', (request) => requests.push(new URL(request.url())));

            await page.route(`${STUB_ORIGIN}/**`, (route) =>
                route.fulfill({
                    contentType: 'text/html',
                    body: `<!doctype html><body style="margin:0"><iframe src="${appUrl}" title="preview" style="width:1280px;height:900px;border:0"></iframe></body>`,
                })
            );

            await page.goto(STUB_URL);

            const frame = page.frameLocator('iframe[title="preview"]');

            await expect(frame.getByRole('heading', { name: heading, exact: true })).toBeVisible();
            await expect(frame.getByText(content).first()).toBeVisible();
            await expect(frame.locator('input[type="password"]')).toHaveCount(0);

            const leaked = requests.filter(
                (url) => url.pathname.startsWith('/api/') || url.origin === AUTH_ORIGIN || url.origin === API_ORIGIN
            );

            expect(leaked.map((url) => url.href)).toEqual([]);
        });
    }
});
