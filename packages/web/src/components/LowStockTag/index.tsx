import { TriangleAlert } from 'lucide-react';

/** Text and icon cue for a material below its low-stock threshold, so the warning never relies on colour alone. */
export function LowStockTag() {
    return (
        <span
            role="img"
            aria-label="Low stock"
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-warning bg-card px-2 py-0.5 text-xs font-medium text-warning"
        >
            <TriangleAlert aria-hidden="true" className="size-3" />
            Low stock
        </span>
    );
}

/** Muted note on a material with no threshold, which can never show as running low. */
export function NoAlertNote() {
    return <span className="shrink-0 whitespace-nowrap text-xs font-normal text-muted-foreground">No alert set</span>;
}
