import { describe, expect, it } from 'bun:test';

import { buildMockShop } from './mock-shop';

const sale = (over: Partial<Parameters<typeof buildMockShop>[1][number]> = {}) => ({
    listingId: 10,
    receiptId: 100,
    transactionId: 1000,
    title: 'Spiral Ring',
    quantity: 1,
    price: 5.95,
    soldAt: 1_795_891_199_000,
    ...over,
});

describe('buildMockShop', () => {
    it('keeps real ids, groups transactions by receipt and converts price to minor units', () => {
        const { listings, receipts } = buildMockShop(
            [],
            [
                sale({ transactionId: 1, variationLabel: 'Color: Gold' }),
                sale({ transactionId: 2, listingId: 11, title: 'Moon Ring', price: 8.5 }),
            ]
        );

        expect(receipts).toHaveLength(1);
        expect(receipts[0]).toMatchObject({ receiptId: 100, createdAt: 1_795_891_199 });
        expect(receipts[0]?.transactions.map((t) => [t.transactionId, t.listingId, t.amount])).toEqual([
            [1, 10, 595],
            [2, 11, 850],
        ]);
        expect(receipts[0]?.transactions[0]?.variations).toEqual([{ formattedName: 'Color', formattedValue: 'Gold' }]);
        expect(receipts[0]?.transactions[1]?.variations).toEqual([]);
        expect(listings.map((l) => l.listingId).sort()).toEqual([10, 11]);
    });

    it('splits a multi-part variation label back into the pairs Etsy sent', () => {
        const { receipts } = buildMockShop([], [sale({ variationLabel: 'Ring size: W UK/AU, Color: Gold' })]);

        expect(receipts[0]?.transactions[0]?.variations).toEqual([
            { formattedName: 'Ring size', formattedValue: 'W UK/AU' },
            { formattedName: 'Color', formattedValue: 'Gold' },
        ]);
    });

    it("prefers a linked design's own data over the sale for the same listing", () => {
        const { listings } = buildMockShop(
            [
                {
                    name: 'Sun Earrings',
                    description: '<p>a &amp; b</p>',
                    price: 14.82,
                    etsy: { listingId: 10, state: 'draft' },
                },
            ],
            [sale()]
        );

        expect(listings).toEqual([
            { listingId: 10, title: 'Sun Earrings', description: 'a & b', state: 'draft', price: 14.82, quantity: 1 },
        ]);
    });
});
