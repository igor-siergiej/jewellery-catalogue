import { expect, test } from './fixtures';
import { MOCK_TOKEN_GOAL_ACHIEVED } from './mocks/auth';
import { apiCleanupBoard, apiCreateGoal } from './utils/api-helpers';

const TOKEN = MOCK_TOKEN_GOAL_ACHIEVED;

test.use({ authToken: TOKEN });

test.describe.serial('Board goal achieved state', () => {
    test.afterEach(() => apiCleanupBoard(TOKEN));

    test('a goal past its target shows when it was achieved and sorts after active goals', async ({
        authenticatedPage: page,
    }) => {
        await apiCreateGoal(TOKEN, { title: 'Reach 300 sales', targetValue: 300, currentValue: 352, unit: 'sales' });
        await apiCreateGoal(TOKEN, { title: 'Add 50 listings', targetValue: 50, currentValue: 10 });

        await page.goto('/board');
        await page.waitForLoadState('networkidle');

        const achieved = page.getByRole('article', { name: 'Reach 300 sales', exact: true });

        await expect(achieved.getByText(/^Achieved /)).toBeVisible({ timeout: 10000 });
        await expect(achieved.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
        await expect(
            page.getByRole('article', { name: 'Add 50 listings', exact: true }).getByText(/^Achieved /)
        ).toHaveCount(0);

        const titles = await page
            .getByRole('article')
            .evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));

        expect(titles.indexOf('Add 50 listings')).toBeLessThan(titles.indexOf('Reach 300 sales'));
    });
});
