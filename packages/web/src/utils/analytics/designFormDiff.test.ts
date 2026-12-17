import type { FormDesign } from '@jewellery-catalogue/types';
import { describe, expect, it } from 'vite-plus/test';

import { diffDesignForm } from './designFormDiff';

const bead = {
    id: 'bead-1',
    userId: 'user-1',
    name: 'Edit Bead',
    brand: 'TestBrand',
    purchaseUrl: 'http://example.com',
    type: 'BEAD',
    dateAdded: '2026-01-01T00:00:00.000Z',
    diameter: 4,
    colour: 'red',
    quantityPerPack: 100,
    pricePerPack: 5,
    totalQuantity: 100,
    pricePerBead: 0.05,
    requiredQuantity: 1,
};

const saved = (overrides: Record<string, unknown> = {}) =>
    ({
        name: 'Ring',
        timeRequired: '0:30',
        materials: [bead],
        description: '',
        totalMaterialCosts: 0.05,
        sellingPrice: 12,
        images: ['img-1'],
        diagramImages: [],
        makingNotes: '',
        variationGroups: [],
        variants: [],
        designType: 'RING',
        catalogueOnly: false,
        ...overrides,
    }) as unknown as FormDesign;

describe('diffDesignForm', () => {
    it('lists only the edited field when the saved design stores an unset value as null', () => {
        const diff = diffDesignForm(
            saved({ lowStockThreshold: null, makingNotes: undefined, diagramImages: undefined }),
            saved({ name: 'Ring Gold', lowStockThreshold: undefined })
        );

        expect(diff.changedFields).toEqual(['name']);
    });

    it('does not report materials that carry keys the form does not know about', () => {
        const stored = saved({ materials: [{ ...bead, _id: 'mongo-1', createdBy: 'seed' }], lowStockThreshold: null });
        const submitted = saved({ lowStockThreshold: 5 });

        expect(diffDesignForm(stored, submitted).changedFields).toEqual(['lowStockThreshold']);
    });

    it('does not report materials when another field is invalid for the form schema', () => {
        const stored = saved({ timeRequired: '' });
        const submitted = saved({ timeRequired: '', name: 'Other' });

        expect(diffDesignForm(stored, submitted).changedFields).toEqual(['name']);
    });

    it('still reports a real material quantity change', () => {
        const diff = diffDesignForm(saved(), saved({ materials: [{ ...bead, requiredQuantity: 3 }] }));

        expect(diff.changedFields).toEqual(['materials']);
    });
});
