import { type Material, MaterialType } from '@jewellery-catalogue/types';
import { describe, expect, it } from 'vite-plus/test';

import { describeAlertThreshold, getLowStockMaterials, getMaterialsWithoutAlert, isLowStockMaterial } from './lowStock';

const beads = (totalQuantity: number, lowStockThreshold?: number | null) =>
    ({
        id: 'b',
        type: MaterialType.BEAD,
        totalQuantity,
        quantityPerPack: 10,
        lowStockThreshold,
    }) as unknown as Material;

describe('isLowStockMaterial', () => {
    it('is never low without a threshold', () => {
        expect(isLowStockMaterial(beads(0))).toBe(false);
        expect(isLowStockMaterial(beads(0, null))).toBe(false);
    });

    it('is not low when packs in stock equal the threshold', () => {
        expect(isLowStockMaterial(beads(30, 3))).toBe(false);
    });

    it('is low when packs in stock are below the threshold', () => {
        expect(isLowStockMaterial(beads(29, 3))).toBe(true);
    });

    it('stops being low once a top-up reaches the threshold', () => {
        expect(getLowStockMaterials([beads(29, 3)])).toHaveLength(1);
        expect(getLowStockMaterials([beads(30, 3)])).toHaveLength(0);
    });
});

describe('getMaterialsWithoutAlert', () => {
    it('lists materials with no threshold and leaves out those with one, including 0', () => {
        const materials = [beads(5), beads(5, null), beads(5, 0), beads(5, 2)];

        expect(getMaterialsWithoutAlert(materials)).toEqual([materials[0], materials[1]]);
    });
});

describe('describeAlertThreshold', () => {
    it.each([
        [1, 6, 'm', 'Warn when less than 1 pack (6 m) is left.'],
        [1.5, 6, 'm', 'Warn when less than 1.5 packs (9 m) is left.'],
        [2, 50, 'pcs', 'Warn when less than 2 packs (100 pcs) is left.'],
        [1, undefined, 'm', 'Warn when less than 1 pack is left.'],
        [0, 6, 'm', 'No alert set: this material will never show as running low.'],
        [undefined, 6, 'm', 'No alert set: this material will never show as running low.'],
    ])('threshold %s with a pack of %s %s reads "%s"', (threshold, packSize, unit, expected) => {
        expect(describeAlertThreshold(threshold, packSize, unit)).toBe(expected);
    });
});
