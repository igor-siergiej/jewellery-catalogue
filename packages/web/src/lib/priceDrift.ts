import type { Design } from '@jewellery-catalogue/types';

/** Whether the price a design sells for is a different amount from the formula's (to the penny). */
export const sellingPriceDiffers = (sellingPrice: number, suggestedPrice: number | undefined): boolean =>
    suggestedPrice !== undefined && Math.abs(sellingPrice - suggestedPrice) >= 0.005;

/** A design with variants differs when any variant does; one without variants, when the design itself does. */
export const priceDiffersFromSuggestion = (design: Design): boolean =>
    design.variants && design.variants.length > 0
        ? design.variants.some((v) => sellingPriceDiffers(v.sellingPrice, v.suggestedPrice))
        : sellingPriceDiffers(design.sellingPrice, design.suggestedPrice);
