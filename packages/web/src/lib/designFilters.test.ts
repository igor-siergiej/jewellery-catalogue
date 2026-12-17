import type { Design } from '@jewellery-catalogue/types';
import { describe, expect, it } from 'vite-plus/test';

import { applyDesignFilters, parseDesignFilters, toSearchParams } from './designFilters';

const design = (over: Partial<Design>) =>
    ({ id: 'x', name: 'x', designType: 'RING', timeRequired: '01:00', ...over }) as Design;

describe('parseDesignFilters', () => {
    it('reads the price filter', () => {
        expect(parseDesignFilters(new URLSearchParams('price=differs')).priceDiffers).toBe(true);
        expect(parseDesignFilters(new URLSearchParams('price=bogus')).priceDiffers).toBe(false);
    });

    it('reads valid type and etsy values', () => {
        expect(parseDesignFilters(new URLSearchParams('etsy=none&type=RING'))).toEqual({
            type: 'RING',
            etsy: 'none',
            priceDiffers: false,
        });
    });

    it('falls back to all for unknown values', () => {
        expect(parseDesignFilters(new URLSearchParams('etsy=bogus&type=HAT'))).toEqual({
            type: 'all',
            etsy: 'all',
            priceDiffers: false,
        });
    });

    it('defaults to all when absent', () => {
        expect(parseDesignFilters(new URLSearchParams())).toEqual({ type: 'all', etsy: 'all', priceDiffers: false });
    });
});

describe('toSearchParams', () => {
    it('omits all', () => {
        expect(toSearchParams({ type: 'all', etsy: 'all', priceDiffers: false }).toString()).toBe('');
    });

    it('writes the price filter', () => {
        expect(toSearchParams({ type: 'all', etsy: 'all', priceDiffers: true }).toString()).toBe('price=differs');
    });

    it('writes set filters', () => {
        expect(toSearchParams({ type: 'RING', etsy: 'listed', priceDiffers: false }).toString()).toBe(
            'type=RING&etsy=listed'
        );
    });
});

describe('applyDesignFilters', () => {
    const designs = [
        design({ id: 'a', designType: 'RING' }),
        design({ id: 'b', designType: 'RING', etsy: { listingId: 1, state: 'active' } as Design['etsy'] }),
        design({ id: 'c', designType: 'EARRINGS' }),
        design({ id: 'd', designType: 'RING', catalogueOnly: true }),
    ];

    it('keeps only not-on-Etsy designs', () => {
        expect(
            applyDesignFilters(designs, { type: 'all', etsy: 'none', priceDiffers: false }).map((d) => d.id)
        ).toEqual(['a', 'c']);
    });

    it('lists catalogue-only designs under all but not under not-on-Etsy', () => {
        expect(
            applyDesignFilters(designs, { type: 'all', etsy: 'all', priceDiffers: false }).map((d) => d.id)
        ).toContain('d');
        expect(
            applyDesignFilters(designs, { type: 'all', etsy: 'none', priceDiffers: false }).map((d) => d.id)
        ).not.toContain('d');
    });

    it('combines type and etsy', () => {
        expect(
            applyDesignFilters(designs, { type: 'RING', etsy: 'listed', priceDiffers: false }).map((d) => d.id)
        ).toEqual(['b']);
    });

    it('keeps only designs whose selling price differs from the suggestion', () => {
        const priced = [
            design({ id: 'same', sellingPrice: 10, suggestedPrice: 10 }),
            design({ id: 'drift', sellingPrice: 6, suggestedPrice: 19.55 }),
            design({ id: 'none', sellingPrice: 6 }),
            design({ id: 'no-time', sellingPrice: 6, suggestedPrice: 19.55, timeRequired: '00:00' }),
        ];

        expect(applyDesignFilters(priced, { type: 'all', etsy: 'all', priceDiffers: true }).map((d) => d.id)).toEqual([
            'drift',
        ]);
    });

    it('returns everything for all', () => {
        expect(applyDesignFilters(designs, { type: 'all', etsy: 'all', priceDiffers: false })).toHaveLength(4);
    });
});
