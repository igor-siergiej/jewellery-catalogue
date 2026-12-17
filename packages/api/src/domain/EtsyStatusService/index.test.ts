import { beforeEach, describe, expect, it, mock } from 'bun:test';

import type { Design } from '@jewellery-catalogue/types';

import type { DesignRepository } from '../DesignRepository';
import type { EtsyClient } from '../EtsyClient';
import type { EtsyConnectionService } from '../EtsyConnectionService';
import { EtsyStatusService } from './index';

const mockDesignRepo = { getByIdAndUserId: mock(), getByUserId: mock(), update: mock() };
const mockEtsyClient = { getListing: mock(), getShopListingsByState: mock() };
const mockEtsyConnectionService = { getValidAccessToken: mock(), getShopId: mock(), withAccessToken: mock() };

function makeDesign(overrides: Partial<Design> = {}): Design {
    return {
        id: 'design-1',
        userId: 'user-1',
        name: 'Silver Ring',
        description: 'A lovely ring.',
        timeRequired: '01:00',
        materials: [],
        imageIds: [],
        diagramImageIds: [],
        makingNotes: '',
        sellingPrice: 25,
        totalMaterialCosts: 10,
        dateAdded: new Date(),
        totalQuantity: 2,
        ...overrides,
    };
}

describe('EtsyStatusService', () => {
    let service: EtsyStatusService;

    beforeEach(() => {
        for (const m of [
            ...Object.values(mockDesignRepo),
            ...Object.values(mockEtsyClient),
            ...Object.values(mockEtsyConnectionService),
        ]) {
            m.mockClear();
        }

        service = new EtsyStatusService(
            mockDesignRepo as unknown as DesignRepository,
            mockEtsyClient as unknown as EtsyClient,
            mockEtsyConnectionService as unknown as EtsyConnectionService
        );

        mockEtsyConnectionService.getValidAccessToken.mockResolvedValue('at-token');
        mockEtsyConnectionService.getShopId.mockResolvedValue(47408839);
        mockEtsyConnectionService.withAccessToken.mockImplementation((_userId, run) => run('at-token'));
    });

    describe('refreshStatus', () => {
        it('fetches the live state and persists it onto the design, preserving other etsy fields', async () => {
            mockDesignRepo.getByIdAndUserId.mockResolvedValue(
                makeDesign({ etsy: { listingId: 999, state: 'draft', lastPushedAt: 123, pushIncomplete: false } })
            );
            mockEtsyClient.getListing.mockResolvedValue({ listingId: 999, state: 'active', price: 10.6 });

            const result = await service.refreshStatus('design-1', 'user-1');

            expect(mockEtsyClient.getListing).toHaveBeenCalledWith('at-token', 999);
            expect(result.etsy).toEqual({
                listingId: 999,
                state: 'active',
                lastPushedAt: 123,
                pushIncomplete: false,
                listingPrice: 10.6,
            });
            expect(mockDesignRepo.update).toHaveBeenCalledWith('design-1', result);
        });

        it("sets a linked design's selling price to the price on its Etsy listing", async () => {
            mockDesignRepo.getByIdAndUserId.mockResolvedValue(
                makeDesign({
                    sellingPrice: 0.16,
                    etsy: { listingId: 999, state: 'active', lastPushedAt: 123, pushIncomplete: false },
                })
            );
            mockEtsyClient.getListing.mockResolvedValue({ listingId: 999, state: 'active', price: 6 });

            const result = await service.refreshStatus('design-1', 'user-1');

            expect(result.sellingPrice).toBe(6);
            expect(mockDesignRepo.update).toHaveBeenCalledWith(
                'design-1',
                expect.objectContaining({ sellingPrice: 6 })
            );
        });

        it('does not persist and returns the original design when the fetched state and price are unchanged', async () => {
            const design = makeDesign({
                sellingPrice: 10.6,
                etsy: { listingId: 999, state: 'active', lastPushedAt: 123, pushIncomplete: false, listingPrice: 10.6 },
            });

            mockDesignRepo.getByIdAndUserId.mockResolvedValue(design);
            mockEtsyClient.getListing.mockResolvedValue({ listingId: 999, state: 'active', price: 10.6 });

            const result = await service.refreshStatus('design-1', 'user-1');

            expect(mockDesignRepo.update).not.toHaveBeenCalled();
            expect(result).toEqual(design);
        });

        it('throws when the design does not exist', async () => {
            mockDesignRepo.getByIdAndUserId.mockResolvedValue(null);

            await expect(service.refreshStatus('design-1', 'user-1')).rejects.toThrow();
            expect(mockEtsyClient.getListing).not.toHaveBeenCalled();
        });

        it('throws when the design is not linked to an Etsy listing', async () => {
            mockDesignRepo.getByIdAndUserId.mockResolvedValue(makeDesign());

            await expect(service.refreshStatus('design-1', 'user-1')).rejects.toThrow();
            expect(mockEtsyClient.getListing).not.toHaveBeenCalled();
        });
    });

    describe('syncQuantityFromEtsy', () => {
        it("pulls the listing's current quantity onto the design", async () => {
            mockDesignRepo.getByIdAndUserId.mockResolvedValue(
                makeDesign({ etsy: { listingId: 999, state: 'active', lastPushedAt: 123 }, totalQuantity: 2 })
            );
            mockEtsyClient.getListing.mockResolvedValue({ listingId: 999, state: 'active', quantity: 14 });

            const result = await service.syncQuantityFromEtsy('design-1', 'user-1');

            expect(mockEtsyClient.getListing).toHaveBeenCalledWith('at-token', 999);
            expect(result.totalQuantity).toBe(14);
            expect(mockDesignRepo.update).toHaveBeenCalledWith(
                'design-1',
                expect.objectContaining({ totalQuantity: 14 })
            );
        });

        it('throws when the design does not exist', async () => {
            mockDesignRepo.getByIdAndUserId.mockResolvedValue(null);

            await expect(service.syncQuantityFromEtsy('design-1', 'user-1')).rejects.toThrow();
            expect(mockEtsyClient.getListing).not.toHaveBeenCalled();
        });

        it('throws when the design is not linked to an Etsy listing', async () => {
            mockDesignRepo.getByIdAndUserId.mockResolvedValue(makeDesign());

            await expect(service.syncQuantityFromEtsy('design-1', 'user-1')).rejects.toThrow();
            expect(mockEtsyClient.getListing).not.toHaveBeenCalled();
        });

        it('throws when the design has variants — no single quantity to sync', async () => {
            mockDesignRepo.getByIdAndUserId.mockResolvedValue(
                makeDesign({
                    etsy: { listingId: 999, state: 'active', lastPushedAt: 123 },
                    variants: [
                        {
                            id: 'v-1',
                            optionIds: [],
                            name: 'Red',
                            totalQuantity: 1,
                            totalMaterialCosts: 1,
                            sellingPrice: 1,
                        },
                    ],
                })
            );

            await expect(service.syncQuantityFromEtsy('design-1', 'user-1')).rejects.toThrow();
            expect(mockEtsyClient.getListing).not.toHaveBeenCalled();
        });
    });

    describe('listShopListings', () => {
        it("flags listings already linked to one of this user's designs, merging active and sold-out", async () => {
            mockDesignRepo.getByUserId.mockResolvedValue([
                makeDesign({ id: 'design-1', etsy: { listingId: 1, state: 'active', lastPushedAt: 1 } }),
                makeDesign({ id: 'design-2' }),
            ]);
            mockEtsyClient.getShopListingsByState.mockImplementation((_token: string, _shopId: number, state: string) =>
                Promise.resolve(
                    state === 'active'
                        ? [
                              {
                                  listingId: 1,
                                  title: 'Linked Listing',
                                  price: 25,
                                  url: 'https://etsy.com/listing/1',
                                  state: 'active',
                                  imageUrl: null,
                              },
                          ]
                        : [
                              {
                                  listingId: 2,
                                  title: 'Unlinked Sold Out Listing',
                                  price: 30,
                                  url: 'https://etsy.com/listing/2',
                                  state: 'sold_out',
                                  imageUrl: 'https://img.etsy.com/2.jpg',
                              },
                          ]
                )
            );

            const result = await service.listShopListings('user-1');

            expect(mockEtsyConnectionService.getShopId).toHaveBeenCalledWith('user-1');
            expect(mockEtsyClient.getShopListingsByState).toHaveBeenCalledWith('at-token', 47408839, 'active');
            expect(mockEtsyClient.getShopListingsByState).toHaveBeenCalledWith('at-token', 47408839, 'sold_out');
            expect(result).toEqual([
                {
                    listingId: 1,
                    title: 'Linked Listing',
                    price: 25,
                    url: 'https://etsy.com/listing/1',
                    state: 'active',
                    imageUrl: null,
                    linkedDesignId: 'design-1',
                },
                {
                    listingId: 2,
                    title: 'Unlinked Sold Out Listing',
                    price: 30,
                    url: 'https://etsy.com/listing/2',
                    state: 'sold_out',
                    imageUrl: 'https://img.etsy.com/2.jpg',
                    linkedDesignId: null,
                },
            ]);
        });

        it('returns every listing unlinked when the user has no linked designs', async () => {
            mockDesignRepo.getByUserId.mockResolvedValue([makeDesign()]);
            mockEtsyClient.getShopListingsByState.mockImplementation((_token: string, _shopId: number, state: string) =>
                Promise.resolve(
                    state === 'active'
                        ? [
                              {
                                  listingId: 5,
                                  title: 'Some Listing',
                                  price: 10,
                                  url: 'https://etsy.com/listing/5',
                                  state: 'active',
                                  imageUrl: null,
                              },
                          ]
                        : []
                )
            );

            const result = await service.listShopListings('user-1');

            expect(result).toEqual([
                {
                    listingId: 5,
                    title: 'Some Listing',
                    price: 10,
                    url: 'https://etsy.com/listing/5',
                    state: 'active',
                    imageUrl: null,
                    linkedDesignId: null,
                },
            ]);
        });
    });
});
