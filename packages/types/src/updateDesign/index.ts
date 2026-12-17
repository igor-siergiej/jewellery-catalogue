import { z } from 'zod';

export const updateDesignSchema = z.object({
    name: z.string().min(1, 'Please enter the design name').optional(),
    description: z.string().min(1, 'Please enter the description').optional(),
    timeRequired: z.string().min(1, 'Please enter the time required').optional(),
    sellingPrice: z.number().positive('Selling price must be greater than 0').optional(),
    addQuantity: z.number().int().positive('Quantity must be at least 1').optional(),
    totalQuantity: z.number().int().nonnegative('Quantity cannot be negative').optional(),
    variantId: z.string().optional(),
    favourite: z.boolean().optional(),
});

export type UpdateDesign = z.infer<typeof updateDesignSchema>;
