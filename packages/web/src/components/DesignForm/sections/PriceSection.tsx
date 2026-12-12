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

export function PriceSection({ form }: { form: UseFormReturn<AddDesignFormData> }) {
    const { hourlyWage, profitMargin, markupMultiplier, hourlyRate } = useUserSettings();
    const selectedMaterials = form.watch('materials');
    const currentTimeRequired = form.watch('timeRequired');
    const variationGroups = form.watch('variationGroups') ?? [];
    const totalMaterialCosts = form.watch('totalMaterialCosts') ?? 0;
    const hasVariationGroups = variationGroups.length > 0;
    const designName = form.watch('name') ?? '';
    const price = form.watch('price');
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

    // The price field is a manual override: report it once the user leaves the field, not per keystroke.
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
                price={price}
                materialsCost={materialsCost}
                timeRequired={currentTimeRequired}
                hourlyWage={hourlyWage}
                profitMargin={profitMargin}
                priceField={
                    hasVariationGroups ? (
                        <div className="space-y-1">
                            <p className="text-sm font-medium">Final price</p>
                            <p className="text-sm text-muted-foreground">
                                Varies per variant. Each variant's price is shown under Variations.
                            </p>
                        </div>
                    ) : (
                        <FormField
                            control={form.control}
                            name="price"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Final price</FormLabel>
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
                                    <SuggestedPrice
                                        materialsCost={totalMaterialCosts}
                                        timeRequired={currentTimeRequired}
                                        markupMultiplier={markupMultiplier}
                                        hourlyRate={hourlyRate}
                                        onUse={(suggested) => {
                                            track(EVENTS.suggestedPriceUsed, {
                                                designName,
                                                suggested,
                                                from: field.value,
                                            });
                                            field.onChange(suggested);
                                        }}
                                    />
                                    <FormDescription>Calculated above. Edit to override.</FormDescription>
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
