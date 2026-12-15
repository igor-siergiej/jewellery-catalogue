import { useAuth } from '@imapps/web-utils';
import { useQuery } from '@tanstack/react-query';
import { Copy, Download, Plus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';

import { getMaterialsQuery } from '@/api/endpoints/getMaterials';
import { DesktopOnly, MobileCard, MobileCardList } from '@/components/MobileCardList';
import { StateView } from '@/components/StateView';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EVENTS, track } from '@/utils/analytics';
import { namesOf } from '@/utils/analytics/describe';
import { getLowStockMaterials } from '@/utils/lowStock';
import { type ShoppingListLine, toLines, useShoppingList } from '@/utils/shoppingList';

const SELECT_CLASS =
    'h-11 w-full cursor-pointer rounded-md border border-input bg-card px-3 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring md:h-9';

const money = (value: number) => `£${value.toFixed(2)}`;
const amount = (line: ShoppingListLine, value: number) => `${value} ${line.unit}`;
const totalOf = (lines: ShoppingListLine[]) => Math.round(lines.reduce((sum, l) => sum + l.cost, 0) * 100) / 100;

const toText = (lines: ShoppingListLine[]) =>
    [
        ...lines.map(
            (l) =>
                `${l.material.name} (${l.material.brand}): ${l.packs} pack(s) of ${amount(l, l.packSize)}, ${money(l.cost)}${l.material.purchaseUrl ? ` - ${l.material.purchaseUrl}` : ''}`
        ),
        `Total: ${money(totalOf(lines))}`,
    ].join('\n');

const csvCell = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;

const toCsv = (lines: ShoppingListLine[]) =>
    [
        [
            'Material',
            'Brand',
            'Unit',
            'In stock',
            'Pack size',
            'Packs to buy',
            'Price per pack',
            'Cost',
            'Purchase URL',
        ],
        ...lines.map((l) => [
            l.material.name,
            l.material.brand,
            l.unit,
            l.inStock,
            l.packSize,
            l.packs,
            l.material.pricePerPack,
            l.cost,
            l.material.purchaseUrl,
        ]),
    ]
        .map((row) => row.map(csvCell).join(','))
        .join('\n');

const downloadCsv = (lines: ShoppingListLine[]) => {
    const url = URL.createObjectURL(new Blob([toCsv(lines)], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'shopping-list.csv';
    link.click();
    URL.revokeObjectURL(url);
};

const MaterialName = ({ line }: { line: ShoppingListLine }) =>
    line.material.purchaseUrl ? (
        <a
            href={line.material.purchaseUrl}
            onClick={() =>
                track(EVENTS.shoppingListMaterialLinkClicked, {
                    materialId: line.material.id,
                    materialName: line.material.name,
                    purchaseUrl: line.material.purchaseUrl,
                    packs: line.packs,
                })
            }
            target="_blank"
            rel="noopener noreferrer"
            title={line.material.name}
            className="text-primary underline-offset-4 hover:underline"
        >
            {line.material.name}
        </a>
    ) : (
        <>{line.material.name}</>
    );

const ShoppingList = () => {
    const { accessToken, login, logout } = useAuth();
    const shoppingList = useShoppingList();
    const [copied, setCopied] = useState(false);
    const [picked, setPicked] = useState('');
    // The packs as they were when the field got focus: changes are reported when it loses focus.
    const packsAtFocus = useRef(new Map<string, number>());

    const materialsQuery = useQuery({
        ...getMaterialsQuery(() => accessToken, login, logout),
        enabled: !!accessToken,
    });

    const materials = materialsQuery.data;

    if (materialsQuery.isError) {
        return (
            <div className="p-4 md:p-6">
                <StateView kind="error" what="your materials" onRetry={() => materialsQuery.refetch()} />
            </div>
        );
    }

    if (!materials) {
        return (
            <div className="p-4 md:p-6">
                <StateView kind="loading" what="your materials" />
            </div>
        );
    }

    const lines = toLines(shoppingList.entries, materials);
    const onList = new Set(lines.map((l) => l.material.id));
    const addable = materials.filter((m) => !onList.has(m.id));
    const lowToAdd = getLowStockMaterials(materials).filter((m) => !onList.has(m.id));

    const addPicked = () => {
        const material = addable.find((m) => m.id === picked);

        if (!material) return;
        track(EVENTS.shoppingListMaterialAdded, {
            materialId: material.id,
            materialName: material.name,
            source: 'shopping_list',
        });
        shoppingList.addMaterials([material.id]);
        setPicked('');
    };

    const addRunningLow = () => {
        track(EVENTS.shoppingListRunningLowAdded, { count: lowToAdd.length, names: namesOf(lowToAdd) });
        shoppingList.addMaterials(lowToAdd.map((m) => m.id));
    };

    const remove = (line: ShoppingListLine) => {
        track(EVENTS.shoppingListMaterialRemoved, {
            materialId: line.material.id,
            materialName: line.material.name,
            source: 'shopping_list',
        });
        shoppingList.removeMaterial(line.material.id);
    };

    const handleCopy = async () => {
        await navigator.clipboard.writeText(toText(lines));
        track(EVENTS.shoppingListCopied, { lineCount: lines.length, totalCost: totalOf(lines) });
        setCopied(true);
    };

    const packsField = (line: ShoppingListLine) => (
        <Input
            type="number"
            min={1}
            step={1}
            aria-label={`Packs of ${line.material.name}`}
            className="h-11 w-24 md:h-9"
            value={line.packs}
            onFocus={() => packsAtFocus.current.set(line.material.id, line.packs)}
            onBlur={() => {
                const from = packsAtFocus.current.get(line.material.id);

                if (from !== undefined && from !== line.packs) {
                    track(EVENTS.shoppingListPacksChanged, {
                        materialId: line.material.id,
                        materialName: line.material.name,
                        from,
                        to: line.packs,
                    });
                }
            }}
            onChange={(e) => {
                const packs = Math.floor(Number(e.target.value));

                if (packs >= 1) {
                    setCopied(false);
                    shoppingList.setPacks(line.material.id, packs);
                }
            }}
        />
    );

    return (
        <div className="space-y-6 p-4 md:p-6">
            <div>
                <h1 className="font-display text-3xl font-semibold">Shopping list</h1>
                <p className="text-sm text-muted-foreground">
                    The materials you plan to buy. Tick materials under Running low on the stock page, or add any
                    material here.
                </p>
            </div>

            <section aria-labelledby="add-heading" className="space-y-3 rounded-lg border bg-card p-4">
                <h2 id="add-heading" className="text-base font-semibold">
                    Add materials
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                    <div className="space-y-1.5">
                        <Label htmlFor="add-material">Material</Label>
                        <select
                            id="add-material"
                            className={SELECT_CLASS}
                            value={picked}
                            onChange={(e) => setPicked(e.target.value)}
                            disabled={addable.length === 0}
                        >
                            <option value="">
                                {addable.length === 0 ? 'Every material is on the list' : 'Choose…'}
                            </option>
                            {addable.map((m) => (
                                <option key={m.id} value={m.id}>
                                    {m.name}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button variant="outline" onClick={addPicked} disabled={!picked}>
                            <Plus className="h-4 w-4" /> Add material
                        </Button>
                        {lowToAdd.length > 0 && (
                            <Button variant="outline" onClick={addRunningLow}>
                                <Plus className="h-4 w-4" /> Add all running low ({lowToAdd.length})
                            </Button>
                        )}
                    </div>
                </div>
            </section>

            {lines.length === 0 ? (
                <StateView
                    kind="empty"
                    title="Nothing on the list yet"
                    body="Add a material above, or tick one under Running low on the stock page."
                />
            ) : (
                <section data-testid="shopping-list-result" className="space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <h2 className="text-base font-semibold">Estimated cost {money(totalOf(lines))}</h2>
                        <div className="flex flex-wrap gap-2">
                            <Button variant="outline" onClick={handleCopy}>
                                <Copy className="h-4 w-4" /> {copied ? 'Copied' : 'Copy'}
                            </Button>
                            <Button
                                variant="outline"
                                onClick={() => {
                                    track(EVENTS.shoppingListCsvDownloaded, {
                                        lineCount: lines.length,
                                        totalCost: totalOf(lines),
                                    });
                                    downloadCsv(lines);
                                }}
                            >
                                <Download className="h-4 w-4" /> Download CSV
                            </Button>
                        </div>
                    </div>
                    <MobileCardList>
                        {lines.map((line) => (
                            <MobileCard
                                key={line.material.id}
                                title={<MaterialName line={line} />}
                                facts={[
                                    { label: 'In stock', value: amount(line, line.inStock) },
                                    { label: 'Pack', value: amount(line, line.packSize) },
                                    { label: 'Packs', value: packsField(line) },
                                    { label: 'Cost', value: money(line.cost) },
                                ]}
                                actions={
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="size-11"
                                        aria-label={`Remove ${line.material.name}`}
                                        onClick={() => remove(line)}
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                }
                            />
                        ))}
                    </MobileCardList>
                    <DesktopOnly className="rounded-md border bg-card">
                        <Table className="min-w-[44rem] table-fixed">
                            <TableHeader>
                                <TableRow className="hover:bg-transparent">
                                    <TableHead className="px-3">Material</TableHead>
                                    <TableHead data-numeric className="w-28 px-3">
                                        In stock
                                    </TableHead>
                                    <TableHead data-numeric className="w-28 px-3">
                                        Pack
                                    </TableHead>
                                    <TableHead data-numeric className="w-32 px-3">
                                        Packs to buy
                                    </TableHead>
                                    <TableHead data-numeric className="w-24 px-3">
                                        Cost
                                    </TableHead>
                                    <TableHead className="w-14 px-3">
                                        <span className="sr-only">Remove</span>
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {lines.map((line) => (
                                    <TableRow key={line.material.id}>
                                        <TableCell data-name title={line.material.name} className="px-3 font-medium">
                                            <MaterialName line={line} />
                                        </TableCell>
                                        <TableCell data-numeric className="px-3">
                                            {amount(line, line.inStock)}
                                        </TableCell>
                                        <TableCell data-numeric className="px-3">
                                            {amount(line, line.packSize)}
                                        </TableCell>
                                        <TableCell data-numeric className="px-3">
                                            {packsField(line)}
                                        </TableCell>
                                        <TableCell data-numeric className="px-3">
                                            {money(line.cost)}
                                        </TableCell>
                                        <TableCell className="px-3">
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="size-9"
                                                aria-label={`Remove ${line.material.name}`}
                                                onClick={() => remove(line)}
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </DesktopOnly>
                </section>
            )}
        </div>
    );
};

export default ShoppingList;
