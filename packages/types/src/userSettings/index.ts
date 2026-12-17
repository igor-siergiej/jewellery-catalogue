import { z } from 'zod';

export const userSettingsSchema = z.object({
    userId: z.string(),
    hourlyWage: z.number().nonnegative(),
    profitMargin: z.number().nonnegative(),
    etsyDescriptionTemplate: z.string(),
    etsyTaxonomyMap: z.record(z.string(), z.number()),
    etsyShippingProfileId: z.number().nullable(),
    makeToOrder: z.boolean().optional(),
    // Etsy listings the seller chose not to link, hidden from the Needs linking panel and the Stock count.
    ignoredEtsyListingIds: z.array(z.number().int()).optional(),
});

export type UserSettings = z.infer<typeof userSettingsSchema>;
