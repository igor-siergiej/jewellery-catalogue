import { useRef } from 'react';
import type { UseFormReturn } from 'react-hook-form';

import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from '@/components/ui/input-group';

import { useUserSettings } from '../../../hooks/useUserSettings';
import { EVENTS, track } from '../../../utils/analytics';
import { getWageCosts } from '../../../utils/getWageCost';
import { describeMargin } from '../../../utils/materialAnalytics';
import { FormSection } from '../../FormSection';
import PriceBreakdown from '../../PriceBreakdown';
import SuggestedPrice from '../../SuggestedPrice';
import { computeVariants } from '../../VariationGroupBuilder';
import type { AddDesignFormData } from '../types';

export function PriceSection({
    form,
    sellingPriceFromEtsy,
}: {
    form: UseFormReturn<AddDesignFormData>;
    sellingPriceFromEtsy: boolean;
}) {
    const { hourlyWage, profitMargin } = useUserSettings();
    const selectedMaterials = form.watch('materials');
    const currentTimeRequired = form.watch('timeRequired');
    const variationGroups = form.watch('variationGroups') ?? [];
    const totalMaterialCosts = form.watch('totalMaterialCosts') ?? 0;
    const hasVariationGroups = variationGroups.length > 0;
    const designName = form.watch('name') ?? '';
    const sellingPrice = form.watch('sellingPrice');
    const suggestedPrice = form.watch('suggestedPrice');
    const priceAtFocus = useRef<number | undefined>(undefined);

    const materialsCost = (() => {
        if (hasVariationGroups) {
            const variants = computeVariants(
                variationGroups,
                selectedMaterials,
                hourlyWage,
                profitMargin,
                currentTimeRequired
            );

            return variants.length > 0 ? Math.min(...variants.map((v) => v.totalMaterialCosts)) : 0;
        }

        return totalMaterialCosts;
    })();

    const labourCost = parseFloat(
        ((currentTimeRequired ? getWageCosts(currentTimeRequired) : 0) * hourlyWage).toFixed(2)
    );

    // The selling price is set by hand: report it once the user leaves the field, not per keystroke.
    const trackPriceEdited = (to: number | undefined) => {
        const from = priceAtFocus.current;

        if (from === to) return;
        track(EVENTS.designPriceEdited, {
            designName,
            from,
            to,
            materialCost: materialsCost,
            labourCost,
            marginPercent: to === undefined ? undefined : describeMargin(to, materialsCost, labourCost).marginPercent,
        });
    };

    return (
        <FormSection title="Price">
            <PriceBreakdown
                designName={designName}
                price={sellingPrice}
                materialsCost={materialsCost}
                timeRequired={currentTimeRequired}
                hourlyWage={hourlyWage}
                profitMargin={profitMargin}
                priceField={
                    hasVariationGroups ? (
                        <div className="space-y-1">
                            <p className="text-sm font-medium">Selling price</p>
                            <p className="text-sm text-muted-foreground">
                                Varies per variant. Each variant's selling price is shown under Variations.
                            </p>
                        </div>
                    ) : (
                        <FormField
                            control={form.control}
                            name="sellingPrice"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Selling price</FormLabel>
                                    <InputGroup className="max-w-[180px]">
                                        <InputGroupAddon align="inline-start">
                                            <InputGroupText>£</InputGroupText>
                                        </InputGroupAddon>
                                        <FormControl>
                                            <InputGroupInput
                                                type="number"
                                                step="0.01"
                                                placeholder="0.00"
                                                {...field}
                                                disabled={sellingPriceFromEtsy}
                                                value={field.value ?? ''}
                                                onFocus={() => {
                                                    priceAtFocus.current = field.value;
                                                }}
                                                onBlur={() => {
                                                    field.onBlur();
                                                    trackPriceEdited(field.value);
                                                }}
                                                onChange={(e) => {
                                                    const value = e.target.value;
                                                    field.onChange(value === '' ? undefined : Number(value));
                                                }}
                                            />
                                        </FormControl>
                                    </InputGroup>
                                    {sellingPriceFromEtsy ? (
                                        <FormDescription>
                                            Set by the linked Etsy listing. Change the price on Etsy.
                                        </FormDescription>
                                    ) : (
                                        <>
                                            {suggestedPrice === undefined ? (
                                                <p className="text-sm text-muted-foreground">
                                                    No suggestion yet: it needs the time to make.
                                                </p>
                                            ) : (
                                                <SuggestedPrice
                                                    suggested={suggestedPrice}
                                                    onUse={(suggested) => {
                                                        track(EVENTS.suggestedPriceUsed, {
                                                            designName,
                                                            suggested,
                                                            from: field.value,
                                                        });
                                                        field.onChange(suggested);
                                                    }}
                                                />
                                            )}
                                            <FormDescription>
                                                What you charge. The calculated price above is only a suggestion.
                                            </FormDescription>
                                        </>
                                    )}
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                    )
                }
            />
        </FormSection>
    );
}
