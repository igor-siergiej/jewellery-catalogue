import { describe, expect, it } from 'bun:test';

import type { MongoDbConnection } from '@imapps/api-utils';
import type { Design, Sale } from '@jewellery-catalogue/types';

import { CollectionNames, type Collections } from '../../dependencies/types';
import { runMigrations } from './index';

const design = (overrides: Partial<Design>): Design => ({
    id: 'd1',
    userId: 'u1',
    name: 'Ring',
    description: '<p>Plain</p>',
    timeRequired: '00:00',
    materials: [],
    imageIds: [],
    diagramImageIds: [],
    makingNotes: '',
    sellingPrice: 1,
    totalMaterialCosts: 0,
    dateAdded: new Date(),
    totalQuantity: 0,
    ...overrides,
});

const sale = (overrides: Partial<Sale>): Sale => ({
    userId: 'u1',
    designId: null,
    variantId: null,
    listingId: 1,
    receiptId: 1,
    transactionId: 1,
    title: 'Ring',
    quantity: 1,
    price: 1,
    soldAt: 0,
    status: 'pending',
    ...overrides,
});

type Doc = { _id: string; [key: string]: unknown };

// In-memory stand-in for the three collections the migration touches.
const fakeDb = (data: { designs?: Doc[]; sales?: Doc[]; migrations?: Doc[] }) => {
    const store: Record<string, Doc[]> = {
        [CollectionNames.Designs]: data.designs ?? [],
        [CollectionNames.Sales]: data.sales ?? [],
        [CollectionNames.Migrations]: data.migrations ?? [],
    };

    const db = {
        getCollection: (name: string) => ({
            findOne: async () => store[name]![0] ?? null,
            find: async function* () {
                for (const doc of store[name]!) yield doc;
            },
            updateOne: async (filter: { _id: string }, update: { $set: Doc }) => {
                Object.assign(
                    store[name]!.find((doc) => doc._id === filter._id)!,
                    update.$set
                );
            },
            insertOne: async (doc: Doc) => {
                store[name]!.push(doc);
            },
        }),
    } as unknown as MongoDbConnection<Collections>;

    return { db, store };
};

describe('runMigrations', () => {
    it('decodes Etsy entities in stored designs and sales', async () => {
        const { db, store } = fakeDb({
            designs: [
                {
                    _id: 'a',
                    ...design({
                        name: 'Moon &amp; Sun Ring Set',
                        description: '<p>Sun Spiral &amp;gt; Moon, Mari&amp;#39;s</p>',
                    }),
                },
                { _id: 'b', ...design({ name: 'Tom & Jerry', description: '<p>a &amp; b</p>' }) },
            ],
            sales: [
                {
                    _id: 's1',
                    ...sale({ title: 'Moon &amp; Sun Ring Set', variationLabel: 'Size: 5 &gt; 4, Mari&#39;s' }),
                },
                { _id: 's2', ...sale({ title: 'Ring' }) },
            ],
        });

        expect(await runMigrations(db)).toEqual({ designs: 1, sales: 1 });

        expect(store[CollectionNames.Designs]![0]).toMatchObject({
            name: 'Moon & Sun Ring Set',
            description: '<p>Sun Spiral &gt; Moon, Mari&#39;s</p>',
        });
        expect(store[CollectionNames.Designs]![1]).toMatchObject({
            name: 'Tom & Jerry',
            description: '<p>a &amp; b</p>',
        });
        expect(store[CollectionNames.Sales]![0]).toMatchObject({
            title: 'Moon & Sun Ring Set',
            variationLabel: "Size: 5 > 4, Mari's",
        });
        expect(store[CollectionNames.Sales]![1]).toMatchObject({ title: 'Ring' });
        expect(store[CollectionNames.Migrations]).toHaveLength(1);
    });

    it('leaves the data alone once the migration has been recorded', async () => {
        const { db, store } = fakeDb({
            migrations: [{ _id: 'm', id: 'decode-etsy-entities' }],
            sales: [{ _id: 's1', ...sale({ title: 'Moon &amp; Sun' }) }],
        });

        expect(await runMigrations(db)).toEqual({ designs: 0, sales: 0 });
        expect(store[CollectionNames.Sales]![0]).toMatchObject({ title: 'Moon &amp; Sun' });
    });
});
