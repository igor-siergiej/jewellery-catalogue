import { describe, expect, it } from 'bun:test';

import type { Design, Sale } from '@jewellery-catalogue/types';

import { decodedDesignFields, decodedSaleFields } from './index';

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
    price: 1,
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

describe('decodedDesignFields', () => {
    it('fixes the name and description of a design imported with escaped Etsy text', () => {
        expect(
            decodedDesignFields(
                design({
                    name: 'Moon &amp; Sun Ring Set',
                    description: '<p>Sun Spiral &amp;gt; Moon, Mari&amp;#39;s</p>',
                })
            )
        ).toEqual({
            name: 'Moon & Sun Ring Set',
            description: '<p>Sun Spiral &gt; Moon, Mari&#39;s</p>',
        });
    });

    it('changes nothing on a design without escaped text', () => {
        expect(decodedDesignFields(design({ name: 'Tom & Jerry', description: '<p>a &amp; b</p>' }))).toEqual({});
    });
});

describe('decodedSaleFields', () => {
    it('fixes the title and variation label of a sale', () => {
        expect(
            decodedSaleFields(sale({ title: 'Moon &amp; Sun Ring Set', variationLabel: 'Size: 5 &gt; 4, Mari&#39;s' }))
        ).toEqual({ title: 'Moon & Sun Ring Set', variationLabel: "Size: 5 > 4, Mari's" });
    });

    it('changes nothing on a clean sale', () => {
        expect(decodedSaleFields(sale({ title: 'Ring' }))).toEqual({});
    });
});
