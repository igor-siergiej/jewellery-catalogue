import { z } from 'zod';

import { requiredMaterialSchema } from '../requiredMaterial';

export const variationOptionSchema = z.object({
    id: z.string(),
    material: requiredMaterialSchema,
    // The value Etsy shows for this option (e.g. "Gold"), when it differs from the material name.
    etsyValue: z.string().min(1).optional(),
});

export const variationGroupSchema = z.object({
    id: z.string(),
    name: z.string().min(1),
    // The Etsy variation property (e.g. "Color"), when it differs from the group name.
    etsyProperty: z.string().min(1).optional(),
    required: z.number().default(0),
    options: z.array(variationOptionSchema),
});

export const designVariantSchema = z.object({
    id: z.string(),
    optionIds: z.array(z.string()),
    name: z.string(),
    totalQuantity: z.number().default(0),
    totalMaterialCosts: z.number(),
    sellingPrice: z.number(),
    suggestedPrice: z.number().optional(),
    lowStockThreshold: z.number().int().nonnegative().optional(),
});

export type VariationOption = z.infer<typeof variationOptionSchema>;

export type VariationGroup = z.infer<typeof variationGroupSchema>;

export type DesignVariant = z.infer<typeof designVariantSchema>;
