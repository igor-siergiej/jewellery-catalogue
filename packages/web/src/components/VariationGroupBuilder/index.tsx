import {
    type DesignVariant,
    isTimeRequiredMissing,
    type Material,
    type RequiredMaterial,
    type VariationGroup,
    type VariationOption,
} from '@jewellery-catalogue/types';
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { MATERIAL_TYPE_LABELS } from '@/lib/materialLabels';
import { pluralise } from '@/lib/utils';
import { EVENTS, track } from '@/utils/analytics';
import { getTotalMaterialCosts } from '@/utils/getPriceOfMaterials';
import { getWageCosts } from '@/utils/getWageCost';

export interface VariationGroupBuilderProps {
    availableMaterials: Material[];
    value: VariationGroup[];
    onChange: (groups: VariationGroup[]) => void;
    sharedMaterials: RequiredMaterial[];
    hourlyWage: number;
    profitMargin: number;
    timeRequired: string;
    /** The variants saved on the form, whose hand-set selling prices are kept. */
    variants: DesignVariant[];
    onVariantsChange: (variants: DesignVariant[]) => void;
    /** The linked Etsy listing sets each variant's selling price, so it is shown rather than edited. */
    sellingPricesFromEtsy: boolean;
}

const sameOptions = (a: string[], b: string[]) => a.length === b.length && a.every((id, i) => id === b[i]);

function cartesian<T>(arrays: T[][]): T[][] {
    if (arrays.length === 0) return [[]];

    return arrays.reduce<T[][]>((acc, curr) => acc.flatMap((x) => curr.map((y) => [...x, y])), [[]]);
}

export function computeVariants(
    groups: VariationGroup[],
    sharedMaterials: RequiredMaterial[],
    hourlyWage: number,
    profitMargin: number,
    timeRequired: string,
    existing: DesignVariant[] = []
): DesignVariant[] {
    if (groups.length === 0 || groups.some((g) => g.options.length === 0)) return [];

    // With no making time the labour is unknown, so a variant has no suggested price.
    const timeMissing = isTimeRequiredMissing(timeRequired);
    const rawWage = getWageCosts(timeRequired) * hourlyWage;
    const wageCost = Number.isFinite(rawWage) ? rawWage : 0;
    const sharedCost = getTotalMaterialCosts(sharedMaterials, []);
    const combos = cartesian(groups.map((g) => g.options));

    return combos.map((options) => {
        const variantMaterials = options.map((o) => o.material);
        const variantCost = getTotalMaterialCosts(variantMaterials, []);
        const totalMaterialCosts = parseFloat((sharedCost + variantCost).toFixed(2));

        const suggestedPrice = timeMissing
            ? undefined
            : parseFloat(((totalMaterialCosts + wageCost) * (1 + profitMargin / 100)).toFixed(2));

        const optionIds = options.map((o) => o.id);
        const saved = existing.find((v) => sameOptions(v.optionIds, optionIds));

        return {
            id: crypto.randomUUID(),
            optionIds,
            name: options.map((o) => o.material.name).join(' + '),
            totalQuantity: 0,
            totalMaterialCosts,
            // A variant already on the design keeps the price it sells at; a new one starts at the suggestion.
            sellingPrice: saved?.sellingPrice ?? suggestedPrice ?? 0,
            ...(suggestedPrice === undefined ? {} : { suggestedPrice }),
        };
    });
}

function getUnitLabel(material: Material): string {
    return material.type === 'WIRE' || material.type === 'CHAIN' ? 'cm' : 'pcs';
}

function getInputStep(material: Material): number {
    return material.type === 'WIRE' || material.type === 'CHAIN' ? 0.1 : 1;
}

function buildRequiredMaterial(material: Material, required: number): RequiredMaterial {
    if (material.type === 'WIRE' || material.type === 'CHAIN') {
        return { ...material, requiredLength: required } as RequiredMaterial;
    }

    return { ...material, requiredQuantity: required } as RequiredMaterial;
}

interface OptionRowProps {
    option: VariationOption;
    availableMaterials: Material[];
    usedMaterialIds: string[];
    onMaterialChange: (materialId: string) => void;
    onEtsyValueChange: (etsyValue: string | undefined) => void;
    onDelete: () => void;
}

const OptionRow: React.FC<OptionRowProps> = ({
    option,
    availableMaterials,
    usedMaterialIds,
    onMaterialChange,
    onEtsyValueChange,
    onDelete,
}) => {
    const currentMaterial = availableMaterials.find((m) => m.id === option.material.id);

    const selectableMaterials = availableMaterials.filter(
        (m) => !usedMaterialIds.includes(m.id) || m.id === option.material.id
    );

    return (
        <div className="flex items-center gap-2 py-2 px-3 border-b last:border-0 hover:bg-muted/20 md:grid md:grid-cols-12">
            <div className="min-w-0 flex-1 md:col-span-5">
                <Select value={option.material.id || ''} onValueChange={onMaterialChange}>
                    <SelectTrigger className="h-11 md:h-8">
                        <SelectValue placeholder="Select material" />
                    </SelectTrigger>
                    <SelectContent>
                        {selectableMaterials.map((m) => (
                            <SelectItem key={m.id} value={m.id}>
                                {m.name}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>
            <div className="min-w-0 flex-1 md:col-span-3">
                <Input
                    className="h-11 md:h-8"
                    aria-label="Etsy value"
                    placeholder={option.material.name}
                    value={option.etsyValue ?? ''}
                    onChange={(e) => onEtsyValueChange(e.target.value || undefined)}
                />
            </div>
            <div className="shrink-0 md:col-span-3">
                {currentMaterial && (
                    <Badge variant="secondary" className="text-xs">
                        {MATERIAL_TYPE_LABELS[currentMaterial.type]}
                    </Badge>
                )}
            </div>
            <div className="flex shrink-0 justify-end md:col-span-1">
                <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-11 w-11 md:h-7 md:w-7"
                    aria-label="Remove option"
                    onClick={onDelete}
                >
                    <Trash2 className="h-3.5 w-3.5 text-destructive" />
                </Button>
            </div>
        </div>
    );
};

interface GroupCardProps {
    group: VariationGroup;
    availableMaterials: Material[];
    onUpdate: (group: VariationGroup) => void;
    onDelete: () => void;
}

const GroupCard: React.FC<GroupCardProps> = ({ group, availableMaterials, onUpdate, onDelete }) => {
    const [collapsed, setCollapsed] = useState(false);

    const usedMaterialIds = group.options.map((o) => o.material.id);

    const firstOptionMaterial =
        group.options.length > 0 ? availableMaterials.find((m) => m.id === group.options[0].material.id) : undefined;

    const unitLabel = firstOptionMaterial ? getUnitLabel(firstOptionMaterial) : '';
    const inputStep = firstOptionMaterial ? getInputStep(firstOptionMaterial) : 1;

    const rebuildOptions = (opts: VariationOption[], required: number) =>
        opts.map((o) => {
            const mat = availableMaterials.find((m) => m.id === o.material.id);

            return mat ? { ...o, material: buildRequiredMaterial(mat, required) } : o;
        });

    const handleRequiredChange = (required: number) => {
        onUpdate({ ...group, required, options: rebuildOptions(group.options, required) });
    };

    const addOption = () => {
        const unusedMaterial = availableMaterials.find((m) => !usedMaterialIds.includes(m.id));

        if (!unusedMaterial) return;
        track(EVENTS.variationOptionAdded, {
            groupName: group.name,
            materialName: unusedMaterial.name,
            optionCount: group.options.length + 1,
        });

        const newOption: VariationOption = {
            id: crypto.randomUUID(),
            material: buildRequiredMaterial(unusedMaterial, group.required),
        };

        onUpdate({ ...group, options: [...group.options, newOption] });
    };

    const deleteOption = (index: number) => {
        track(EVENTS.variationOptionRemoved, {
            groupName: group.name,
            materialName:
                availableMaterials.find((m) => m.id === group.options[index]?.material.id)?.name ??
                group.options[index]?.material.id ??
                '',
            optionCount: group.options.length - 1,
        });
        onUpdate({ ...group, options: group.options.filter((_, i) => i !== index) });
    };

    const handleMaterialChange = (index: number, materialId: string) => {
        const material = availableMaterials.find((m) => m.id === materialId);

        if (!material) return;

        const updated: VariationOption = {
            ...group.options[index],
            material: buildRequiredMaterial(material, group.required),
        };

        const newOptions = group.options.map((o, i) => (i === index ? updated : o));
        onUpdate({ ...group, options: newOptions });
    };

    return (
        <div className="border rounded-lg overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 p-3 bg-muted/30">
                <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-11 w-11 shrink-0 md:h-6 md:w-6"
                    aria-label={collapsed ? 'Expand group' : 'Collapse group'}
                    onClick={() => setCollapsed(!collapsed)}
                >
                    {collapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
                </Button>
                <Input
                    className="h-11 min-w-28 flex-1 font-medium md:h-7 sm:max-w-[160px]"
                    placeholder="Group name (e.g. Gemstone)"
                    value={group.name}
                    onChange={(e) => onUpdate({ ...group, name: e.target.value })}
                />
                <div className="flex items-center gap-1 ml-2">
                    <Input
                        type="number"
                        className="h-11 w-20 md:h-7"
                        placeholder="Qty"
                        value={group.required}
                        min={0}
                        step={inputStep}
                        onChange={(e) => handleRequiredChange(Number(e.target.value))}
                    />
                    {unitLabel && <span className="text-xs text-muted-foreground">{unitLabel}</span>}
                </div>
                <span className="text-xs text-muted-foreground ml-1">{pluralise(group.options.length, 'option')}</span>
                <div className="ml-auto">
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-11 w-11 md:h-7 md:w-7"
                        aria-label="Remove variation group"
                        onClick={onDelete}
                    >
                        <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                </div>
            </div>

            {!collapsed && (
                <div>
                    <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b text-xs text-muted-foreground">
                        <span>On Etsy this group is called</span>
                        <Input
                            className="h-11 w-40 md:h-7"
                            aria-label="Etsy property name"
                            placeholder={group.name || 'Same as group name'}
                            value={group.etsyProperty ?? ''}
                            onChange={(e) => onUpdate({ ...group, etsyProperty: e.target.value || undefined })}
                        />
                        <span>(e.g. Color). Used to match Etsy sales to variants.</span>
                    </div>
                    {group.options.length > 0 && (
                        <div className="hidden grid-cols-12 gap-2 px-3 py-1.5 bg-muted/10 border-b text-xs font-medium text-muted-foreground md:grid">
                            <div className="col-span-5">Material</div>
                            <div className="col-span-3">Etsy value</div>
                            <div className="col-span-3">Type</div>
                            <div className="col-span-1" />
                        </div>
                    )}
                    {group.options.map((option, index) => (
                        <OptionRow
                            key={option.id}
                            option={option}
                            availableMaterials={availableMaterials}
                            usedMaterialIds={usedMaterialIds.filter((_, i) => i !== index)}
                            onMaterialChange={(id) => handleMaterialChange(index, id)}
                            onEtsyValueChange={(etsyValue) =>
                                onUpdate({
                                    ...group,
                                    options: group.options.map((o, i) => (i === index ? { ...o, etsyValue } : o)),
                                })
                            }
                            onDelete={() => deleteOption(index)}
                        />
                    ))}
                    <div className="p-2">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-11 gap-1.5 text-xs md:h-7"
                            onClick={addOption}
                            disabled={usedMaterialIds.length >= availableMaterials.length}
                        >
                            <Plus className="h-3.5 w-3.5" />
                            Add option
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
};

// Keeps what is being typed (an empty box, "1.") apart from the price it has set so far.
const SellingPriceInput: React.FC<{ label: string; value: number; onChange: (price: number) => void }> = ({
    label,
    value,
    onChange,
}) => {
    const [text, setText] = useState(String(value));

    useEffect(() => {
        setText((current) => (Number(current) === value ? current : String(value)));
    }, [value]);

    return (
        <Input
            type="number"
            step="0.01"
            min="0"
            aria-label={label}
            className="w-28"
            value={text}
            onChange={(e) => {
                setText(e.target.value);

                const next = e.target.valueAsNumber;

                if (Number.isFinite(next) && next >= 0) onChange(next);
            }}
            onBlur={() => setText(String(value))}
        />
    );
};

const VariantPreview: React.FC<{
    groups: VariationGroup[];
    sharedMaterials: RequiredMaterial[];
    hourlyWage: number;
    profitMargin: number;
    timeRequired: string;
    savedVariants: DesignVariant[];
    onVariantsChange: (variants: DesignVariant[]) => void;
    sellingPricesFromEtsy: boolean;
}> = ({
    groups,
    sharedMaterials,
    hourlyWage,
    profitMargin,
    timeRequired,
    savedVariants,
    onVariantsChange,
    sellingPricesFromEtsy,
}) => {
    const variants = computeVariants(groups, sharedMaterials, hourlyWage, profitMargin, timeRequired, savedVariants);

    if (variants.length === 0) {
        const incomplete = groups.some((g) => g.options.length === 0);

        return (
            <p className="text-sm text-muted-foreground italic">
                {incomplete ? 'Add at least one option to each group to see variants.' : 'Add groups to see variants.'}
            </p>
        );
    }

    // Only variants whose price was set by hand are kept on the form; the rest follow the suggestion.
    const setSellingPrice = (variant: DesignVariant, sellingPrice: number) =>
        onVariantsChange([
            ...savedVariants.filter((v) => !sameOptions(v.optionIds, variant.optionIds)),
            { ...variant, sellingPrice },
        ]);

    return (
        <div className="rounded-md border">
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Variant</TableHead>
                        <TableHead>Material costs</TableHead>
                        <TableHead>Selling price</TableHead>
                        <TableHead>Suggested</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {variants.map((v) => (
                        <TableRow key={v.optionIds.join('|')}>
                            <TableCell className="font-medium">{v.name}</TableCell>
                            <TableCell>£{v.totalMaterialCosts.toFixed(2)}</TableCell>
                            <TableCell>
                                {sellingPricesFromEtsy ? (
                                    `£${v.sellingPrice.toFixed(2)}`
                                ) : (
                                    <SellingPriceInput
                                        label={`Selling price for ${v.name}`}
                                        value={v.sellingPrice}
                                        onChange={(price) => setSellingPrice(v, price)}
                                    />
                                )}
                            </TableCell>
                            <TableCell>
                                {v.suggestedPrice === undefined
                                    ? 'Needs time to make'
                                    : `£${v.suggestedPrice.toFixed(2)}`}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    );
};

export const VariationGroupBuilder: React.FC<VariationGroupBuilderProps> = ({
    availableMaterials,
    value,
    onChange,
    sharedMaterials,
    hourlyWage,
    profitMargin,
    timeRequired,
    variants,
    onVariantsChange,
    sellingPricesFromEtsy,
}) => {
    const addGroup = () => {
        const newGroup: VariationGroup = {
            id: crypto.randomUUID(),
            name: '',
            required: 0,
            options: [],
        };

        track(EVENTS.variationGroupAdded, { groupCount: value.length + 1 });
        onChange([...value, newGroup]);
    };

    const updateGroup = (index: number, updated: VariationGroup) => {
        onChange(value.map((g, i) => (i === index ? updated : g)));
    };

    const deleteGroup = (index: number) => {
        track(EVENTS.variationGroupRemoved, {
            groupName: value[index].name,
            optionCount: value[index].options.length,
            groupCount: value.length - 1,
        });
        onChange(value.filter((_, i) => i !== index));
    };

    return (
        <div className="space-y-4">
            <div className="space-y-3">
                {value.map((group, index) => (
                    <GroupCard
                        key={group.id}
                        group={group}
                        availableMaterials={availableMaterials}
                        onUpdate={(updated) => updateGroup(index, updated)}
                        onDelete={() => deleteGroup(index)}
                    />
                ))}
            </div>

            <Button type="button" variant="outline" size="sm" className="h-11 gap-2 md:h-8" onClick={addGroup}>
                <Plus className="h-4 w-4" />
                Add variation group
            </Button>

            {value.length > 0 && (
                <div className="space-y-2 pt-2">
                    <h4 className="text-sm font-medium">Generated variants</h4>
                    <VariantPreview
                        groups={value}
                        sharedMaterials={sharedMaterials}
                        hourlyWage={hourlyWage}
                        profitMargin={profitMargin}
                        timeRequired={timeRequired}
                        savedVariants={variants}
                        onVariantsChange={onVariantsChange}
                        sellingPricesFromEtsy={sellingPricesFromEtsy}
                    />
                </div>
            )}
        </div>
    );
};
