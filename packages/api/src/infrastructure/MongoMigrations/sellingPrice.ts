import type { MongoDbConnection } from '@imapps/api-utils';
import type { Design, DesignVariant } from '@jewellery-catalogue/types';

import { CollectionNames, type Collections } from '../../dependencies/types';
import { calcSuggestedPrice, DEFAULT_HOURLY_WAGE, DEFAULT_PROFIT_MARGIN } from '../../utils/suggested-price';

type StoredVariant = Omit<DesignVariant, 'sellingPrice'> & { price?: number; sellingPrice?: number };

// A design as stored before the price split: one `price` field, no `sellingPrice`.
type StoredDesign = Omit<Design, 'sellingPrice' | 'variants'> & {
    _id: unknown;
    price?: number;
    sellingPrice?: number;
    variants?: StoredVariant[];
};

const suggestionField = (suggestedPrice: number | undefined) =>
    suggestedPrice === undefined ? {} : { suggestedPrice };

export interface SellingPriceChange {
    id: string;
    name: string;
    userId: string;
    price: number | undefined;
    sellingPrice: number;
    // Left out for a design with no making time.
    suggestedPrice: number | undefined;
}

/**
 * Splits the old `price` into `sellingPrice` and `suggestedPrice`: the selling price is the linked Etsy
 * listing's price when there is one, otherwise the stored price; the suggested price is the formula
 * from the owner's hourly wage and profit margin. Only designs without a `sellingPrice` are touched, so
 * a second run changes nothing. With `dryRun` nothing is written and the would-be changes are returned.
 */
export const migrateSellingPrices = async (
    db: MongoDbConnection<Collections>,
    { dryRun = false }: { dryRun?: boolean } = {}
): Promise<SellingPriceChange[]> => {
    const rates = new Map<string, { hourlyWage: number; profitMargin: number }>();

    for await (const settings of db.getCollection(CollectionNames.UserSettings).find({})) {
        rates.set(settings.userId, { hourlyWage: settings.hourlyWage, profitMargin: settings.profitMargin });
    }

    const designs = db.getCollection(CollectionNames.Designs);
    const changes: SellingPriceChange[] = [];

    for await (const doc of designs.find({ sellingPrice: { $exists: false } })) {
        const design = doc as unknown as StoredDesign;

        if (design.sellingPrice !== undefined) continue;

        const { hourlyWage, profitMargin } = rates.get(design.userId) ?? {
            hourlyWage: DEFAULT_HOURLY_WAGE,
            profitMargin: DEFAULT_PROFIT_MARGIN,
        };

        const suggest = (materialsCost: number) =>
            calcSuggestedPrice(materialsCost, design.timeRequired, hourlyWage, profitMargin);

        const sellingPrice = design.etsy?.listingPrice ?? design.price ?? 0;
        const suggestedPrice = suggest(design.totalMaterialCosts);

        const variants = design.variants?.map(({ price, ...variant }) => ({
            ...variant,
            sellingPrice: price ?? 0,
            ...suggestionField(suggest(variant.totalMaterialCosts)),
        }));

        changes.push({
            id: design.id,
            name: design.name,
            userId: design.userId,
            price: design.price,
            sellingPrice,
            suggestedPrice,
        });

        if (dryRun) continue;

        await designs.updateOne(
            { _id: design._id } as never,
            {
                $set: { sellingPrice, ...suggestionField(suggestedPrice), ...(variants ? { variants } : {}) },
                $unset: { price: '' },
            } as never
        );
    }

    return changes;
};
