import { type Material, MaterialType } from '@jewellery-catalogue/types';
import { useSyncExternalStore } from 'react';

import { packSizeOf, stockOf } from './materialAnalytics';

const STORAGE_KEY = 'jewellery-catalogue.shopping-list';

/** A material on the shopping list and how many packs of it to buy. */
export interface ShoppingListEntry {
    materialId: string;
    packs: number;
}

export interface ShoppingListLine {
    material: Material;
    packs: number;
    unit: 'm' | 'pcs';
    packSize: number;
    inStock: number;
    cost: number;
}

const EMPTY: ShoppingListEntry[] = [];
const listeners = new Set<() => void>();
let cached: { raw: string | null; entries: ShoppingListEntry[] } = { raw: null, entries: EMPTY };

const parse = (raw: string | null): ShoppingListEntry[] => {
    if (!raw) return EMPTY;

    try {
        const parsed: unknown = JSON.parse(raw);

        if (!Array.isArray(parsed)) return EMPTY;

        return parsed.filter(
            (e): e is ShoppingListEntry => typeof e?.materialId === 'string' && Number.isInteger(e.packs) && e.packs > 0
        );
    } catch {
        return EMPTY;
    }
};

// useSyncExternalStore needs the same array back until the stored value changes.
const getSnapshot = (): ShoppingListEntry[] => {
    const raw = localStorage.getItem(STORAGE_KEY);

    if (raw !== cached.raw) cached = { raw, entries: parse(raw) };

    return cached.entries;
};

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    // Another tab changed the list.
    const onStorage = (event: StorageEvent) => event.key === STORAGE_KEY && listener();
    window.addEventListener('storage', onStorage);

    return () => {
        listeners.delete(listener);
        window.removeEventListener('storage', onStorage);
    };
};

const write = (entries: ShoppingListEntry[]) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    listeners.forEach((listener) => listener());
};

const addMaterials = (materialIds: string[]) => {
    const current = getSnapshot();
    const missing = materialIds.filter((id) => !current.some((e) => e.materialId === id));

    if (missing.length > 0) write([...current, ...missing.map((materialId) => ({ materialId, packs: 1 }))]);
};

const removeMaterial = (materialId: string) => write(getSnapshot().filter((e) => e.materialId !== materialId));

const setPacks = (materialId: string, packs: number) =>
    write(getSnapshot().map((e) => (e.materialId === materialId ? { ...e, packs } : e)));

export const useShoppingList = () => ({
    entries: useSyncExternalStore(subscribe, getSnapshot),
    addMaterials,
    removeMaterial,
    setPacks,
});

const stockUnitOf = (material: Material): 'm' | 'pcs' =>
    material.type === MaterialType.BEAD || material.type === MaterialType.EAR_HOOK ? 'pcs' : 'm';

/** The entries whose material still exists, with what the shopping list shows for each. */
export const toLines = (entries: ShoppingListEntry[], materials: Material[]): ShoppingListLine[] => {
    const byId = new Map(materials.map((m) => [m.id, m]));

    return entries.flatMap(({ materialId, packs }) => {
        const material = byId.get(materialId);

        if (!material) return [];

        return [
            {
                material,
                packs,
                unit: stockUnitOf(material),
                packSize: packSizeOf(material),
                inStock: stockOf(material),
                cost: Math.round(packs * material.pricePerPack * 100) / 100,
            },
        ];
    });
};
