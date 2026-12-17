import { beforeEach, describe, expect, it, jest, mock } from 'bun:test';

import {
    type Design,
    type DesignVariant,
    MaterialType,
    METAL_TYPE,
    type RequiredWire,
    type VariationGroup,
    WIRE_TYPE,
    type Wire,
} from '@jewellery-catalogue/types';

import type { DesignRepository } from '../DesignRepository';
import type { IdGenerator } from '../IdGenerator';
import type { MaterialRepository } from '../MaterialRepository';
import { MaterialService } from './index';

const mockMaterialRepo = {
    getById: mock(),
    getByIdAndUserId: mock(),
    getByUserId: mock(),
    getAll: mock(),
    insert: mock(),
    update: mock(),
    delete: mock(),
};

const mockDesignRepo = {
    getById: mock(),
    getByIdAndUserId: mock(),
    getByUserId: mock(),
    getAll: mock(),
    insert: mock(),
    update: mock(),
    delete: mock(),
    findByMaterialId: mock(),
};

const mockIdGenerator = { generate: mock() };

const mockUserSettingsService = { recalculatePricesForMaterial: mock() };

const wireMaterial: Wire = {
    id: 'mat-wire-1',
    userId: 'user-1',
    name: 'Silver Wire',
    brand: 'Beadalon',
    purchaseUrl: 'https://example.com',
    type: MaterialType.WIRE,
    wireType: WIRE_TYPE.FULL,
    metalType: METAL_TYPE.SILVER,
    diameter: 0.5,
    lengthPerPack: 1000,
    pricePerPack: 10,
    totalLength: 1000,
    pricePerMeter: 0.01,
    dateAdded: '2024-01-01T00:00:00.000Z',
};

// shared material: 200cm wire → cost = (200/100) * 0.01 = 0.02
const sharedRequiredWire: RequiredWire = { ...wireMaterial, requiredLength: 200 };

// option material: same wire, 100cm → cost = (100/100) * 0.01 = 0.01
const optionRequiredWire: RequiredWire = { ...wireMaterial, requiredLength: 100 };

const variationGroup: VariationGroup = {
    id: 'group-1',
    name: 'Length',
    required: 1,
    options: [{ id: 'option-1', material: optionRequiredWire }],
};

const variant: DesignVariant = {
    id: 'variant-1',
    name: 'Short',
    optionIds: ['option-1'],
    totalQuantity: 0,
    totalMaterialCosts: 0.03,
    sellingPrice: 0.03,
};

const designWithVariants: Design = {
    id: 'design-1',
    userId: 'user-1',
    name: 'Test Design',
    description: '',
    timeRequired: '30',
    totalMaterialCosts: 0.02,
    sellingPrice: 0.03,
    imageIds: ['img-1'],
    materials: [sharedRequiredWire],
    dateAdded: new Date('2024-01-01'),
    totalQuantity: 0,
    variationGroups: [variationGroup],
    variants: [variant],
};

const designVariantOnlyMaterial: Design = {
    id: 'design-2',
    userId: 'user-1',
    name: 'Variant-only Design',
    description: '',
    timeRequired: '30',
    totalMaterialCosts: 0,
    sellingPrice: 0.01,
    imageIds: ['img-2'],
    materials: [],
    dateAdded: new Date('2024-01-01'),
    totalQuantity: 0,
    variationGroups: [variationGroup],
    variants: [{ ...variant, totalMaterialCosts: 0.01, sellingPrice: 0.01 }],
};

describe('MaterialService', () => {
    let service: MaterialService;

    beforeEach(() => {
        jest.clearAllMocks();
        service = new MaterialService(
            mockMaterialRepo as unknown as MaterialRepository,
            mockIdGenerator as unknown as IdGenerator,
            mockDesignRepo as unknown as DesignRepository,
            mockUserSettingsService
        );
    });

    describe('updateMaterial — variant propagation', () => {
        it('updates variant totalMaterialCosts but keeps its selling price when shared material price changes', async () => {
            // new pricePerMeter = 20/1000 = 0.02
            // shared: (200/100)*0.02 = 0.04, option: (100/100)*0.02 = 0.02 → 0.06
            mockMaterialRepo.getByIdAndUserId.mockResolvedValue(wireMaterial);
            mockMaterialRepo.update.mockResolvedValue(undefined);
            mockDesignRepo.findByMaterialId.mockResolvedValue([designWithVariants]);
            mockDesignRepo.update.mockResolvedValue(undefined);

            await service.updateMaterial('mat-wire-1', { type: MaterialType.WIRE, pricePerPack: 20 }, 'user-1');

            expect(mockDesignRepo.update).toHaveBeenCalledWith(
                'design-1',
                expect.objectContaining({
                    variants: [
                        expect.objectContaining({
                            id: 'variant-1',
                            totalMaterialCosts: 0.06,
                            sellingPrice: 0.03,
                        }),
                    ],
                })
            );
        });

        it('updates variationGroups option material fields when price changes', async () => {
            mockMaterialRepo.getByIdAndUserId.mockResolvedValue(wireMaterial);
            mockMaterialRepo.update.mockResolvedValue(undefined);
            mockDesignRepo.findByMaterialId.mockResolvedValue([designWithVariants]);
            mockDesignRepo.update.mockResolvedValue(undefined);

            await service.updateMaterial('mat-wire-1', { type: MaterialType.WIRE, pricePerPack: 20 }, 'user-1');

            expect(mockDesignRepo.update).toHaveBeenCalledWith(
                'design-1',
                expect.objectContaining({
                    variationGroups: [
                        expect.objectContaining({
                            options: [
                                expect.objectContaining({
                                    id: 'option-1',
                                    material: expect.objectContaining({ pricePerMeter: 0.02 }),
                                }),
                            ],
                        }),
                    ],
                })
            );
        });

        it('updates variant costs when material only appears in variant option (not base materials)', async () => {
            // variant cost = 0 (no shared) + (100/100)*0.02 = 0.02
            mockMaterialRepo.getByIdAndUserId.mockResolvedValue(wireMaterial);
            mockMaterialRepo.update.mockResolvedValue(undefined);
            mockDesignRepo.findByMaterialId.mockResolvedValue([designVariantOnlyMaterial]);
            mockDesignRepo.update.mockResolvedValue(undefined);

            await service.updateMaterial('mat-wire-1', { type: MaterialType.WIRE, pricePerPack: 20 }, 'user-1');

            expect(mockDesignRepo.update).toHaveBeenCalledWith(
                'design-2',
                expect.objectContaining({
                    variants: [
                        expect.objectContaining({
                            totalMaterialCosts: 0.02,
                            sellingPrice: 0.01,
                        }),
                    ],
                })
            );
        });

        it('does not add variant fields to designs without variants', async () => {
            const designNoVariants: Design = {
                id: 'design-3',
                userId: 'user-1',
                name: 'No Variants',
                description: '',
                timeRequired: '30',
                totalMaterialCosts: 0.02,
                sellingPrice: 0.05,
                imageIds: [],
                materials: [sharedRequiredWire],
                dateAdded: new Date('2024-01-01'),
                totalQuantity: 0,
            };

            mockMaterialRepo.getByIdAndUserId.mockResolvedValue(wireMaterial);
            mockMaterialRepo.update.mockResolvedValue(undefined);
            mockDesignRepo.findByMaterialId.mockResolvedValue([designNoVariants]);
            mockDesignRepo.update.mockResolvedValue(undefined);

            await service.updateMaterial('mat-wire-1', { type: MaterialType.WIRE, pricePerPack: 20 }, 'user-1');

            const updateCall = mockDesignRepo.update.mock.calls[0][1];
            expect(updateCall.variants).toBeUndefined();
            expect(updateCall.variationGroups).toBeUndefined();
        });
    });
    describe('updateMaterial — suggested prices', () => {
        beforeEach(() => {
            mockMaterialRepo.getByIdAndUserId.mockResolvedValue(wireMaterial);
            mockMaterialRepo.update.mockResolvedValue(undefined);
            mockDesignRepo.findByMaterialId.mockResolvedValue([]);
        });

        it('recomputes the suggested prices of the designs using the material when its price changes', async () => {
            await service.updateMaterial('mat-wire-1', { type: MaterialType.WIRE, pricePerPack: 20 }, 'user-1');

            expect(mockUserSettingsService.recalculatePricesForMaterial).toHaveBeenCalledWith('mat-wire-1', 'user-1');
        });

        it('leaves suggested prices alone when only the name changes', async () => {
            await service.updateMaterial('mat-wire-1', { type: MaterialType.WIRE, name: 'Renamed' }, 'user-1');

            expect(mockUserSettingsService.recalculatePricesForMaterial).not.toHaveBeenCalled();
        });
    });

    describe('updateMaterial — pack maths', () => {
        beforeEach(() => {
            mockMaterialRepo.update.mockResolvedValue(undefined);
            mockDesignRepo.findByMaterialId.mockResolvedValue([]);
        });

        it('adds packs and re-prices wire at the weighted average of old stock and new packs', async () => {
            // 1000cm at 0.01/cm = 10 of stock, plus 2 packs of 1000cm at 15 → 40 over 3000cm
            mockMaterialRepo.getByIdAndUserId.mockResolvedValue(wireMaterial);

            const { material } = await service.updateMaterial(
                wireMaterial.id,
                { type: MaterialType.WIRE, pricePerPack: 15, addPacks: 2 },
                'user-1'
            );

            expect(material).toMatchObject({ totalLength: 3000, pricePerPack: 15 });
            expect(material.type === MaterialType.WIRE && material.pricePerMeter).toBeCloseTo(40 / 3000);
            expect(material).not.toHaveProperty('addPacks');
            expect(material).not.toHaveProperty('_totalCost');
        });

        it('re-prices from the pack price when no packs are added', async () => {
            mockMaterialRepo.getByIdAndUserId.mockResolvedValue(wireMaterial);

            const { material, priceChanged } = await service.updateMaterial(
                wireMaterial.id,
                { type: MaterialType.WIRE, pricePerPack: 20 },
                'user-1'
            );

            expect(material.type === MaterialType.WIRE && material.pricePerMeter).toBeCloseTo(0.02);
            expect(priceChanged).toBe(true);
        });

        it('prices added ear hook packs when the stock had no per-piece price yet', async () => {
            const earHook = {
                id: 'mat-hook-1',
                userId: 'user-1',
                name: 'Hooks',
                brand: 'Brand',
                purchaseUrl: 'https://example.com',
                type: MaterialType.EAR_HOOK,
                metalType: METAL_TYPE.SILVER,
                wireType: WIRE_TYPE.FULL,
                quantityPerPack: 10,
                pricePerPack: 5,
                totalQuantity: 10,
                dateAdded: '2024-01-01T00:00:00.000Z',
            } as const;

            mockMaterialRepo.getByIdAndUserId.mockResolvedValue(earHook);

            const { material } = await service.updateMaterial(
                earHook.id,
                { type: MaterialType.EAR_HOOK, addPacks: 1 },
                'user-1'
            );

            // No per-piece price means old stock counts as free: 5 over 20 pieces
            expect(material).toMatchObject({ totalQuantity: 20, pricePerPiece: 0.25 });
        });
    });

    describe('low-stock alert default', () => {
        const formBead = {
            type: MaterialType.BEAD,
            name: 'Glass beads',
            brand: 'Beadalon',
            purchaseUrl: 'https://example.com',
            pricePerPack: 3,
            packs: 2,
            diameter: 4,
            colour: 'Blue',
            quantity: 50,
        } as const;

        beforeEach(() => {
            mockMaterialRepo.insert.mockResolvedValue(undefined);
            mockMaterialRepo.update.mockResolvedValue(undefined);
            mockIdGenerator.generate.mockReturnValue('new-id');
        });

        it('gives a new material a threshold of 1 pack when none is given', async () => {
            const material = await service.addMaterial({ ...formBead }, 'user-1');

            expect(material.lowStockThreshold).toBe(1);
            expect(mockMaterialRepo.insert).toHaveBeenCalledWith(expect.objectContaining({ lowStockThreshold: 1 }));
        });

        it('keeps the threshold the seller chose, including 0 for no alert', async () => {
            const chosen = await service.addMaterial({ ...formBead, lowStockThreshold: 2.5 }, 'user-1');
            const none = await service.addMaterial({ ...formBead, lowStockThreshold: 0 }, 'user-1');

            expect(chosen.lowStockThreshold).toBe(2.5);
            expect(none.lowStockThreshold).toBe(0);
        });

        it('sets 1 pack on only the materials without an alert and reports how many', async () => {
            const withAlert = { ...wireMaterial, id: 'has-alert', lowStockThreshold: 3 };
            const zeroAlert = { ...wireMaterial, id: 'zero-alert', lowStockThreshold: 0 };
            const noAlert = { ...wireMaterial, id: 'no-alert' };
            const nullAlert = { ...wireMaterial, id: 'null-alert', lowStockThreshold: null };

            mockMaterialRepo.getByUserId.mockResolvedValue([withAlert, zeroAlert, noAlert, nullAlert]);

            const result = await service.setDefaultLowStockAlerts('user-1');

            expect(result).toEqual({ updated: 2 });
            expect(mockMaterialRepo.update).toHaveBeenCalledTimes(2);
            expect(mockMaterialRepo.update).toHaveBeenCalledWith('no-alert', { ...noAlert, lowStockThreshold: 1 });
            expect(mockMaterialRepo.update).toHaveBeenCalledWith('null-alert', { ...nullAlert, lowStockThreshold: 1 });
        });

        it('changes nothing when every material already has an alert', async () => {
            mockMaterialRepo.getByUserId.mockResolvedValue([{ ...wireMaterial, lowStockThreshold: 3 }]);

            expect(await service.setDefaultLowStockAlerts('user-1')).toEqual({ updated: 0 });
            expect(mockMaterialRepo.update).not.toHaveBeenCalled();
        });
    });
});
