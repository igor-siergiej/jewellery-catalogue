export type { RequiredMaterial as RequiredMaterialLegacy } from '../requiredMaterial';

import z from 'zod';

import { etsyListingSchema } from '../etsyListing';
import { requiredMaterialSchema } from '../requiredMaterial';
import { designVariantSchema, variationGroupSchema } from '../variationGroup';
import { DesignType } from './enum';

export { DesignType } from './enum';

export const etsyListingStateSchema = z.enum(['draft', 'active', 'inactive']);

export type EtsyListingState = z.infer<typeof etsyListingStateSchema>;

export const designEtsySchema = z.object({
    listingId: z.number(),
    state: etsyListingStateSchema,
    lastPushedAt: z.number().nullable(),
    pushIncomplete: z.boolean().optional(),
    imageUrls: z.array(z.string()).optional(),
    // The listing's price on Etsy when last read, to flag a design priced differently.
    listingPrice: z.number().optional(),
});

export type DesignEtsy = z.infer<typeof designEtsySchema>;

export const designSchema = z.object({
    id: z.string(),
    userId: z.string(),
    name: z.string(),
    timeRequired: z.string(),
    materials: z.array(requiredMaterialSchema),
    imageIds: z.array(z.string()),
    diagramImageIds: z.array(z.string()).default([]),
    makingNotes: z.string().default(''),
    // What the design sells for: the linked Etsy listing's price, otherwise set by hand. Never written by a recalculation.
    sellingPrice: z.number(),
    // The formula price (materials + time at the hourly wage, plus the profit margin), recomputed freely.
    suggestedPrice: z.number().optional(),
    description: z.string(),
    totalMaterialCosts: z.number(),
    dateAdded: z.date(),
    totalQuantity: z.number().default(0),
    lowStockThreshold: z.number().int().nonnegative().optional(),
    variationGroups: z.array(variationGroupSchema).optional(),
    variants: z.array(designVariantSchema).optional(),
    designType: z.enum(DesignType).optional(),
    etsy: designEtsySchema.optional(),
    etsyListing: etsyListingSchema.optional(),
    favourite: z.boolean().optional(),
    // True once the seller has chosen this design's short name, so a name equal to its Etsy title is not suggested again.
    shortNameReviewed: z.boolean().optional(),
    catalogueOnly: z.boolean().optional(),
    // Etsy transaction ids already deducted from stock, so a sale is never applied twice.
    etsySaleIds: z.array(z.number()).optional(),
});

export type Design = z.infer<typeof designSchema>;

/**
 * Whether a design's `timeRequired` ("HH:MM") says nothing about how long it takes. `00:00` is what an
 * imported design is stored with, so it means "not filled in", never "takes no time".
 */
export const isTimeRequiredMissing = (timeRequired: string | undefined): boolean => {
    const [hours, minutes] = (timeRequired ?? '').split(':').map((part) => Number.parseInt(part, 10));

    return !((hours || 0) > 0 || (minutes || 0) > 0);
};
