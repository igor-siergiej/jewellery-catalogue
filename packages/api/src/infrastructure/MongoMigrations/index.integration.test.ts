import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test';

import { CollectionNames } from '../../dependencies/types';
import { createTestContext, type TestContext } from '../../test-helpers/mongodb';
import { runMigrations } from './index';

const RUN = !!process.env.RUN_INTEGRATION_TESTS;

describe.if(RUN)('runMigrations (integration)', () => {
    let ctx: TestContext;

    beforeAll(async () => {
        ctx = await createTestContext();
    });

    beforeEach(async () => {
        await ctx.clearCollections();
    });

    afterAll(async () => {
        await ctx.close();
    });

    it('decodes stored Etsy text once and leaves designs without a listing alone', async () => {
        const designs = ctx.mongoDb.getCollection(CollectionNames.Designs);
        const sales = ctx.mongoDb.getCollection(CollectionNames.Sales);
        const base = { userId: 'u1', description: '<p>a &amp;gt; b</p>' };

        await designs.insertMany([
            { ...base, id: 'etsy', name: 'Moon &amp; Sun', etsy: { listingId: 1 } },
            { ...base, id: 'local', name: 'Moon &amp; Sun' },
        ] as never);
        await sales.insertOne({ userId: 'u1', transactionId: 1, title: 'Mari&#39;s ring' } as never);

        expect(await runMigrations(ctx.mongoDb)).toEqual({ designs: 1, sales: 1 });

        const etsy = await designs.findOne({ id: 'etsy' });
        const local = await designs.findOne({ id: 'local' });
        expect(etsy).toMatchObject({ name: 'Moon & Sun', description: '<p>a &gt; b</p>' });
        expect(local).toMatchObject({ name: 'Moon &amp; Sun', description: '<p>a &amp;gt; b</p>' });
        expect(await sales.findOne({ transactionId: 1 })).toMatchObject({ title: "Mari's ring" });

        expect(await runMigrations(ctx.mongoDb)).toEqual({ designs: 0, sales: 0 });
    });
});
