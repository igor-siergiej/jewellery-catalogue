import { type DesignVariant, isTimeRequiredMissing, type Material } from '@jewellery-catalogue/types';
import { useEffect } from 'react';
import type { UseFormReturn } from 'react-hook-form';

import { useUserSettings } from '../../hooks/useUserSettings';
import { getTotalMaterialCosts } from '../../utils/getPriceOfMaterials';
import { getWageCosts } from '../../utils/getWageCost';
import { computeVariants } from '../VariationGroupBuilder';
import type { AddDesignFormData } from './types';

const NO_VARIANTS: DesignVariant[] = [];

interface DesignPricingOptions {
    mode: 'create' | 'edit';
    /** The linked Etsy listing sets the selling price, so the form never changes it. */
    sellingPriceFromEtsy: boolean;
}

/**
 * Keeps totalMaterialCosts and the suggested price in step with materials, time, variations and the user's
 * rates. The selling price is the seller's: a new design starts at the suggestion until it is edited, a
 * design with variations sells from its cheapest variant, and an existing design's is never recalculated.
 */
export function useDesignPricing(
    form: UseFormReturn<AddDesignFormData>,
    materials: Material[] | undefined,
    { mode, sellingPriceFromEtsy }: DesignPricingOptions
) {
    const { hourlyWage, profitMargin } = useUserSettings();
    const selectedMaterials = form.watch('materials');
    const currentTimeRequired = form.watch('timeRequired');
    const variationGroups = form.watch('variationGroups') ?? [];
    const storedVariants = form.watch('variants') ?? NO_VARIANTS;

    useEffect(() => {
        if (!materials) return;

        const materialsCost = selectedMaterials.length > 0 ? getTotalMaterialCosts(selectedMaterials, []) : 0;
        const rawWage = getWageCosts(currentTimeRequired) * hourlyWage;
        const timeSpentCost = Number.isFinite(rawWage) ? parseFloat(rawWage.toFixed(2)) : 0;
        const subtotal = materialsCost + timeSpentCost;
        // With no making time the labour is unknown, so there is no suggestion to compute.
        const timeMissing = isTimeRequiredMissing(currentTimeRequired);
        const formulaPrice = parseFloat((subtotal * (1 + profitMargin / 100)).toFixed(2));

        form.setValue('totalMaterialCosts', materialsCost);

        if (variationGroups.length > 0) {
            const variants = computeVariants(
                variationGroups,
                selectedMaterials,
                hourlyWage,
                profitMargin,
                currentTimeRequired,
                storedVariants
            );

            form.setValue(
                'suggestedPrice',
                timeMissing
                    ? undefined
                    : variants.length > 0
                      ? Math.min(...variants.map((v) => v.suggestedPrice ?? 0))
                      : 0
            );

            if (!sellingPriceFromEtsy) {
                form.setValue(
                    'sellingPrice',
                    variants.length > 0 ? Math.min(...variants.map((v) => v.sellingPrice)) : 0
                );
            }

            return;
        }

        const previousSuggestion = form.getValues('suggestedPrice');
        const selling = form.getValues('sellingPrice');
        const suggested = timeMissing ? undefined : formulaPrice >= 0 ? formulaPrice : 0;

        form.setValue('suggestedPrice', suggested);

        if (mode === 'create' && suggested !== undefined && (selling === undefined || selling === previousSuggestion)) {
            form.setValue('sellingPrice', suggested);
        }
    }, [
        selectedMaterials,
        currentTimeRequired,
        hourlyWage,
        profitMargin,
        materials,
        variationGroups,
        storedVariants,
        mode,
        sellingPriceFromEtsy,
        form.setValue,
    ]);
}
