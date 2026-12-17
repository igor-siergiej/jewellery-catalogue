import { describe, expect, it } from 'bun:test';

import type { MongoDbConnection } from '@imapps/api-utils';

import { CollectionNames, type Collections } from '../../dependencies/types';
import { migrateSellingPrices } from './sellingPrice';

type Doc = { _id: string; [key: string]: unknown };

// In-memory stand-in for the two collections the migration touches. `find` honours only the
// `sellingPrice: { $exists: false }` filter the migration uses; updateOne applies $set and $unset.
const fakeDb = (data: { designs: Doc[]; userSettings?: Doc[] }) => {
    const store: Record<string, Doc[]> = {
        [CollectionNames.Designs]: data.designs,
        [CollectionNames.UserSettings]: data.userSettings ?? [],
    };

    const db = {
        getCollection: (name: string) => ({
            find: async function* (filter: { sellingPrice?: unknown }) {
                for (const doc of [...store[name]!]) {
                    if (filter.sellingPrice && doc.sellingPrice !== undefined) continue;
                    yield structuredClone(doc);
                }
            },
            updateOne: async (filter: { _id: string }, update: { $set: Doc; $unset: Doc }) => {
                const doc = store[name]!.find((d) => d._id === filter._id)!;
                Object.assign(doc, update.$set);

                for (const key of Object.keys(update.$unset)) delete doc[key];
            },
        }),
    } as unknown as MongoDbConnection<Collections>;

    return { db, store };
};

const design = (overrides: Doc): Doc => ({
    id: 'd1',
    userId: 'u1',
    name: 'Ring',
    timeRequired: '01:00',
    totalMaterialCosts: 4,
    price: 6,
    ...overrides,
});

const settings = { _id: 's1', userId: 'u1', hourlyWage: 12, profitMargin: 25 };

describe('migrateSellingPrices', () => {
    it("keeps the stored price as the selling price and computes the suggested price from the owner's rates", async () => {
        const { db, store } = fakeDb({ designs: [{ _id: 'a', ...design({}) }], userSettings: [settings] });

        const changes = await migrateSellingPrices(db);

        // (£4 materials + 1 hour x £12) x 1.25 = £20
        expect(store[CollectionNames.Designs]![0]).toMatchObject({ sellingPrice: 6, suggestedPrice: 20 });
        expect(store[CollectionNames.Designs]![0]).not.toHaveProperty('price');
        expect(changes).toEqual([
            { id: 'd1', name: 'Ring', userId: 'u1', price: 6, sellingPrice: 6, suggestedPrice: 20 },
        ]);
    });

    it('takes the selling price of a linked design from its Etsy listing, not the £0.16 the old recalculation wrote', async () => {
        const { db, store } = fakeDb({
            designs: [
                {
                    _id: 'a',
                    ...design({
                        price: 0.16,
                        timeRequired: '00:00',
                        etsy: { listingId: 1, state: 'active', lastPushedAt: null, listingPrice: 6.5 },
                    }),
                },
            ],
            userSettings: [settings],
        });

        await migrateSellingPrices(db);

        expect(store[CollectionNames.Designs]![0]).toMatchObject({ sellingPrice: 6.5 });
        expect(store[CollectionNames.Designs]![0]).not.toHaveProperty('suggestedPrice');
    });

    it('moves each variant price to its selling price and suggests one from its own material cost', async () => {
        const { db, store } = fakeDb({
            designs: [
                {
                    _id: 'a',
                    ...design({
                        variants: [{ id: 'v1', optionIds: ['o1'], name: 'Gold', totalMaterialCosts: 2, price: 0.5 }],
                    }),
                },
            ],
            userSettings: [settings],
        });

        await migrateSellingPrices(db);

        // (£2 + £12) x 1.25 = £17.50
        expect(store[CollectionNames.Designs]![0]!.variants).toEqual([
            {
                id: 'v1',
                optionIds: ['o1'],
                name: 'Gold',
                totalMaterialCosts: 2,
                sellingPrice: 0.5,
                suggestedPrice: 17.5,
            },
        ]);
    });

    it('uses the default £10 wage and 15% margin for an owner with no saved settings', async () => {
        const { db, store } = fakeDb({
            designs: [{ _id: 'a', ...design({ userId: 'u2', totalMaterialCosts: 2, timeRequired: '01:00' }) }],
        });

        await migrateSellingPrices(db);

        expect(store[CollectionNames.Designs]![0]).toMatchObject({ suggestedPrice: 13.8 });
    });

    it('a dry run reports the changes and writes nothing', async () => {
        const { db, store } = fakeDb({ designs: [{ _id: 'a', ...design({}) }], userSettings: [settings] });

        const changes = await migrateSellingPrices(db, { dryRun: true });

        expect(changes).toHaveLength(1);
        expect(store[CollectionNames.Designs]![0]).toEqual({ _id: 'a', ...design({}) });
    });

    it('a second run changes nothing', async () => {
        const { db, store } = fakeDb({ designs: [{ _id: 'a', ...design({}) }], userSettings: [settings] });

        await migrateSellingPrices(db);
        const afterFirst = structuredClone(store[CollectionNames.Designs]);

        expect(await migrateSellingPrices(db)).toEqual([]);
        expect(store[CollectionNames.Designs]).toEqual(afterFirst);
    });
});
