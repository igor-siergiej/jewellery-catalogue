import { beforeEach, describe, expect, it, jest, mock } from 'bun:test';

import type { Design, UserSettings } from '@jewellery-catalogue/types';

import type { DesignRepository } from '../DesignRepository';
import type { UserSettingsRepository } from '../UserSettingsRepository';
import { UserSettingsService } from './index';

const mockSettingsRepo = {
    getByUserId: mock(),
    upsert: mock(),
};

const mockDesignRepo = {
    getById: mock(),
    getByIdAndUserId: mock(),
    getByUserId: mock(),
    findByMaterialId: mock(),
    insert: mock(),
    update: mock(),
    delete: mock(),
    getAll: mock(),
};

describe('UserSettingsService', () => {
    let service: UserSettingsService;

    beforeEach(() => {
        jest.clearAllMocks();
        service = new UserSettingsService(
            mockSettingsRepo as unknown as UserSettingsRepository,
            mockDesignRepo as unknown as DesignRepository
        );
    });

    describe('get', () => {
        it('returns default hourlyWage and profitMargin when no settings stored', async () => {
            mockSettingsRepo.getByUserId.mockResolvedValue(null);

            const result = await service.get('user-1');

            expect(result.hourlyWage).toBe(10);
            expect(result.profitMargin).toBe(15);
        });

        it('ignores the removed markupMultiplier and hourlyRate fields of an older stored document', async () => {
            mockSettingsRepo.getByUserId.mockResolvedValue({
                userId: 'user-1',
                hourlyWage: 12,
                profitMargin: 25,
                markupMultiplier: 3,
                hourlyRate: 5,
            });

            const result = await service.get('user-1');

            expect(result.hourlyWage).toBe(12);
            expect(result.profitMargin).toBe(25);
            expect(result).not.toHaveProperty('markupMultiplier');
            expect(result).not.toHaveProperty('hourlyRate');
        });
    });

    describe('get — etsy fields', () => {
        it('returns {description} template and empty taxonomy map defaults when no settings stored', async () => {
            mockSettingsRepo.getByUserId.mockResolvedValue(null);

            const result = await service.get('user-1');

            expect(result.etsyDescriptionTemplate).toBe('{description}');
            expect(result.etsyTaxonomyMap).toEqual({});
        });

        it('returns stored etsyDescriptionTemplate and etsyTaxonomyMap when present', async () => {
            mockSettingsRepo.getByUserId.mockResolvedValue({
                userId: 'user-1',
                hourlyWage: 10,
                profitMargin: 15,
                etsyDescriptionTemplate: '{description}\n\nMaterials: {materials}',
                etsyTaxonomyMap: { RING: 1234 },
            });

            const result = await service.get('user-1');

            expect(result.etsyDescriptionTemplate).toBe('{description}\n\nMaterials: {materials}');
            expect(result.etsyTaxonomyMap).toEqual({ RING: 1234 });
        });

        it('backfills defaults for a stored document that predates this migration (missing the new fields entirely)', async () => {
            mockSettingsRepo.getByUserId.mockResolvedValue({
                userId: 'user-1',
                hourlyWage: 10,
                profitMargin: 15,
                // no etsyDescriptionTemplate/etsyTaxonomyMap — simulates a
                // pre-sub-project-2 document that Mongo happily stored without the newer required fields
            } as any);

            const result = await service.get('user-1');

            expect(result.etsyDescriptionTemplate).toBe('{description}');
            expect(result.etsyTaxonomyMap).toEqual({});
            expect(result.hourlyWage).toBe(10);
            expect(result.profitMargin).toBe(15);
        });
    });

    describe('upsert — price suggestion fields', () => {
        it('persists the hourly wage and profit margin alongside the existing fields', async () => {
            const result = await service.upsert('user-1', {
                hourlyWage: 12,
                profitMargin: 20,
                etsyDescriptionTemplate: 'test template',
                etsyTaxonomyMap: { RING: 999 },
            });

            expect(result).toEqual({
                userId: 'user-1',
                hourlyWage: 12,
                profitMargin: 20,
                etsyDescriptionTemplate: 'test template',
                etsyTaxonomyMap: { RING: 999 },
            });
            expect(mockSettingsRepo.upsert).toHaveBeenCalledWith(result);
        });
    });

    describe('upsert — etsy fields', () => {
        it('persists etsyDescriptionTemplate and etsyTaxonomyMap alongside the existing fields', async () => {
            const result = await service.upsert('user-1', {
                hourlyWage: 12,
                profitMargin: 20,
                etsyDescriptionTemplate: 'Handmade: {description}',
                etsyTaxonomyMap: { EARRINGS: 5678 },
            });

            expect(result).toEqual({
                userId: 'user-1',
                hourlyWage: 12,
                profitMargin: 20,
                etsyDescriptionTemplate: 'Handmade: {description}',
                etsyTaxonomyMap: { EARRINGS: 5678 },
            });
            expect(mockSettingsRepo.upsert).toHaveBeenCalledWith(result);
        });
    });

    describe('make-to-order', () => {
        const form = {
            hourlyWage: 12,
            profitMargin: 20,
            etsyDescriptionTemplate: 't',
            etsyTaxonomyMap: {},
            etsyShippingProfileId: null,
        };

        it('is off until the seller turns it on', async () => {
            mockSettingsRepo.getByUserId.mockResolvedValue(null);

            expect((await service.get('user-1')).makeToOrder).toBe(false);
        });

        it('keeps the stored choice when the settings form saves without it', async () => {
            mockSettingsRepo.getByUserId.mockResolvedValue({ userId: 'user-1', makeToOrder: true });

            const result = await service.upsert('user-1', form);

            expect(result.makeToOrder).toBe(true);
            expect(mockSettingsRepo.upsert).toHaveBeenCalledWith(expect.objectContaining({ makeToOrder: true }));
        });

        it('stores the choice when it is sent', async () => {
            mockSettingsRepo.getByUserId.mockResolvedValue({ userId: 'user-1', makeToOrder: true });

            const result = await service.upsert('user-1', { ...form, makeToOrder: false });

            expect(result.makeToOrder).toBe(false);
        });
    });
    describe('recalculating prices keeps the selling price', () => {
        // Default settings: £10/hour wage, 15% margin. 1.5 hours of work is £15.
        const design = (overrides: Partial<Design> = {}): Design => ({
            id: 'design-1',
            userId: 'user-1',
            name: 'Ring',
            description: '',
            timeRequired: '01:30',
            materials: [],
            imageIds: [],
            diagramImageIds: [],
            makingNotes: '',
            sellingPrice: 6,
            suggestedPrice: 1,
            totalMaterialCosts: 2,
            dateAdded: new Date('2024-01-01'),
            totalQuantity: 0,
            variants: [
                {
                    id: 'v1',
                    optionIds: ['o1'],
                    name: 'Gold',
                    totalQuantity: 0,
                    totalMaterialCosts: 3,
                    sellingPrice: 8,
                },
            ],
            ...overrides,
        });

        beforeEach(() => {
            mockSettingsRepo.getByUserId.mockResolvedValue(null);
            mockDesignRepo.update.mockResolvedValue(undefined);
        });

        it('Update all design prices recomputes suggested prices and leaves selling prices alone', async () => {
            mockDesignRepo.getByUserId.mockResolvedValue([design()]);

            const result = await service.recalculatePrices('user-1');

            expect(result).toEqual({ updated: 1, total: 1 });
            expect(mockDesignRepo.update).toHaveBeenCalledWith(
                'design-1',
                expect.objectContaining({
                    sellingPrice: 6,
                    suggestedPrice: 19.55,
                    variants: [expect.objectContaining({ sellingPrice: 8, suggestedPrice: 20.7 })],
                })
            );
        });

        it("a material price change recomputes suggested prices for that user's designs only", async () => {
            mockDesignRepo.findByMaterialId.mockResolvedValue([design(), design({ id: 'design-2', userId: 'user-2' })]);

            const result = await service.recalculatePricesForMaterial('mat-1', 'user-1');

            expect(result).toEqual({ updated: 1, total: 1 });
            expect(mockDesignRepo.update).toHaveBeenCalledTimes(1);
            expect(mockDesignRepo.update).toHaveBeenCalledWith(
                'design-1',
                expect.objectContaining({ sellingPrice: 6, suggestedPrice: 19.55 })
            );
        });

        it('suggests no price for a design with no making time, and drops a stale suggestion, without touching its £6 selling price', async () => {
            mockDesignRepo.getByUserId.mockResolvedValue([
                design({
                    timeRequired: '00:00',
                    suggestedPrice: 2.3,
                    variants: [
                        {
                            id: 'v1',
                            optionIds: [],
                            name: 'V',
                            totalQuantity: 0,
                            totalMaterialCosts: 2,
                            sellingPrice: 8,
                            suggestedPrice: 2.3,
                        },
                    ],
                }),
            ]);

            await service.recalculatePrices('user-1');

            const saved = mockDesignRepo.update.mock.calls[0]![1] as Design;

            expect(saved.sellingPrice).toBe(6);
            expect('suggestedPrice' in saved).toBe(false);
            expect(saved.variants![0]!.sellingPrice).toBe(8);
            expect('suggestedPrice' in saved.variants![0]!).toBe(false);
        });
    });
});

describe('UserSettingsService — ignored Etsy listings', () => {
    // A real in-memory repository, so the tests assert what a caller can read back rather than which calls were made.
    const stored = new Map<string, UserSettings>();

    const memoryRepo: UserSettingsRepository = {
        getByUserId: async (userId) => stored.get(userId) ?? null,
        upsert: async (settings) => void stored.set(settings.userId, settings),
        addIgnoredEtsyListing: async (userId, listingId) => {
            const current = stored.get(userId) ?? ({ userId } as UserSettings);
            const ids = new Set(current.ignoredEtsyListingIds ?? []);
            ids.add(listingId);
            stored.set(userId, { ...current, ignoredEtsyListingIds: [...ids] });
        },
        removeIgnoredEtsyListing: async (userId, listingId) => {
            const current = stored.get(userId);

            if (!current) return;
            stored.set(userId, {
                ...current,
                ignoredEtsyListingIds: (current.ignoredEtsyListingIds ?? []).filter((id) => id !== listingId),
            });
        },
    };

    const service = new UserSettingsService(memoryRepo, mockDesignRepo as unknown as DesignRepository);

    const settingsForm = {
        hourlyWage: 12,
        profitMargin: 20,
        etsyDescriptionTemplate: '{description}',
        etsyTaxonomyMap: {},
        etsyShippingProfileId: null,
    };

    beforeEach(() => stored.clear());

    it('starts with nothing ignored', async () => {
        expect((await service.get('user-1')).ignoredEtsyListingIds).toEqual([]);
    });

    it('remembers an ignored listing once, however many times it is ignored', async () => {
        await service.ignoreEtsyListing('user-1', 101);
        await service.ignoreEtsyListing('user-1', 101);
        await service.ignoreEtsyListing('user-1', 202);

        expect((await service.get('user-1')).ignoredEtsyListingIds).toEqual([101, 202]);
    });

    it('stops ignoring a listing that is unignored', async () => {
        await service.ignoreEtsyListing('user-1', 101);
        await service.ignoreEtsyListing('user-1', 202);

        const settings = await service.unignoreEtsyListing('user-1', 101);

        expect(settings.ignoredEtsyListingIds).toEqual([202]);
        expect((await service.get('user-1')).ignoredEtsyListingIds).toEqual([202]);
    });

    it('keeps ignored listings per user', async () => {
        await service.ignoreEtsyListing('user-1', 101);

        expect((await service.get('user-2')).ignoredEtsyListingIds).toEqual([]);
    });

    it('keeps ignored listings when the settings form is saved', async () => {
        await service.ignoreEtsyListing('user-1', 101);

        await service.upsert('user-1', settingsForm);

        expect((await service.get('user-1')).ignoredEtsyListingIds).toEqual([101]);
    });

    it('keeps the saved settings when a listing is ignored', async () => {
        await service.upsert('user-1', settingsForm);

        await service.ignoreEtsyListing('user-1', 101);

        const settings = await service.get('user-1');
        expect(settings.hourlyWage).toBe(12);
        expect(settings.ignoredEtsyListingIds).toEqual([101]);
    });
});
