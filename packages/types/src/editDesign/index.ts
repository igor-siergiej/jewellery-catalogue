import { z } from 'zod';

import { DesignType } from '../design/enum';
import { requiredMaterialSchema } from '../requiredMaterial';
import { designVariantSchema, variationGroupSchema } from '../variationGroup';

export const editDesignSchema = z.object({
    name: z.string().min(1, 'Please enter the design name').optional(),
    timeRequired: z.string().min(1, 'Please enter the time required').optional(),
    materials: z.array(requiredMaterialSchema).optional(),
    sellingPrice: z.number().positive('Selling price must be greater than 0').optional(),
    suggestedPrice: z.number().optional(),
    description: z.string().optional(),
    totalMaterialCosts: z.number().optional(),
    lowStockThreshold: z.number().int().nonnegative().optional(),
    variationGroups: z.array(variationGroupSchema).optional(),
    variants: z.array(designVariantSchema).optional(),
    designType: z.enum(DesignType).optional(),
    diagramImageIds: z.array(z.string()).optional(),
    makingNotes: z.string().optional(),
    catalogueOnly: z.boolean().optional(),
});

export type EditDesign = z.infer<typeof editDesignSchema>;
