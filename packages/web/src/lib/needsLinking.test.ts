import type { Design, Sale } from '@jewellery-catalogue/types';
import { describe, expect, it } from 'vite-plus/test';

import { buildNeedsLinkingRows, suggestDesignForListing } from './needsLinking';

const design = (id: string, name: string, listingId?: number) =>
    ({ id, name, ...(listingId ? { etsy: { listingId, state: 'active', lastPushedAt: null } } : {}) }) as Design;

describe('suggestDesignForListing', () => {
    const designs = [
        design('spiral', 'Assymetrical spiral ring'),
        design('moon', 'Moon necklace'),
        design('stud', 'Pearl studs'),
    ];

    it('suggests the design whose name words all appear in the listing title, despite a misspelling', () => {
        const title = 'Silver Plated Spiral Adjustable Ring – Asymmetrical Open Band, Handmade Gift';

        expect(suggestDesignForListing(title, designs)?.id).toBe('spiral');
    });

    it('suggests nothing when no design name fits the title', () => {
        expect(suggestDesignForListing('Celestial Rings, Stackable Sun and Moon Bands', designs)).toBeNull();
    });

    it('does not suggest a design that only shares some words with the title', () => {
        expect(suggestDesignForListing('Spiral Adjustable Ring, Gold Plated', designs)).toBeNull();
    });

    it('prefers the more specific design when several fit', () => {
        const both = [design('ring', 'Spiral ring'), design('long', 'Assymetrical spiral ring')];

        expect(suggestDesignForListing('Asymmetrical Spiral Ring in Silver', both)?.id).toBe('long');
    });

    it('never suggests a design that is already linked to a listing', () => {
        const linked = [design('moon', 'Moon necklace', 5)];

        expect(suggestDesignForListing('Silver Moon Necklace', linked)).toBeNull();
    });
});

describe('buildNeedsLinkingRows', () => {
    const sale = (transactionId: number, listingId: number, over: Partial<Sale> = {}): Sale => ({
        userId: 'u',
        designId: null,
        variantId: null,
        listingId,
        receiptId: transactionId,
        transactionId,
        title: `Listing ${listingId}`,
        quantity: 1,
        price: 10,
        soldAt: 1000,
        status: 'unmatched',
        ...over,
    });

    it('makes one row per listing with its sale count, revenue and last sale date', () => {
        const rows = buildNeedsLinkingRows(
            [
                sale(1, 7, { quantity: 2, price: 15, soldAt: 1000 }),
                sale(2, 7, { quantity: 1, price: 12.5, soldAt: 3000 }),
                sale(3, 7, { quantity: 1, price: 5, soldAt: 2000 }),
            ],
            []
        );

        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ listingId: 7, saleCount: 3, revenue: 47.5, lastSoldAt: 3000 });
    });

    it('sorts by sale count, then revenue, both highest first', () => {
        const rows = buildNeedsLinkingRows(
            [
                sale(1, 1, { price: 10 }),
                sale(2, 2, { price: 10 }),
                sale(3, 2, { price: 10 }),
                sale(4, 3, { price: 50 }),
                sale(5, 3, { price: 1 }),
            ],
            []
        );

        expect(rows.map((r) => r.listingId)).toEqual([3, 2, 1]);
    });

    it('titles a row from the shop listing, falling back to the latest sale', () => {
        const rows = buildNeedsLinkingRows(
            [
                sale(1, 1, { title: 'Old title', soldAt: 1 }),
                sale(2, 1, { title: 'New title', soldAt: 2 }),
                sale(3, 2, { title: 'Gone listing' }),
            ],
            [{ listingId: 1, title: 'Shop title', linkedDesignId: null }]
        );

        expect(rows.find((r) => r.listingId === 1)).toMatchObject({ title: 'Shop title', inShop: true });
        expect(rows.find((r) => r.listingId === 2)).toMatchObject({ title: 'Gone listing', inShop: false });
    });

    it('drops a listing that has since been linked unless its sales name a design with a missing option', () => {
        const rows = buildNeedsLinkingRows(
            [
                sale(1, 1),
                sale(2, 2, { designId: 'd2', variationLabel: 'Stone: Ruby' }),
                sale(3, 2, { designId: 'd2', variationLabel: 'Stone: Ruby' }),
                sale(4, 2, { designId: 'd2', variationLabel: 'Stone: Opal' }),
            ],
            [
                { listingId: 1, title: 'Linked since', linkedDesignId: 'd1' },
                { listingId: 2, title: 'Birthstone ring', linkedDesignId: 'd2' },
            ]
        );

        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({
            listingId: 2,
            designId: 'd2',
            saleCount: 3,
            missingOptions: ['Stone: Ruby', 'Stone: Opal'],
        });
    });

    it('has no design or missing options for a listing that was never linked', () => {
        const [row] = buildNeedsLinkingRows([sale(1, 1)], []);

        expect(row).toMatchObject({ designId: null, missingOptions: [] });
    });
});
