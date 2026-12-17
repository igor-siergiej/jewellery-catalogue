import { describe, expect, it } from 'bun:test';

import { type Design, type Material, MaterialType } from '@jewellery-catalogue/types';

import { summariseProducible } from './plan';

const wire = (overrides: Record<string, unknown> = {}) =>
    ({
        id: 'wire',
        userId: 'user-1',
        name: 'Silver Wire',
        brand: 'Acme',
        purchaseUrl: 'https://shop/wire',
        type: MaterialType.WIRE,
        dateAdded: '2026-01-01T00:00:00.000Z',
        diameter: 0.5,
        wireType: 'FULL',
        metalType: 'SILVER',
        lengthPerPack: 5,
        pricePerPack: 8,
        totalLength: 1,
        pricePerMeter: 1.6,
        ...overrides,
    }) as unknown as Material;

const bead = (overrides: Record<string, unknown> = {}) =>
    ({
        id: 'bead',
        userId: 'user-1',
        name: 'Opal Bead',
        brand: 'Acme',
        purchaseUrl: 'https://shop/bead',
        type: MaterialType.BEAD,
        dateAdded: '2026-01-01T00:00:00.000Z',
        diameter: 4,
        colour: 'white',
        quantityPerPack: 50,
        pricePerPack: 3,
        totalQuantity: 20,
        pricePerBead: 0.06,
        ...overrides,
    }) as unknown as Material;

// 30cm of wire and 4 beads per piece.
const requiredWire = (cm = 30) => ({ ...(wire() as object), requiredLength: cm }) as never;

const requiredBead = (qty = 4, overrides: Record<string, unknown> = {}) =>
    ({ ...(bead(overrides) as object), requiredQuantity: qty }) as never;

const makeDesign = (overrides: Partial<Design> = {}): Design => ({
    id: 'ring',
    userId: 'user-1',
    name: 'Ring',
    description: '',
    timeRequired: '01:00',
    materials: [requiredWire(), requiredBead()],
    imageIds: [],
    diagramImageIds: [],
    makingNotes: '',
    sellingPrice: 20,
    totalMaterialCosts: 2,
    dateAdded: new Date(),
    totalQuantity: 0,
    ...overrides,
});

const byId = (...materials: Material[]) => new Map(materials.map((m) => [m.id, m]));

describe('summariseProducible', () => {
    it('is limited by the scarcest material, converting cm requirements to metres of stock', () => {
        // 1m of wire / 0.3m = 3, 20 beads / 4 = 5
        expect(summariseProducible(makeDesign(), byId(wire(), bead())).canMake).toBe(3);
    });

    it('does not round down exact fits because of floating-point error', () => {
        expect(summariseProducible(makeDesign(), byId(wire({ totalLength: 0.9 }), bead())).canMake).toBe(3);
    });

    it('treats a deleted material as zero stock', () => {
        expect(summariseProducible(makeDesign(), byId(bead())).canMake).toBe(0);
    });

    it('adds up a material listed more than once', () => {
        const design = makeDesign({ materials: [requiredBead(4), requiredBead(6)] });

        expect(summariseProducible(design, byId(bead())).canMake).toBe(2);
    });

    it('returns null when the design lists no materials', () => {
        expect(summariseProducible(makeDesign({ materials: [] }), byId()).canMake).toBeNull();
    });

    it('works out each variant from shared plus option materials, and reports the best one', () => {
        const design = makeDesign({
            materials: [requiredWire(10)],
            variationGroups: [
                {
                    id: 'stone',
                    name: 'Stone',
                    required: 1,
                    options: [
                        { id: 'opt-opal', material: requiredBead(2) },
                        { id: 'opt-jade', material: requiredBead(1, { id: 'jade', name: 'Jade' }) },
                    ],
                },
            ],
            variants: [
                {
                    id: 'v-opal',
                    optionIds: ['opt-opal'],
                    name: 'Opal',
                    totalQuantity: 0,
                    totalMaterialCosts: 1,
                    sellingPrice: 1,
                },
                {
                    id: 'v-jade',
                    optionIds: ['opt-jade'],
                    name: 'Jade',
                    totalQuantity: 0,
                    totalMaterialCosts: 1,
                    sellingPrice: 1,
                },
            ],
        });

        const materials = byId(
            wire({ totalLength: 1 }),
            bead({ totalQuantity: 20 }),
            bead({ id: 'jade', totalQuantity: 4 })
        );

        const summary = summariseProducible(design, materials);

        // wire allows 10; opal beads allow 10; jade beads allow 4
        expect(summary.variants).toEqual([
            { variantId: 'v-opal', name: 'Opal', canMake: 10 },
            { variantId: 'v-jade', name: 'Jade', canMake: 4 },
        ]);
        expect(summary.canMake).toBe(10);
    });
});
