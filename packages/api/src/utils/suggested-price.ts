import { type Design, isTimeRequiredMissing } from '@jewellery-catalogue/types';

export const DEFAULT_HOURLY_WAGE = 10;
export const DEFAULT_PROFIT_MARGIN = 15;

function parseTimeToHours(timeRequired: string): number {
    const [hoursStr, minutesStr] = timeRequired.split(':');
    const hours = parseInt(hoursStr, 10);
    const minutes = parseInt(minutesStr, 10);

    if (Number.isNaN(hours) || Number.isNaN(minutes)) return 0;

    return hours + minutes / 60;
}

/**
 * The formula price: (materials + time x hourly wage) x (1 + profit margin). A design with no making
 * time (`00:00`) has no suggestion: its labour is unknown, not free.
 */
export function calcSuggestedPrice(
    materialsCost: number,
    timeRequired: string,
    hourlyWage: number,
    profitMargin: number
): number | undefined {
    if (isTimeRequiredMissing(timeRequired)) return undefined;

    const labour = parseTimeToHours(timeRequired) * hourlyWage;

    return parseFloat(((materialsCost + labour) * (1 + profitMargin / 100)).toFixed(2));
}

// Left out rather than set to undefined: a replace would store an explicit undefined as null.
function withSuggestion<T extends { suggestedPrice?: number }>(item: T, suggestedPrice: number | undefined): T {
    const { suggestedPrice: _stale, ...rest } = item;

    return (suggestedPrice === undefined ? rest : { ...rest, suggestedPrice }) as T;
}

/** The design with its own and its variants' suggested price recomputed; selling prices are never touched. */
export function withSuggestedPrices(design: Design, hourlyWage: number, profitMargin: number): Design {
    const suggest = (materialsCost: number) =>
        calcSuggestedPrice(materialsCost, design.timeRequired, hourlyWage, profitMargin);

    return {
        ...withSuggestion(design, suggest(design.totalMaterialCosts)),
        ...(design.variants
            ? { variants: design.variants.map((v) => withSuggestion(v, suggest(v.totalMaterialCosts))) }
            : {}),
    };
}

/** A design with no making time carries no suggested price, whatever a client or an earlier save left on it. */
export function withoutSuggestionsWhenTimeMissing(design: Design): Design {
    if (!isTimeRequiredMissing(design.timeRequired)) return design;

    return {
        ...withSuggestion(design, undefined),
        ...(design.variants ? { variants: design.variants.map((v) => withSuggestion(v, undefined)) } : {}),
    };
}
