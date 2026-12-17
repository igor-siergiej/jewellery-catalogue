import type { Design, DesignVariant } from '@jewellery-catalogue/types';
import { describe, expect, it } from 'vite-plus/test';

import { priceDiffersFromSuggestion, sellingPriceDiffers } from './priceDrift';

const design = (over: Partial<Design>) => ({ id: 'x', name: 'x', timeRequired: '01:00', ...over }) as Design;

const variant = (sellingPrice: number, suggestedPrice?: number): DesignVariant => ({
    id: 'v',
    optionIds: [],
    name: 'v',
    totalQuantity: 0,
    totalMaterialCosts: 1,
    sellingPrice,
    suggestedPrice,
});

describe('sellingPriceDiffers', () => {
    it.each([
        [6, 19.55, true],
        [19.55, 19.55, false],
        [19.55, 19.554, false],
        [19.55, 19.56, true],
        [6, undefined, false],
    ])('selling £%s against suggested %s is %s', (selling, suggested, expected) => {
        expect(sellingPriceDiffers(selling, suggested)).toBe(expected);
    });
});

describe('priceDiffersFromSuggestion', () => {
    it('compares the design prices when it has no variants', () => {
        expect(priceDiffersFromSuggestion(design({ sellingPrice: 6, suggestedPrice: 19.55 }))).toBe(true);
        expect(priceDiffersFromSuggestion(design({ sellingPrice: 6, suggestedPrice: 6 }))).toBe(false);
    });

    it('is true when any one variant differs, whatever the design-level prices say', () => {
        expect(
            priceDiffersFromSuggestion(
                design({ sellingPrice: 6, suggestedPrice: 6, variants: [variant(6, 6), variant(8, 20)] })
            )
        ).toBe(true);
    });

    it('is false when every variant sells at its suggested price', () => {
        expect(
            priceDiffersFromSuggestion(
                design({ sellingPrice: 1, suggestedPrice: 50, variants: [variant(6, 6), variant(8, 8)] })
            )
        ).toBe(false);
    });

    it.each(['00:00', ''])(
        'is false for a design with making time %p, even with a stale suggestion',
        (timeRequired) => {
            expect(priceDiffersFromSuggestion(design({ timeRequired, sellingPrice: 6, suggestedPrice: 19.55 }))).toBe(
                false
            );
            expect(
                priceDiffersFromSuggestion(design({ timeRequired, sellingPrice: 6, variants: [variant(8, 20)] }))
            ).toBe(false);
        }
    );
});
