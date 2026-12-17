import { isTimeRequiredMissing } from '@jewellery-catalogue/types';
import { type ReactNode, useEffect, useRef } from 'react';

import { Separator } from '@/components/ui/separator';
import { parseDuration } from '@/lib/duration';

import { EVENTS, track } from '../../utils/analytics';
import { getWageCosts } from '../../utils/getWageCost';
import { describeMargin } from '../../utils/materialAnalytics';

// How long the numbers must hold still before they count as shown, so the form's first
// recalculation is not reported as a margin.
const SETTLE_MS = 1000;

interface PriceBreakdownProps {
    designName: string;
    /** The final price on the form. */
    price: number | undefined;
    materialsCost: number;
    timeRequired: string;
    hourlyWage: number;
    profitMargin: number;
    priceField: ReactNode;
}

const formatTime = (timeRequired: string): string => {
    const { hours, minutes } = parseDuration(timeRequired);
    const parts: string[] = [];

    if (hours > 0) parts.push(`${hours} hr`);

    if (minutes > 0) parts.push(`${minutes} min`);

    return parts.length > 0 ? parts.join(' ') : '0 min';
};

const PriceBreakdown: React.FC<PriceBreakdownProps> = ({
    designName,
    price,
    materialsCost,
    timeRequired,
    hourlyWage,
    profitMargin,
    priceField,
}) => {
    const labourHours = timeRequired ? getWageCosts(timeRequired) : 0;
    const labourCost = parseFloat((labourHours * hourlyWage).toFixed(2));
    const subtotal = parseFloat((materialsCost + labourCost).toFixed(2));
    const profitAmount = parseFloat((subtotal * (profitMargin / 100)).toFixed(2));
    const calculatedPrice = parseFloat((subtotal + profitAmount).toFixed(2));

    const timeDisplay = timeRequired ? formatTime(timeRequired) : '0 min';
    // With no making time the labour is unknown, so there is nothing to calculate and no margin to report.
    const timeMissing = isTimeRequiredMissing(timeRequired);

    const marginShown = useRef(false);

    useEffect(() => {
        if (marginShown.current || timeMissing || price === undefined || (price === 0 && materialsCost === 0)) return;

        const timer = setTimeout(() => {
            marginShown.current = true;
            track(EVENTS.marginShown, {
                designName,
                price,
                materialCost: materialsCost,
                labourCost,
                ...describeMargin(price, materialsCost, labourCost),
                configuredMarginPercent: profitMargin,
                hourlyWage,
                timeRequired,
            });
        }, SETTLE_MS);

        return () => clearTimeout(timer);
    }, [designName, price, materialsCost, labourCost, profitMargin, hourlyWage, timeRequired, timeMissing]);

    return (
        <div className="space-y-4">
            {/* Step-by-step breakdown */}
            <div className="rounded-md border bg-muted/50 p-4 text-sm space-y-2">
                <div className="flex justify-between">
                    <span className="text-muted-foreground">Materials cost</span>
                    <span className="tabular-nums">£{materialsCost.toFixed(2)}</span>
                </div>
                {timeMissing ? (
                    <>
                        <Separator />
                        <div className="flex justify-between font-medium">
                            <span>Calculated price</span>
                            <span data-testid="needs-time">Needs time to make</span>
                        </div>
                    </>
                ) : (
                    <>
                        <div className="flex justify-between">
                            <span className="text-muted-foreground">
                                Labour cost{' '}
                                <span className="text-xs">
                                    ({timeDisplay} × £{hourlyWage}/hr)
                                </span>
                            </span>
                            <span className="tabular-nums">£{labourCost.toFixed(2)}</span>
                        </div>
                        <Separator />
                        <div className="flex justify-between">
                            <span className="text-muted-foreground">Subtotal</span>
                            <span className="tabular-nums">£{subtotal.toFixed(2)}</span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-muted-foreground">Profit ({profitMargin}%)</span>
                            <span className="tabular-nums">+£{profitAmount.toFixed(2)}</span>
                        </div>
                        <Separator />
                        <div className="flex justify-between font-medium">
                            <span>Calculated price</span>
                            <span className="tabular-nums">£{calculatedPrice.toFixed(2)}</span>
                        </div>
                    </>
                )}
            </div>

            {/* Final price field (manually editable override) */}
            {priceField}
        </div>
    );
};

export default PriceBreakdown;
