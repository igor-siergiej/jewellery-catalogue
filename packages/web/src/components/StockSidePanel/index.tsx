import type { Material } from '@jewellery-catalogue/types';
import { type ReactNode, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';

import { Checkbox } from '@/components/ui/checkbox';
import { LISTINGS_PAGE, SHOPPING_LIST_PAGE } from '@/constants/routes';
import { EVENTS, track } from '@/utils/analytics';
import { namesOf } from '@/utils/analytics/describe';
import { useShoppingList } from '@/utils/shoppingList';

interface StockSidePanelProps {
    notOnEtsyCount: number;
    unlinkedListingsCount: number | null;
    lowMaterials: Material[] | undefined;
}

const Count = ({ children }: { children: ReactNode }) => (
    <span className="inline-flex min-w-7 items-center justify-center rounded-md bg-primary px-2 py-0.5 text-sm font-semibold text-primary-foreground">
        {children}
    </span>
);

const Panel = ({ title, count, children }: { title: string; count?: number; children: ReactNode }) => (
    <section className="space-y-2 rounded-md border bg-card p-4">
        <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold">{title}</h2>
            {count !== undefined && <Count>{count}</Count>}
        </div>
        {children}
    </section>
);

const panelLink = 'inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline md:min-h-0';

export const StockSidePanel = ({ notOnEtsyCount, unlinkedListingsCount, lowMaterials }: StockSidePanelProps) => {
    const lastReported = useRef<string | null>(null);
    const shoppingList = useShoppingList();

    // Once per distinct list of low materials, not per render.
    useEffect(() => {
        if (!lowMaterials) return;
        const names = namesOf(lowMaterials);

        if (lastReported.current === names) return;
        lastReported.current = names;
        track(EVENTS.lowStockMaterialsShown, { count: lowMaterials.length, names });
    }, [lowMaterials]);

    return (
        <div className="space-y-4">
            <Panel title="Not on Etsy yet" count={notOnEtsyCount}>
                <Link to="/designs?etsy=none" className={panelLink}>
                    Review
                </Link>
            </Panel>
            {unlinkedListingsCount !== null && (
                <Panel title="Unlinked Etsy listings" count={unlinkedListingsCount}>
                    <Link to={LISTINGS_PAGE.route} className={panelLink}>
                        Link
                    </Link>
                </Panel>
            )}
            <Panel title="Running low" count={lowMaterials?.length}>
                {lowMaterials === undefined ? null : lowMaterials.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No materials below their threshold.</p>
                ) : (
                    <ul className="space-y-1 text-sm">
                        {lowMaterials.map((m) => {
                            const onList = shoppingList.entries.some((e) => e.materialId === m.id);

                            return (
                                <li key={m.id} className="flex items-center gap-2">
                                    <Checkbox
                                        id={`shop-${m.id}`}
                                        checked={onList}
                                        onCheckedChange={(checked) => {
                                            const details = {
                                                materialId: m.id,
                                                materialName: m.name,
                                                source: 'running_low' as const,
                                            };

                                            if (checked) {
                                                track(EVENTS.shoppingListMaterialAdded, details);
                                                shoppingList.addMaterials([m.id]);
                                            } else {
                                                track(EVENTS.shoppingListMaterialRemoved, details);
                                                shoppingList.removeMaterial(m.id);
                                            }
                                        }}
                                    />
                                    <label htmlFor={`shop-${m.id}`} className="min-w-0 flex-1 truncate" title={m.name}>
                                        {m.name}
                                    </label>
                                </li>
                            );
                        })}
                    </ul>
                )}
                <Link to={SHOPPING_LIST_PAGE.route} className={panelLink}>
                    Shopping list{shoppingList.entries.length > 0 ? ` (${shoppingList.entries.length})` : ''}
                </Link>
            </Panel>
        </div>
    );
};
