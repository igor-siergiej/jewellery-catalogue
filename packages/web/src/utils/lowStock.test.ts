import { type Material, MaterialType } from '@jewellery-catalogue/types';
import { describe, expect, it } from 'vite-plus/test';

import { getLowStockMaterials, isLowStockMaterial } from './lowStock';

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
