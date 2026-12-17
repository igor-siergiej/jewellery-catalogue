import type { Design, Material } from '@jewellery-catalogue/types';

import { getLowStockMaterials } from '@/utils/lowStock';
import { packSizeOf, stockOf, stockUnitOf } from '@/utils/materialAnalytics';

/** One material below its threshold, with what the seller needs to decide whether to buy more. */
export interface LowMaterialLine {
    material: Material;
    /** What is left, in `unit`. */
    left: number;
    unit: 'm' | 'pcs';
    /** What is left, in packs (a part pack counts as a fraction). */
    packsLeft: number;
    /** The alert, in packs. */
    threshold: number;
    /** Designs whose recipe includes the material. */
    designs: Design[];
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The materials below their threshold, the most depleted first. */
export const buildLowMaterialLines = (materials: Material[], designs: Design[]): LowMaterialLine[] =>
    getLowStockMaterials(materials)
        .map((material) => {
            const left = stockOf(material);
            const packSize = packSizeOf(material);

            return {
                material,
                left: round2(left),
                unit: stockUnitOf(material),
                packsLeft: packSize > 0 ? round2(left / packSize) : 0,
                threshold: material.lowStockThreshold ?? 0,
                designs: designs.filter((d) => d.materials.some((m) => m.id === material.id)),
            };
        })
        .sort(
            (a, b) =>
                a.packsLeft - b.packsLeft ||
                a.material.name.localeCompare(b.material.name, undefined, { sensitivity: 'base' })
        );
