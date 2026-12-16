import { type Design, type DesignVariant, type Material, MaterialType } from '@jewellery-catalogue/types';

import { pluralise } from '@/lib/utils';

function getCurrentPacks(material: Material): number {
    switch (material.type) {
        case MaterialType.WIRE:
        case MaterialType.CHAIN:
            return Math.floor(material.totalLength / material.lengthPerPack);
        case MaterialType.BEAD:
        case MaterialType.EAR_HOOK:
            return Math.floor(material.totalQuantity / material.quantityPerPack);
        default:
            return 0;
    }
}

export function isLowStockMaterial(material: Material): boolean {
    if (material.lowStockThreshold == null) return false;

    return getCurrentPacks(material) < material.lowStockThreshold;
}

export function isLowStockVariant(design: Design, variant: DesignVariant): boolean {
    const threshold = variant.lowStockThreshold ?? design.lowStockThreshold;

    return threshold != null && variant.totalQuantity < threshold;
}

export function isLowStockDesign(design: Design): boolean {
    if (design.variants?.length) {
        return design.variants.some((v) => isLowStockVariant(design, v));
    }

    if (design.lowStockThreshold == null) return false;

    return design.totalQuantity < design.lowStockThreshold;
}

export function getLowStockMaterials(materials: Material[]): Material[] {
    return materials.filter(isLowStockMaterial);
}

/** A material with no alert never shows as running low. A threshold of 0 is a choice, not a missing alert. */
export function hasNoAlert(material: Material): boolean {
    return material.lowStockThreshold == null;
}

export function getMaterialsWithoutAlert(materials: Material[]): Material[] {
    return materials.filter(hasNoAlert);
}

/** What a threshold means in the unit the seller counts the material in. */
export function describeAlertThreshold(
    threshold: number | null | undefined,
    packSize: number | null | undefined,
    unit: string
): string {
    if (threshold == null || Number.isNaN(threshold) || threshold <= 0) {
        return 'No alert set: this material will never show as running low.';
    }

    const packs = pluralise(threshold, 'pack');

    if (!packSize || packSize <= 0) return `Warn when less than ${packs} is left.`;

    return `Warn when less than ${packs} (${Number((threshold * packSize).toFixed(2))} ${unit}) is left.`;
}
