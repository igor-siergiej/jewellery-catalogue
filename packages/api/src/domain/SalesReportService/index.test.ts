import { beforeEach, describe, expect, it, mock } from 'bun:test';

import type { DesignRepository } from '../DesignRepository';
import type { SaleRepository } from '../SaleRepository';
import type { UserSettingsService } from '../UserSettingsService';
import { SalesReportService } from './index';

const mockSaleRepo = { getByUserIdSoldBetween: mock(), hasAnyForUser: mock() };
const mockDesignRepo = { getByUserId: mock() };
const mockUserSettingsService = { get: mock() };

describe('SalesReportService', () => {
    let service: SalesReportService;

    beforeEach(() => {
        for (const m of [
            ...Object.values(mockSaleRepo),
            ...Object.values(mockDesignRepo),
            ...Object.values(mockUserSettingsService),
        ]) {
            m.mockReset();
        }

        service = new SalesReportService(
            mockSaleRepo as unknown as SaleRepository,
            mockDesignRepo as unknown as DesignRepository,
            mockUserSettingsService as unknown as UserSettingsService
        );
        mockSaleRepo.getByUserIdSoldBetween.mockResolvedValue([]);
        mockSaleRepo.hasAnyForUser.mockResolvedValue(true);
        mockDesignRepo.getByUserId.mockResolvedValue([]);
        mockUserSettingsService.get.mockResolvedValue({ hourlyWage: 12, profitMargin: 15 });
    });

    it("queries the user's sales for the range and echoes the range back", async () => {
        const report = await service.getReport('user-1', { from: 100, to: 200 });

        expect(mockSaleRepo.getByUserIdSoldBetween).toHaveBeenCalledWith('user-1', 100, 200);
        expect(report).toMatchObject({ hasAnySales: true, from: 100, to: 200, designs: [] });
    });

    it('reports hasAnySales false for a user with no recorded sales', async () => {
        mockSaleRepo.hasAnyForUser.mockResolvedValue(false);

        const report = await service.getReport('user-1', { from: null, to: null });

        expect(report.hasAnySales).toBe(false);
    });

    it("charges Sun Spiral's 14 sales a time cost from the hourly wage", async () => {
        mockDesignRepo.getByUserId.mockResolvedValue([
            { id: 'sun-spiral', name: 'Sun Spiral', totalMaterialCosts: 4, timeRequired: '01:30' },
        ]);
        mockSaleRepo.getByUserIdSoldBetween.mockResolvedValue(
            Array.from({ length: 14 }, (_, i) => ({
                designId: 'sun-spiral',
                quantity: 1,
                price: 40,
                soldAt: Date.UTC(2026, 9, 1 + i),
            }))
        );

        const report = await service.getReport('user-1', { from: null, to: null });

        // 14 sales × 1.5h × £12/hour
        expect(report.designs).toHaveLength(1);
        expect(report.designs[0]).toMatchObject({ name: 'Sun Spiral', unitsSold: 14, labourCost: 252 });
        expect(report.totals.labourCost).toBe(252);
    });
});
