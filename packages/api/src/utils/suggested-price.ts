import type { Design } from '@jewellery-catalogue/types';

export const DEFAULT_HOURLY_WAGE = 10;
export const DEFAULT_PROFIT_MARGIN = 15;

function parseTimeToHours(timeRequired: string): number {
    const [hoursStr, minutesStr] = timeRequired.split(':');
    const hours = parseInt(hoursStr, 10);
    const minutes = parseInt(minutesStr, 10);

    if (Number.isNaN(hours) || Number.isNaN(minutes)) return 0;

    return hours + minutes / 60;
}

/** The formula price: (materials + time x hourly wage) x (1 + profit margin). */
export function calcSuggestedPrice(
    materialsCost: number,
    timeRequired: string,
    hourlyWage: number,
    profitMargin: number
): number {
    const labour = parseTimeToHours(timeRequired) * hourlyWage;

    return parseFloat(((materialsCost + labour) * (1 + profitMargin / 100)).toFixed(2));
}

/** The design with its own and its variants' suggested price recomputed; selling prices are never touched. */
export function withSuggestedPrices(design: Design, hourlyWage: number, profitMargin: number): Design {
    const suggest = (materialsCost: number) =>
        calcSuggestedPrice(materialsCost, design.timeRequired, hourlyWage, profitMargin);

    return {
        ...design,
        suggestedPrice: suggest(design.totalMaterialCosts),
        ...(design.variants
            ? { variants: design.variants.map((v) => ({ ...v, suggestedPrice: suggest(v.totalMaterialCosts) })) }
            : {}),
    };
}
