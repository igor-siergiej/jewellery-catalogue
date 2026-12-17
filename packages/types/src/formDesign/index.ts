import { z } from 'zod';

import { DesignType } from '../design/enum';
import { requiredMaterialSchema } from '../requiredMaterial';
import { designVariantSchema, variationGroupSchema } from '../variationGroup';

export const formDesignSchema = z
    .object({
        name: z.string().min(1, 'Please enter the design name').trim(),
        timeRequired: z.string().min(1, 'Please enter the time required'),
        materials: z.array(requiredMaterialSchema),
        images: z
            .array(z.union([z.instanceof(File), z.string()]))
            .optional()
            .default([]),
        diagramImages: z
            .array(z.union([z.instanceof(File), z.string()]))
            .optional()
            .default([]),
        makingNotes: z.string().optional().default(''),
        // Required, but checked in superRefine: a missing value is not a type error, so it cannot stop the
        // cross-field checks below from running and reporting every problem on the form at once.
        sellingPrice: z
            .number({ message: 'Please enter the selling price' })
            .nonnegative('Selling price must be 0 or greater')
            .optional(),
        suggestedPrice: z.number().optional(),
        description: z.string(),
        totalMaterialCosts: z.number(),
        lowStockThreshold: z.number().int().nonnegative().optional(),
        variationGroups: z.array(variationGroupSchema).optional().default([]),
        variants: z.array(designVariantSchema).optional().default([]),
        designType: z.enum(DesignType).optional(),
        catalogueOnly: z.boolean().optional().default(false),
    })
    .superRefine((data, ctx) => {
        if (data.sellingPrice === undefined) {
            ctx.addIssue({ code: 'custom', message: 'Please enter the selling price', path: ['sellingPrice'] });
        }

        const hasSharedMaterials = data.materials.length > 0;
        const hasVariationGroups = data.variationGroups && data.variationGroups.length > 0;

        if (!hasSharedMaterials && !hasVariationGroups) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: 'Please add at least one material or variation group',
                path: ['materials'],
            });
        }
    });

export type FormDesign = z.infer<typeof formDesignSchema>;
