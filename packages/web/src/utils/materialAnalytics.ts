import { type FormMaterial, type Material, MaterialType } from '@jewellery-catalogue/types';

/** A material, as the material events name it. */
export interface MaterialRef {
    materialId: string;
    materialName: string;
}

/** What the created / deleted events carry: the material as the catalogue records it. */
export interface MaterialDetails extends MaterialRef {
    materialType: string;
    brand: string;
    materialCode?: string;
    purchaseUrl?: string;
    pricePerPack?: number;
    /** Length (wire, chain) or pieces (beads, ear hooks) in one pack. */
    packSize?: number;
    /** Total length or pieces in stock. */
    quantity?: number;
    lowStockThreshold?: number;
}

/** Total stock as the user counts it: length for wire and chain, pieces for beads and ear hooks. */
export const stockOf = (material: Material): number =>
    material.type === MaterialType.BEAD || material.type === MaterialType.EAR_HOOK
        ? material.totalQuantity
        : material.totalLength;

/** Length (wire, chain) or pieces (beads, ear hooks) in one pack. */
export const packSizeOf = (material: Material): number =>
    material.type === MaterialType.BEAD || material.type === MaterialType.EAR_HOOK
        ? material.quantityPerPack
        : material.lengthPerPack;

/** The unit the seller counts the material in: metres for wire and chain, pieces for beads and ear hooks. */
export const stockUnitOf = (material: Material): 'm' | 'pcs' =>
    material.type === MaterialType.BEAD || material.type === MaterialType.EAR_HOOK ? 'pcs' : 'm';

export const describeMaterial = (material: Material): MaterialDetails => ({
    materialId: material.id,
    materialName: material.name,
    materialType: material.type,
    brand: material.brand,
    materialCode: material.materialCode,
    purchaseUrl: material.purchaseUrl,
    pricePerPack: material.pricePerPack,
    packSize: packSizeOf(material),
    quantity: stockOf(material),
    lowStockThreshold: material.lowStockThreshold,
});

/** The add-material form values: `length` / `quantity` is per pack and `packs` says how many were bought. */
export const describeNewMaterial = (data: FormMaterial) => {
    const packSize = 'length' in data ? data.length : data.quantity;

    return {
        materialName: data.name,
        materialType: data.type,
        brand: data.brand,
        materialCode: data.materialCode,
        purchaseUrl: data.purchaseUrl,
        pricePerPack: data.pricePerPack,
        packSize,
        packs: data.packs,
        quantity: packSize * data.packs,
        lowStockThreshold: data.lowStockThreshold,
    };
};

/** Name of a design variant by id, for events that name the variant. */
export const variantName = (
    design: { variants?: ReadonlyArray<{ id: string; name: string }> },
    variantId: string | undefined
): string | undefined => design.variants?.find((v) => v.id === variantId)?.name;

/** Profit over what the design costs to make (materials plus labour), as a percentage of that cost. */
export const describeMargin = (price: number, materialCost: number, labourCost: number) => {
    const totalCost = parseFloat((materialCost + labourCost).toFixed(2));
    const profitAmount = parseFloat((price - totalCost).toFixed(2));

    return {
        totalCost,
        profitAmount,
        marginPercent: totalCost > 0 ? parseFloat(((profitAmount / totalCost) * 100).toFixed(1)) : 0,
    };
};
