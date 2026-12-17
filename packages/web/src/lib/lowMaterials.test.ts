import { type Design, type Material, MaterialType } from '@jewellery-catalogue/types';
import { describe, expect, it } from 'vite-plus/test';

import { buildLowMaterialLines } from './lowMaterials';

const bead = (id: string, name: string, totalQuantity: number, lowStockThreshold?: number) =>
    ({
        id,
        name,
        type: MaterialType.BEAD,
        totalQuantity,
        quantityPerPack: 50,
        lowStockThreshold,
    }) as unknown as Material;

const wire = (id: string, name: string, totalLength: number, lowStockThreshold?: number) =>
    ({ id, name, type: MaterialType.WIRE, totalLength, lengthPerPack: 2, lowStockThreshold }) as unknown as Material;

const design = (id: string, name: string, materialIds: string[]) =>
    ({ id, name, materials: materialIds.map((m) => ({ id: m })) }) as unknown as Design;

describe('buildLowMaterialLines', () => {
    it('keeps only materials below their threshold and reads beads in pieces, wire in metres', () => {
        const lines = buildLowMaterialLines(
            [
                bead('b1', 'Red Bead', 30, 1),
                bead('b2', 'Blue Bead', 100, 1),
                wire('w1', 'Silver Wire', 1.5, 2),
                bead('b3', 'No Alert Bead', 0),
            ],
            []
        );

        expect(lines.map((l) => [l.material.name, l.left, l.unit, l.packsLeft, l.threshold])).toEqual([
            ['Red Bead', 30, 'pcs', 0.6, 1],
            ['Silver Wire', 1.5, 'm', 0.75, 2],
        ]);
    });

    it('names the designs that use each material', () => {
        const lines = buildLowMaterialLines(
            [bead('b1', 'Red Bead', 0, 1)],
            [design('d1', 'Ring', ['b1', 'w1']), design('d2', 'Earrings', ['w1']), design('d3', 'Necklace', ['b1'])]
        );

        expect(lines[0].designs.map((d) => d.name)).toEqual(['Ring', 'Necklace']);
    });

    it('lists the most depleted material first, then by name', () => {
        const lines = buildLowMaterialLines(
            [bead('b1', 'Zed', 10, 2), bead('b2', 'Amy', 10, 2), bead('b3', 'Empty', 0, 2)],
            []
        );

        expect(lines.map((l) => l.material.name)).toEqual(['Empty', 'Amy', 'Zed']);
    });

    it('is empty when nothing is below its threshold', () => {
        expect(buildLowMaterialLines([bead('b1', 'Red Bead', 50, 1)], [])).toEqual([]);
    });
});
