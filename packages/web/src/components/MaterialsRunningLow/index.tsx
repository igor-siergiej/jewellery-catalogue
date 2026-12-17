import { Plus } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';

import { ShoppingListTick } from '@/components/ShoppingListTick';
import { Button } from '@/components/ui/button';
import { SHOPPING_LIST_PAGE, VIEW_DESIGN_PAGE } from '@/constants/routes';
import { useReportLowMaterials } from '@/hooks/useReportLowMaterials';
import type { LowMaterialLine } from '@/lib/lowMaterials';
import { pluralise } from '@/lib/utils';
import { EVENTS, track } from '@/utils/analytics';
import { namesOf } from '@/utils/analytics/describe';
import { useShoppingList } from '@/utils/shoppingList';

const COLUMNS = 'md:grid md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,1.5fr)] md:gap-4';

const MobileLabel = ({ children }: { children: string }) => (
    <span className="text-muted-foreground md:hidden">{children} </span>
);

const UsedIn = ({ line }: { line: LowMaterialLine }) => {
    if (line.designs.length === 0) return <span className="text-muted-foreground">Not used in any design</span>;

    return (
        <>
            {line.designs.map((design, i) => (
                <span key={design.id}>
                    {i > 0 && ', '}
                    <Link
                        to={VIEW_DESIGN_PAGE.getRoute(design.id)}
                        state={{ from: 'home' }}
                        className="hover:underline"
                    >
                        {design.name}
                    </Link>
                </span>
            ))}
        </>
    );
};

/** The Stock page for a seller who makes to order: each material below its threshold, ready to put on the shopping list. */
export const MaterialsRunningLow = ({ lines }: { lines: LowMaterialLine[] }) => {
    const shoppingList = useShoppingList();
    const lowMaterials = useMemo(() => lines.map((l) => l.material), [lines]);
    useReportLowMaterials(lowMaterials);

    const toAdd = lowMaterials.filter((m) => !shoppingList.entries.some((e) => e.materialId === m.id));

    const addAll = () => {
        track(EVENTS.shoppingListRunningLowAdded, { count: toAdd.length, names: namesOf(toAdd) });
        shoppingList.addMaterials(toAdd.map((m) => m.id));
    };

    return (
        <section aria-labelledby="materials-running-low" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="materials-running-low" className="text-xl font-semibold">
                    Materials running low
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                    {lines.length > 0 && (
                        <Button variant="outline" onClick={addAll} disabled={toAdd.length === 0}>
                            <Plus /> Add all to shopping list
                        </Button>
                    )}
                    <Button variant="link" asChild>
                        <Link to={SHOPPING_LIST_PAGE.route}>
                            Shopping list{shoppingList.entries.length > 0 ? ` (${shoppingList.entries.length})` : ''}
                        </Link>
                    </Button>
                </div>
            </div>

            {lines.length === 0 ? (
                <p className="rounded-md border bg-card p-4 text-sm text-muted-foreground">All materials stocked</p>
            ) : (
                <div className="rounded-md border bg-card">
                    <div
                        aria-hidden
                        className={`hidden border-b py-2 pl-10 pr-3 text-xs font-medium text-muted-foreground ${COLUMNS}`}
                    >
                        <span>Material</span>
                        <span>Left</span>
                        <span>Threshold</span>
                        <span>Used in</span>
                    </div>
                    <ul aria-label="Materials running low" className="divide-y">
                        {lines.map((line) => (
                            <li key={line.material.id} className="flex items-start gap-3 p-3">
                                <div className="flex min-h-6 items-center">
                                    <ShoppingListTick material={line.material} />
                                </div>
                                <div className={`min-w-0 flex-1 space-y-0.5 text-sm ${COLUMNS}`}>
                                    <label
                                        htmlFor={`shop-${line.material.id}`}
                                        className="block break-words font-medium"
                                    >
                                        {line.material.name}
                                    </label>
                                    <p>
                                        <MobileLabel>Left:</MobileLabel>
                                        {line.left} {line.unit} ({pluralise(line.packsLeft, 'pack')})
                                    </p>
                                    <p>
                                        <MobileLabel>Threshold:</MobileLabel>
                                        {pluralise(line.threshold, 'pack')}
                                    </p>
                                    <p className="break-words">
                                        <MobileLabel>Used in:</MobileLabel>
                                        <UsedIn line={line} />
                                    </p>
                                </div>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </section>
    );
};
