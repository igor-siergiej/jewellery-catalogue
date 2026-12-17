import type { Material } from '@jewellery-catalogue/types';

import { Checkbox } from '@/components/ui/checkbox';
import { EVENTS, track } from '@/utils/analytics';
import { useShoppingList } from '@/utils/shoppingList';

/** Ticks a low material onto the shopping list, and off again. Its label is the material's name, by `htmlFor`. */
export const ShoppingListTick = ({ material }: { material: Material }) => {
    const shoppingList = useShoppingList();
    const onList = shoppingList.entries.some((e) => e.materialId === material.id);

    return (
        <Checkbox
            id={`shop-${material.id}`}
            checked={onList}
            onCheckedChange={(checked) => {
                const details = {
                    materialId: material.id,
                    materialName: material.name,
                    source: 'running_low' as const,
                };

                if (checked) {
                    track(EVENTS.shoppingListMaterialAdded, details);
                    shoppingList.addMaterials([material.id]);
                } else {
                    track(EVENTS.shoppingListMaterialRemoved, details);
                    shoppingList.removeMaterial(material.id);
                }
            }}
        />
    );
};
