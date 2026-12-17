import type { FormDesign } from '@jewellery-catalogue/types';

import { namesOf } from './describe';

const plainTextLength = (html: string | undefined): number => (html ?? '').replace(/<[^>]*>/g, '').trim().length;

/** The full field set of a design form as the created / updated events report it. */
export const designFields = (form: Partial<FormDesign>) => ({
    designName: form.name ?? '',
    designType: form.designType,
    price: form.sellingPrice,
    timeRequired: form.timeRequired,
    totalMaterialCosts: form.totalMaterialCosts,
    materialNames: namesOf(form.materials),
    materialCount: form.materials?.length ?? 0,
    imageCount: form.images?.length ?? 0,
    variantCount: form.variants?.length ?? 0,
    catalogueOnly: form.catalogueOnly,
    lowStockThreshold: form.lowStockThreshold,
    descriptionLength: plainTextLength(form.description),
    makingNotesLength: (form.makingNotes ?? '').length,
});
