import { describe, expect, it } from 'bun:test';

import { type Design, type Material, MaterialType } from '@jewellery-catalogue/types';

import type { IdGenerator } from '../IdGenerator';
import { findVariantMismatches, mapEtsyInventoryToVariations } from './mappers';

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

function makeIdGenerator(): IdGenerator {
    let counter = 0;

    return { generate: () => `id-${++counter}` };
}

describe('mapEtsyInventoryToVariations', () => {
    it('creates a variation group and variants for matched property values', () => {
        const materials = [makeMaterial({ id: 'red', name: 'Red' }), makeMaterial({ id: 'blue', name: 'Blue' })];

        const result = mapEtsyInventoryToVariations(
            {
                products: [
                    {
                        offerings: [{ price: 20, quantity: 3, isEnabled: true }],
                        propertyValues: [{ propertyName: 'Color', values: ['Red'] }],
                    },
                    {
                        offerings: [{ price: 22, quantity: 2, isEnabled: true }],
                        propertyValues: [{ propertyName: 'Color', values: ['Blue'] }],
                    },
                ],
            },
            materials,
            makeIdGenerator()
        );

        expect(result.variationGroups).toHaveLength(1);
        expect(result.variationGroups[0]!.name).toBe('Color');
        expect(result.variationGroups[0]!.options).toHaveLength(2);
        expect(result.variants).toHaveLength(2);
        expect(result.variants[0]).toMatchObject({ name: 'Red', totalQuantity: 3, sellingPrice: 20 });
        expect(result.unmatchedPropertyValues).toEqual([]);
    });

    it('matches material names case-insensitively and trims whitespace', () => {
        const materials = [makeMaterial({ id: 'red', name: '  red  ' })];

        const result = mapEtsyInventoryToVariations(
            {
                products: [
                    {
                        offerings: [{ price: 20, quantity: 3, isEnabled: true }],
                        propertyValues: [{ propertyName: 'Color', values: ['RED'] }],
                    },
                ],
            },
            materials,
            makeIdGenerator()
        );

        expect(result.variationGroups[0]!.options).toHaveLength(1);
        expect(result.unmatchedPropertyValues).toEqual([]);
    });

    it('drops property values with no matching material instead of fabricating one', () => {
        const result = mapEtsyInventoryToVariations(
            {
                products: [
                    {
                        offerings: [{ price: 20, quantity: 3, isEnabled: true }],
                        propertyValues: [{ propertyName: 'Color', values: ['Chartreuse'] }],
                    },
                ],
            },
            [],
            makeIdGenerator()
        );

        expect(result.variationGroups).toEqual([]);
        expect(result.variants).toEqual([]);
        expect(result.unmatchedPropertyValues).toEqual(['Color: Chartreuse']);
    });

    it('drops a variant when only some of its property values matched', () => {
        const materials = [makeMaterial({ id: 'red', name: 'Red' })];

        const result = mapEtsyInventoryToVariations(
            {
                products: [
                    {
                        offerings: [{ price: 20, quantity: 3, isEnabled: true }],
                        propertyValues: [
                            { propertyName: 'Color', values: ['Red'] },
                            { propertyName: 'Size', values: ['XL'] },
                        ],
                    },
                ],
            },
            materials,
            makeIdGenerator()
        );

        expect(result.variants).toEqual([]);
        expect(result.unmatchedPropertyValues).toEqual(['Size: XL']);
    });

    it('returns nothing for a listing with no inventory products', () => {
        const result = mapEtsyInventoryToVariations({ products: [] }, [], makeIdGenerator());

        expect(result).toEqual({ variationGroups: [], variants: [], unmatchedPropertyValues: [] });
    });
});

describe('findVariantMismatches', () => {
    const material = (name: string) => ({ id: name, name, type: 'wire' }) as never;

    const design = (overrides: { etsyProperty?: string; goldValue?: string } = {}) =>
        ({
            variants: [{ id: 'v' }],
            variationGroups: [
                {
                    id: 'g',
                    name: 'Wire colour',
                    ...(overrides.etsyProperty ? { etsyProperty: overrides.etsyProperty } : {}),
                    required: 1,
                    options: [
                        { id: 'o-s', etsyValue: 'Silver', material: material('1mm silver wire') },
                        {
                            id: 'o-g',
                            ...(overrides.goldValue ? { etsyValue: overrides.goldValue } : {}),
                            material: material('1mm gilt wire'),
                        },
                    ],
                },
            ],
        }) as unknown as Design;

    const inventory = {
        products: [
            { propertyValues: [{ propertyName: 'Color', values: ['Gold'] }], offerings: [] },
            { propertyValues: [{ propertyName: 'Color', values: ['Silver'] }], offerings: [] },
        ],
    };

    it('is silent when every Etsy value maps to an option', () => {
        expect(findVariantMismatches(design({ etsyProperty: 'Color', goldValue: 'gold' }), inventory)).toEqual([]);
    });

    it('names an Etsy value no option covers', () => {
        expect(findVariantMismatches(design({ etsyProperty: 'Color' }), inventory)).toEqual([
            'Etsy "Color: Gold" has no matching option.',
        ]);
    });

    it('says so when Etsy has no property by the group name', () => {
        expect(findVariantMismatches(design(), inventory)).toEqual([
            'Etsy has no "Wire colour" option. Set what "Wire colour" is called on Etsy.',
        ]);
    });
});
