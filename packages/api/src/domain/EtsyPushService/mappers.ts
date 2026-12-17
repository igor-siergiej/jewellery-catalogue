import {
    type Design,
    type DesignVariant,
    htmlToPlainText,
    type RequiredMaterial,
    type VariationGroup,
} from '@jewellery-catalogue/types';

import type { EtsyDraftListingInput, EtsyInventoryProduct } from '../EtsyClient';

export const renderDescriptionTemplate = (
    template: string,
    design: { description: string; materials: RequiredMaterial[] }
): string => {
    const materialsList = design.materials.map((m) => m.name).join(', ');

    return template
        .replace(/\{description\}/g, htmlToPlainText(design.description))
        .replace(/\{materials\}/g, materialsList);
};

export const buildDraftListingInput = (args: {
    design: Pick<Design, 'totalQuantity'>;
    title: string;
    description: string;
    tags: string[];
    price: number;
    taxonomyId: number;
    shippingProfileId: number;
    readinessStateId: number;
}): EtsyDraftListingInput => ({
    title: args.title,
    description: args.description,
    tags: args.tags,
    price: args.price,
    quantity: Math.max(1, args.design.totalQuantity),
    whoMade: 'i_did',
    whenMade: 'made_to_order',
    isSupply: false,
    taxonomyId: args.taxonomyId,
    shippingProfileId: args.shippingProfileId,
    readinessStateId: args.readinessStateId,
});

export const buildInventoryProducts = (variants: DesignVariant[], groups: VariationGroup[]): EtsyInventoryProduct[] =>
    variants.map((variant) => {
        const propertyValues = groups
            .map((group) => {
                const option = group.options.find((o) => variant.optionIds.includes(o.id));

                return option
                    ? {
                          propertyName: group.etsyProperty ?? group.name,
                          values: [option.etsyValue ?? option.material.name],
                      }
                    : null;
            })
            .filter((pv): pv is { propertyName: string; values: string[] } => pv !== null);

        return {
            propertyValues,
            offering: { price: variant.sellingPrice, quantity: variant.totalQuantity, isEnabled: true },
        };
    });
