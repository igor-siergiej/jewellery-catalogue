import type { Material } from '@jewellery-catalogue/types';
import { useMemo } from 'react';
import type { FieldValues, UseFormReturn } from 'react-hook-form';

import { fieldName } from './fields';

type MaterialValues = Partial<
    Record<'totalLength' | 'lengthPerPack' | 'totalQuantity' | 'quantityPerPack' | 'addPacks', number>
>;

/** Stock and pack size as the form currently holds them, falling back to the saved material. */
export function useStockSummary<T extends FieldValues>(form: UseFormReturn<T>, material: Material) {
    // `T` is generic, so the watched values are `PathValue<T, Path<T>>`; these five fields are numeric on every form that has them.
    const addPacks = form.watch(fieldName<T>('addPacks')) as number | undefined;
    const lengthPerPack = form.watch(fieldName<T>('lengthPerPack')) as number | undefined;
    const quantityPerPack = form.watch(fieldName<T>('quantityPerPack')) as number | undefined;
    const totalLength = form.watch(fieldName<T>('totalLength')) as number | undefined;
    const totalQuantity = form.watch(fieldName<T>('totalQuantity')) as number | undefined;
    const saved = material as Material & MaterialValues;

    const currentStock = useMemo(() => {
        switch (material.type) {
            case 'WIRE':
            case 'CHAIN': {
                const current = totalLength ?? saved.totalLength;

                return `${Number(current).toFixed(2)}m`;
            }

            case 'BEAD':
            case 'EAR_HOOK': {
                const current = totalQuantity ?? saved.totalQuantity;

                return `${Math.round(current as number)} pieces`;
            }

            default:
                return 'N/A';
        }
    }, [material, saved, totalLength, totalQuantity]);

    const packSize = useMemo(() => {
        switch (material.type) {
            case 'WIRE':
            case 'CHAIN': {
                const perPack = lengthPerPack ?? saved.lengthPerPack;

                return `${Number(perPack).toFixed(2)}m per pack`;
            }

            case 'BEAD':
            case 'EAR_HOOK': {
                const perPack = quantityPerPack ?? saved.quantityPerPack;

                return `${Math.round(perPack as number)} per pack`;
            }

            default:
                return 'N/A';
        }
    }, [material, saved, lengthPerPack, quantityPerPack]);

    const estimatedNewStock = useMemo(() => {
        if (!addPacks || addPacks <= 0) return null;

        switch (material.type) {
            case 'WIRE':
            case 'CHAIN': {
                const current = totalLength ?? saved.totalLength;
                const perPack = lengthPerPack ?? saved.lengthPerPack;

                return `${Number(current + addPacks * perPack).toFixed(2)}m`;
            }

            case 'BEAD':
            case 'EAR_HOOK': {
                const current = totalQuantity ?? saved.totalQuantity;
                const perPack = quantityPerPack ?? saved.quantityPerPack;

                return `${Math.round((current as number) + addPacks * (perPack as number))} pieces`;
            }

            default:
                return null;
        }
    }, [addPacks, material, saved, lengthPerPack, quantityPerPack, totalLength, totalQuantity]);

    return { currentStock, packSize, estimatedNewStock };
}
