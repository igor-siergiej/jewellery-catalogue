import { type Material, MaterialType } from '@jewellery-catalogue/types';
import type { FieldValues, UseFormReturn } from 'react-hook-form';

import { describeAlertThreshold } from '@/utils/lowStock';

import { fieldName } from './fields';
import { NumberField } from './NumberField';

type Saved = Partial<Record<'lowStockThreshold' | 'lengthPerPack' | 'quantityPerPack', number>>;

const isLength = (type: MaterialType) => type === MaterialType.WIRE || type === MaterialType.CHAIN;

/** The low-stock threshold in packs, with what it means for this material's pack size. */
export function StockAlertField<T extends FieldValues>({
    form,
    material,
}: {
    form: UseFormReturn<T>;
    material?: Material;
}) {
    const type: MaterialType = form.watch(fieldName<T>('type'));
    // SAFETY: the saved material is the variant for `type`, and every field of `Saved` is an optional number on it.
    const saved = material as (Material & Saved) | undefined;
    // SAFETY: `T` is generic, so the watched values are `PathValue<T, Path<T>>`; these fields are numeric on every form that has them.
    const watch = (name: Parameters<typeof fieldName>[0]) => form.watch(fieldName<T>(name)) as number | undefined;
    const threshold = watch('lowStockThreshold') ?? saved?.lowStockThreshold;

    // The create form asks for the pack size as `length` or `quantity`; the edit form as `lengthPerPack` or `quantityPerPack`.
    const packSize = isLength(type)
        ? (watch('length') ?? watch('lengthPerPack') ?? saved?.lengthPerPack)
        : (watch('quantity') ?? watch('quantityPerPack') ?? saved?.quantityPerPack);

    return (
        <NumberField
            control={form.control}
            name={fieldName<T>('lowStockThreshold')}
            label="Low stock threshold"
            step="any"
            min="0"
            suffix="packs"
            description={describeAlertThreshold(threshold, packSize, isLength(type) ? 'm' : 'pcs')}
            fallback={saved?.lowStockThreshold}
            className="max-w-[12rem]"
        />
    );
}
