import type { Design, ProducibleSummary } from '@jewellery-catalogue/types';

import { type EtsyStatus, getEtsyStatus } from '@/lib/etsyStatus';
import { isLowStockDesign, isLowStockVariant } from '@/utils/lowStock';

export type StockSeverity = 'out' | 'low' | 'ok';

export interface StockRow {
    design: Design;
    inStock: number;
    canMake: number | null;
    severity: StockSeverity;
    problemVariants: { name: string; inStock: number }[];
    etsy: EtsyStatus;
}

const SEVERITY_ORDER: Record<StockSeverity, number> = { out: 0, low: 1, ok: 2 };

/** Name a variant line explicitly so it never reads like a material shortage. */
export const variantStockLine = (v: { name: string; inStock: number }) => `Variant ${v.name} · ${v.inStock} made`;

function buildRow(design: Design, producible: Map<string, ProducibleSummary>, makeToOrder: boolean): StockRow {
    const variants = design.variants ?? [];
    const inStock = variants.length ? variants.reduce((sum, v) => sum + v.totalQuantity, 0) : design.totalQuantity;
    const low = isLowStockDesign(design);
    // Selling make-to-order, nothing is "out of stock": zero on the shelf is normal, so only an alert can flag it.
    const severity: StockSeverity = !makeToOrder && inStock === 0 ? 'out' : low ? 'low' : 'ok';

    return {
        design,
        inStock,
        canMake: producible.get(design.id)?.canMake ?? null,
        severity,
        problemVariants: variants
            .filter((v) => isLowStockVariant(design, v))
            .map((v) => ({ name: v.name, inStock: v.totalQuantity })),
        etsy: getEtsyStatus(design),
    };
}

export function buildStockRows(
    designs: Design[],
    producible: Map<string, ProducibleSummary>,
    makeToOrder = false
): StockRow[] {
    return designs
        .map((design) => buildRow(design, producible, makeToOrder))
        .sort(
            (a, b) =>
                SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
                a.design.name.localeCompare(b.design.name, undefined, { sensitivity: 'base' })
        );
}
