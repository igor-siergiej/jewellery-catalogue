import { beforeEach, describe, expect, it, mock } from 'bun:test';

import { type Design, isTimeRequiredMissing, type Material, MaterialType, type Sale } from '@jewellery-catalogue/types';

import type { DesignRepository } from '../DesignRepository';
import type { EtsyClient } from '../EtsyClient';
import type { EtsyConnectionService } from '../EtsyConnectionService';
import type { IdGenerator } from '../IdGenerator';
import type { MaterialRepository } from '../MaterialRepository';
import type { SaleRepository } from '../SaleRepository';
import { EtsyReconcileService } from './index';

const mockDesignRepo = { getByUserId: mock(), getByIdAndUserId: mock(), insert: mock(), update: mock() };
const mockEtsyClient = { getShopListingsByState: mock(), getListingDetail: mock(), getListingInventory: mock() };
const mockEtsyConnectionService = { getShopId: mock(), getValidAccessToken: mock() };
const mockMaterialRepo = { getByUserId: mock() };
const mockIdGenerator = { generate: mock() };

// Same status rules as MongoSaleRepository, held in memory so the tests read sales back through the interface.
class InMemorySaleRepository {
    sales: Sale[] = [];

    async getUnmatchedByListingId(userId: string, listingId: number): Promise<Sale[]> {
        return this.sales.filter((s) => s.userId === userId && s.listingId === listingId && s.status === 'unmatched');
    }

    async attribute(transactionId: number, designId: string, variantId: string | null): Promise<void> {
        const sale = this.sales.find((s) => s.transactionId === transactionId && s.status === 'unmatched');

        if (sale) Object.assign(sale, { designId, variantId, status: 'attributed' });
    }

    async revertAttributed(userId: string, listingId: number): Promise<number> {
        const reverted = this.sales.filter(
            (s) => s.userId === userId && s.listingId === listingId && s.status === 'attributed'
        );

        for (const sale of reverted) Object.assign(sale, { designId: null, variantId: null, status: 'unmatched' });

        return reverted.length;
    }
}

const saleRepo = new InMemorySaleRepository();

const makeSale = (overrides: Partial<Sale> = {}): Sale => ({
    userId: 'user-1',
    designId: null,
    variantId: null,
    listingId: 555,
    receiptId: 1,
    transactionId: 1,
    title: 'Silver Ring',
    quantity: 1,
    price: 25,
    soldAt: 1_700_000_000_000,
    status: 'unmatched',
    ...overrides,
});

function makeMaterial(overrides: Partial<Material> = {}): Material {
    return {
        type: MaterialType.BEAD,
        id: 'material-1',
        userId: 'user-1',
        name: 'Red',
        brand: '',
        purchaseUrl: '',
        dateAdded: new Date().toISOString(),
        diameter: 6,
        colour: 'red',
        quantityPerPack: 100,
        pricePerPack: 5,
        totalQuantity: 100,
        pricePerBead: 0.05,
        ...overrides,
    } as Material;
}

function makeDesign(overrides: Partial<Design> = {}): Design {
    return {
        id: 'design-1',
        userId: 'user-1',
        name: 'Existing',
        description: '',
        timeRequired: '00:00',
        materials: [],
        imageIds: [],
        diagramImageIds: [],
        makingNotes: '',
        price: 10,
        totalMaterialCosts: 0,
        dateAdded: new Date(),
        totalQuantity: 0,
        ...overrides,
    };
}

function makeService() {
    return new EtsyReconcileService(
        mockDesignRepo as unknown as DesignRepository,
        mockEtsyClient as unknown as EtsyClient,
        mockEtsyConnectionService as unknown as EtsyConnectionService,
        mockIdGenerator as unknown as IdGenerator,
        mockMaterialRepo as unknown as MaterialRepository,
        saleRepo as unknown as SaleRepository
    );
}

beforeEach(() => {
    saleRepo.sales = [];
});

describe('EtsyReconcileService.createDesignFromListing', () => {
    beforeEach(() => {
        for (const m of [
            ...Object.values(mockDesignRepo),
            ...Object.values(mockEtsyClient),
            ...Object.values(mockEtsyConnectionService),
            ...Object.values(mockMaterialRepo),
            ...Object.values(mockIdGenerator),
        ]) {
            m.mockClear();
        }

        mockEtsyConnectionService.getShopId.mockResolvedValue(47408839);
        mockEtsyConnectionService.getValidAccessToken.mockResolvedValue('access-token');
        mockIdGenerator.generate.mockReturnValue('new-design-1');
        mockDesignRepo.getByUserId.mockResolvedValue([]);
        mockMaterialRepo.getByUserId.mockResolvedValue([]);
        mockEtsyClient.getListingInventory.mockResolvedValue({ products: [] });
        mockEtsyClient.getShopListingsByState.mockResolvedValue([
            { listingId: 555, title: 'Silver Ring', price: 25, url: 'https://etsy.com/555' },
        ]);
        mockEtsyClient.getListingDetail.mockResolvedValue({
            title: 'Silver Ring',
            description: 'A lovely ring.',
            price: 25,
            imageUrls: ['https://i.etsy.com/1.jpg'],
        });
    });

    it('creates a stub design pre-filled from the listing and returns its id', async () => {
        const result = await makeService().createDesignFromListing(555, 'user-1');

        expect(result).toEqual({ designId: 'new-design-1' });
        expect(mockDesignRepo.insert).toHaveBeenCalledTimes(1);
        const inserted = mockDesignRepo.insert.mock.calls[0]![0] as Design;
        expect(inserted.id).toBe('new-design-1');
        expect(inserted.userId).toBe('user-1');
        expect(inserted.name).toBe('Silver Ring');
        expect(inserted.description).toBe('<p>A lovely ring.</p>');
        expect(inserted.sellingPrice).toBe(25);
        // No making time yet: 00:00 reads as missing, so no suggested price is computed
        expect(isTimeRequiredMissing(inserted.timeRequired)).toBe(true);
        expect(inserted).not.toHaveProperty('suggestedPrice');
        expect(inserted.materials).toEqual([]);
        expect(inserted.imageIds).toEqual([]);
        expect(inserted.etsy).toEqual({
            listingId: 555,
            state: 'active',
            lastPushedAt: null,
            pushIncomplete: true,
            imageUrls: ['https://i.etsy.com/1.jpg'],
            listingPrice: 25,
        });
    });

    it('names the design with the first clause of the listing title and keeps the full title on the listing copy', async () => {
        mockEtsyClient.getListingDetail.mockResolvedValue({
            title: 'Silver Hoop Earrings - Handmade Gift, Boho',
            description: 'A lovely ring.',
            price: 25,
            imageUrls: [],
            tags: ['hoops'],
        });

        await makeService().createDesignFromListing(555, 'user-1');

        const inserted = mockDesignRepo.insert.mock.calls[0]![0] as Design;
        expect(inserted.name).toBe('Silver Hoop Earrings');
        expect(inserted.shortNameReviewed).toBe(true);
        expect(inserted.etsyListing).toEqual({
            title: 'Silver Hoop Earrings - Handmade Gift, Boho',
            description: 'A lovely ring.',
            tags: ['hoops'],
        });
    });

    it('uses the name the seller edited instead of the proposal', async () => {
        mockEtsyClient.getListingDetail.mockResolvedValue({
            title: 'Silver Hoop Earrings, Handmade',
            description: 'd',
            price: 25,
            imageUrls: [],
            tags: [],
        });

        await makeService().createDesignFromListing(555, 'user-1', '  Big Silver Hoops ');

        const inserted = mockDesignRepo.insert.mock.calls[0]![0] as Design;
        expect(inserted.name).toBe('Big Silver Hoops');
        expect(inserted.etsyListing?.title).toBe('Silver Hoop Earrings, Handmade');
    });

    it('preserves new lines from the listing description as HTML paragraphs/breaks', async () => {
        mockEtsyClient.getListingDetail.mockResolvedValue({
            title: 'Silver Ring',
            description: 'Line one.\nLine two.\n\nSecond paragraph.',
            price: 25,
            imageUrls: ['https://i.etsy.com/1.jpg'],
        });

        const result = await makeService().createDesignFromListing(555, 'user-1');

        expect(result).toEqual({ designId: 'new-design-1' });
        const inserted = mockDesignRepo.insert.mock.calls[0]![0] as Design;
        expect(inserted.description).toBe('<p>Line one.<br>Line two.</p><p>Second paragraph.</p>');
    });

    it('imports variations for property values that match an existing material by name', async () => {
        let counter = 0;
        mockIdGenerator.generate.mockImplementation(() => `id-${++counter}`);
        mockMaterialRepo.getByUserId.mockResolvedValue([
            makeMaterial({ id: 'material-red', name: 'Red' }),
            makeMaterial({ id: 'material-blue', name: 'Blue' }),
        ]);
        mockEtsyClient.getListingInventory.mockResolvedValue({
            products: [
                {
                    offerings: [{ price: 20, quantity: 3, isEnabled: true }],
                    propertyValues: [{ propertyName: 'Color', values: ['Red'] }],
                },
                {
                    offerings: [{ price: 22, quantity: 2, isEnabled: true }],
                    propertyValues: [{ propertyName: 'Color', values: ['Blue'] }],
                },
                {
                    // "Green" has no matching material in the catalogue and must be dropped.
                    offerings: [{ price: 24, quantity: 1, isEnabled: true }],
                    propertyValues: [{ propertyName: 'Color', values: ['Green'] }],
                },
            ],
        });

        await makeService().createDesignFromListing(555, 'user-1');

        const inserted = mockDesignRepo.insert.mock.calls[0]![0] as Design;
        expect(inserted.variationGroups).toHaveLength(1);
        expect(inserted.variationGroups![0].name).toBe('Color');
        expect(inserted.variationGroups![0].options.map((o) => o.material.name)).toEqual(['Red', 'Blue']);
        expect(inserted.variants).toHaveLength(2);
        expect(inserted.variants!.map((v) => v.name)).toEqual(['Red', 'Blue']);
        expect(inserted.variants!.map((v) => v.sellingPrice)).toEqual([20, 22]);
    });

    it('does not fail design creation when the inventory fetch errors', async () => {
        mockEtsyClient.getListingInventory.mockRejectedValue(new Error('no inventory record'));

        const result = await makeService().createDesignFromListing(555, 'user-1');

        expect(result).toEqual({ designId: 'new-design-1' });
        const inserted = mockDesignRepo.insert.mock.calls[0]![0] as Design;
        expect(inserted.variationGroups).toBeUndefined();
        expect(inserted.variants).toBeUndefined();
    });

    it('rejects with 400 when the listing is not in the shop', async () => {
        await expect(makeService().createDesignFromListing(999, 'user-1')).rejects.toMatchObject({ status: 400 });
        expect(mockDesignRepo.insert).not.toHaveBeenCalled();
    });

    it('rejects with 409 when the listing is already linked to a design', async () => {
        mockDesignRepo.getByUserId.mockResolvedValue([
            makeDesign({ etsy: { listingId: 555, state: 'active', lastPushedAt: null } }),
        ]);
        await expect(makeService().createDesignFromListing(555, 'user-1')).rejects.toMatchObject({ status: 409 });
        expect(mockDesignRepo.insert).not.toHaveBeenCalled();
    });
});

describe('EtsyReconcileService.linkListingToDesign', () => {
    beforeEach(() => {
        for (const m of [
            ...Object.values(mockDesignRepo),
            ...Object.values(mockEtsyClient),
            ...Object.values(mockEtsyConnectionService),
            ...Object.values(mockIdGenerator),
        ]) {
            m.mockClear();
        }

        mockEtsyConnectionService.getShopId.mockResolvedValue(47408839);
        mockDesignRepo.getByUserId.mockResolvedValue([]);
        mockEtsyClient.getShopListingsByState.mockResolvedValue([
            { listingId: 555, title: 'Silver Ring', price: 25, url: 'https://etsy.com/555' },
        ]);
        mockEtsyClient.getListingDetail.mockResolvedValue({
            title: 'Silver Ring',
            description: 'A lovely ring.',
            price: 25,
            imageUrls: ['https://i.etsy.com/555.jpg'],
        });
    });

    it('writes the etsy link (with the listing image) onto an existing unlinked design', async () => {
        mockDesignRepo.getByIdAndUserId.mockResolvedValue(makeDesign({ id: 'design-9' }));

        await makeService().linkListingToDesign(555, 'design-9', 'user-1');

        expect(mockDesignRepo.update).toHaveBeenCalledTimes(1);
        const [id, updated] = mockDesignRepo.update.mock.calls[0]! as [string, Design];
        expect(id).toBe('design-9');
        expect(updated.etsy).toEqual({
            listingId: 555,
            state: 'active',
            lastPushedAt: null,
            imageUrls: ['https://i.etsy.com/555.jpg'],
            listingPrice: 25,
        });
    });

    it("sets the design's selling price to the listing price when it is linked", async () => {
        mockDesignRepo.getByIdAndUserId.mockResolvedValue(makeDesign({ id: 'design-9', sellingPrice: 0.16 }));

        await makeService().linkListingToDesign(555, 'design-9', 'user-1');

        const [, updated] = mockDesignRepo.update.mock.calls[0]! as [string, Design];
        expect(updated.sellingPrice).toBe(25);
    });

    it('returns warnings when a linked variant design does not line up with the listing', async () => {
        mockDesignRepo.getByIdAndUserId.mockResolvedValue(
            makeDesign({
                id: 'design-9',
                variants: [{ id: 'v1' }] as never,
                variationGroups: [
                    {
                        id: 'g',
                        name: 'Wire colour',
                        required: 1,
                        options: [{ id: 'o', material: { name: 'Silver' } }],
                    },
                ] as never,
            })
        );
        mockEtsyClient.getListingInventory.mockResolvedValue({
            products: [{ propertyValues: [{ propertyName: 'Color', values: ['Gold'] }], offerings: [] }],
        });

        const result = await makeService().linkListingToDesign(555, 'design-9', 'user-1');

        expect(result.variantWarnings).toEqual([
            'Etsy has no "Wire colour" option. Set what "Wire colour" is called on Etsy.',
        ]);
    });

    it('still links when the inventory cannot be read', async () => {
        mockDesignRepo.getByIdAndUserId.mockResolvedValue(
            makeDesign({ id: 'design-9', variants: [{ id: 'v1' }] as never })
        );
        mockEtsyClient.getListingInventory.mockRejectedValue(new Error('404'));

        const result = await makeService().linkListingToDesign(555, 'design-9', 'user-1');

        expect(result.variantWarnings).toEqual([]);
        expect(mockDesignRepo.update).toHaveBeenCalledTimes(1);
    });

    it('rejects with 404 when the design does not belong to the user', async () => {
        mockDesignRepo.getByIdAndUserId.mockResolvedValue(null);
        await expect(makeService().linkListingToDesign(555, 'nope', 'user-1')).rejects.toMatchObject({ status: 404 });
        expect(mockDesignRepo.update).not.toHaveBeenCalled();
    });

    it('rejects with 409 when the design is already linked', async () => {
        mockDesignRepo.getByIdAndUserId.mockResolvedValue(
            makeDesign({ id: 'design-9', etsy: { listingId: 1, state: 'active', lastPushedAt: null } })
        );
        await expect(makeService().linkListingToDesign(555, 'design-9', 'user-1')).rejects.toMatchObject({
            status: 409,
        });
        expect(mockDesignRepo.update).not.toHaveBeenCalled();
    });

    it('rejects with 400 when the listing is not in the shop', async () => {
        mockDesignRepo.getByIdAndUserId.mockResolvedValue(makeDesign({ id: 'design-9' }));
        await expect(makeService().linkListingToDesign(999, 'design-9', 'user-1')).rejects.toMatchObject({
            status: 400,
        });
        expect(mockDesignRepo.update).not.toHaveBeenCalled();
    });

    it('rejects with 409 when the listing is already linked to another design', async () => {
        mockDesignRepo.getByIdAndUserId.mockResolvedValue(makeDesign({ id: 'design-9' }));
        mockDesignRepo.getByUserId.mockResolvedValue([
            makeDesign({ id: 'design-7', etsy: { listingId: 555, state: 'active', lastPushedAt: null } }),
        ]);
        await expect(makeService().linkListingToDesign(555, 'design-9', 'user-1')).rejects.toMatchObject({
            status: 409,
        });
        expect(mockDesignRepo.update).not.toHaveBeenCalled();
    });
});

describe('attributing past sales when a listing is linked', () => {
    const stoneDesign = (overrides: Partial<Design> = {}) =>
        makeDesign({
            id: 'design-9',
            totalQuantity: 4,
            variationGroups: [
                {
                    id: 'g-stone',
                    name: 'Stone',
                    etsyProperty: 'Gemstone',
                    required: 1,
                    options: [
                        { id: 'o-opal', etsyValue: 'Opal', material: makeMaterial({ name: 'Opal' }) },
                        { id: 'o-jade', etsyValue: 'Jade, green', material: makeMaterial({ name: 'Jade' }) },
                    ],
                },
            ],
            variants: [
                {
                    id: 'v-opal',
                    optionIds: ['o-opal'],
                    name: 'Opal',
                    totalQuantity: 3,
                    totalMaterialCosts: 5,
                    sellingPrice: 25,
                },
                {
                    id: 'v-jade',
                    optionIds: ['o-jade'],
                    name: 'Jade',
                    totalQuantity: 1,
                    totalMaterialCosts: 5,
                    sellingPrice: 25,
                },
            ],
            ...overrides,
        });

    beforeEach(() => {
        for (const m of [
            ...Object.values(mockDesignRepo),
            ...Object.values(mockEtsyClient),
            ...Object.values(mockEtsyConnectionService),
            ...Object.values(mockMaterialRepo),
            ...Object.values(mockIdGenerator),
        ]) {
            m.mockClear();
        }

        mockEtsyConnectionService.getShopId.mockResolvedValue(47408839);
        mockEtsyConnectionService.getValidAccessToken.mockResolvedValue('access-token');
        mockIdGenerator.generate.mockReturnValue('new-design-1');
        mockDesignRepo.getByUserId.mockResolvedValue([]);
        mockMaterialRepo.getByUserId.mockResolvedValue([]);
        mockEtsyClient.getListingInventory.mockResolvedValue({ products: [] });
        mockEtsyClient.getShopListingsByState.mockResolvedValue([
            { listingId: 555, title: 'Silver Ring', price: 25, url: 'https://etsy.com/555' },
        ]);
        mockEtsyClient.getListingDetail.mockResolvedValue({
            title: 'Silver Ring',
            description: 'A lovely ring.',
            price: 25,
            imageUrls: [],
        });
    });

    it("credits the listing's unmatched sales to the design and marks them matched", async () => {
        mockDesignRepo.getByIdAndUserId.mockResolvedValue(makeDesign({ id: 'design-9' }));
        saleRepo.sales = [makeSale({ transactionId: 1 }), makeSale({ transactionId: 2, listingId: 777 })];

        await makeService().linkListingToDesign(555, 'design-9', 'user-1');

        expect(saleRepo.sales[0]).toMatchObject({ designId: 'design-9', variantId: null, status: 'attributed' });
        expect(saleRepo.sales[1]).toMatchObject({ designId: null, status: 'unmatched' });
    });

    it("sets the variant where the sale's Etsy property and value match, even when a value contains a comma", async () => {
        mockDesignRepo.getByIdAndUserId.mockResolvedValue(stoneDesign());
        saleRepo.sales = [
            makeSale({ transactionId: 1, variationLabel: 'Gemstone: Opal' }),
            makeSale({ transactionId: 2, variationLabel: 'Gemstone: Jade, green' }),
            makeSale({ transactionId: 3, variationLabel: 'Gemstone: Amber' }),
            makeSale({ transactionId: 4 }),
        ];

        await makeService().linkListingToDesign(555, 'design-9', 'user-1');

        expect(saleRepo.sales.map((s) => [s.variantId, s.status])).toEqual([
            ['v-opal', 'attributed'],
            ['v-jade', 'attributed'],
            [null, 'attributed'],
            [null, 'attributed'],
        ]);
    });

    it('does not change the design or variant stock for past sales', async () => {
        mockDesignRepo.getByIdAndUserId.mockResolvedValue(stoneDesign());
        saleRepo.sales = [makeSale({ transactionId: 1, quantity: 2, variationLabel: 'Gemstone: Opal' })];

        await makeService().linkListingToDesign(555, 'design-9', 'user-1');

        const [, updated] = mockDesignRepo.update.mock.calls[0]! as [string, Design];
        expect(updated.totalQuantity).toBe(4);
        expect(updated.variants?.map((v) => v.totalQuantity)).toEqual([3, 1]);
    });

    it('credits past sales to a design created from the listing', async () => {
        saleRepo.sales = [makeSale({ transactionId: 1 })];

        const { designId } = await makeService().createDesignFromListing(555, 'user-1');

        expect(saleRepo.sales[0]).toMatchObject({ designId, status: 'attributed' });
    });

    it('leaves sales unmatched when linking is refused', async () => {
        mockDesignRepo.getByIdAndUserId.mockResolvedValue(makeDesign({ id: 'design-9' }));
        saleRepo.sales = [makeSale({ transactionId: 1, listingId: 999 })];

        await expect(makeService().linkListingToDesign(999, 'design-9', 'user-1')).rejects.toMatchObject({
            status: 400,
        });

        expect(saleRepo.sales[0]).toMatchObject({ designId: null, status: 'unmatched' });
    });
});

describe('EtsyReconcileService.unlinkListingFromDesign', () => {
    const linked = () =>
        makeDesign({
            id: 'design-9',
            etsy: { listingId: 555, state: 'active', lastPushedAt: null, listingPrice: 25 },
        });

    beforeEach(() => {
        mockDesignRepo.getByIdAndUserId.mockReset();
        mockDesignRepo.update.mockReset();
    });

    it('removes the etsy link from the design', async () => {
        mockDesignRepo.getByIdAndUserId.mockResolvedValue(linked());

        await makeService().unlinkListingFromDesign('design-9', 'user-1');

        const [id, updated] = mockDesignRepo.update.mock.calls[0]! as [string, Design];
        expect(id).toBe('design-9');
        expect(updated.etsy).toBeUndefined();
    });

    it('makes the sales that linking attributed unmatched again, and leaves order-synced sales on the design', async () => {
        mockDesignRepo.getByIdAndUserId.mockResolvedValue(linked());
        saleRepo.sales = [
            makeSale({ transactionId: 1, designId: 'design-9', variantId: 'v-opal', status: 'attributed' }),
            makeSale({ transactionId: 2, designId: 'design-9', status: 'applied' }),
            makeSale({ transactionId: 3, designId: 'design-9', status: 'attributed', listingId: 777 }),
        ];

        await makeService().unlinkListingFromDesign('design-9', 'user-1');

        expect(saleRepo.sales.map((s) => [s.designId, s.variantId, s.status])).toEqual([
            [null, null, 'unmatched'],
            ['design-9', null, 'applied'],
            ['design-9', null, 'attributed'],
        ]);
    });

    it('rejects with 409 when the design is not linked', async () => {
        mockDesignRepo.getByIdAndUserId.mockResolvedValue(makeDesign({ id: 'design-9' }));

        await expect(makeService().unlinkListingFromDesign('design-9', 'user-1')).rejects.toMatchObject({
            status: 409,
        });
        expect(mockDesignRepo.update).not.toHaveBeenCalled();
    });

    it('rejects with 404 when the design does not belong to the user', async () => {
        mockDesignRepo.getByIdAndUserId.mockResolvedValue(null);

        await expect(makeService().unlinkListingFromDesign('design-9', 'user-1')).rejects.toMatchObject({
            status: 404,
        });
    });
});
