import type { DesignVariant, RequiredMaterial, VariationGroup } from '@jewellery-catalogue/types';

// The materials of the options a variant is made of.
export function resolveVariantMaterials(variant: DesignVariant, groups: VariationGroup[]): RequiredMaterial[] {
    const materials: RequiredMaterial[] = [];

    for (const optionId of variant.optionIds) {
        for (const group of groups) {
            const option = group.options.find((o) => o.id === optionId);

            if (option) {
                materials.push(option.material);
                break;
            }
        }
    }

    return materials;
}
