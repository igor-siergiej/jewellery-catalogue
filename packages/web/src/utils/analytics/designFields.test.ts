import { describe, expect, it } from 'vite-plus/test';

import { designFields } from './designFields';

describe('designFields', () => {
    it('summarises a design form with material names and the text length without markup', () => {
        const fields = designFields({
            name: 'Spacer Studs',
            sellingPrice: 7.8,
            timeRequired: '30m',
            materials: [{ name: 'Silver Spacer' }, { name: 'Amethyst Bead' }] as never,
            images: ['a', 'b'],
            description: '<p>Dainty <strong>studs</strong>.</p>',
            makingNotes: 'Wrap twice.',
        });

        expect(fields).toMatchObject({
            designName: 'Spacer Studs',
            price: 7.8,
            materialNames: 'Silver Spacer, Amethyst Bead',
            materialCount: 2,
            imageCount: 2,
            variantCount: 0,
            descriptionLength: 13,
            makingNotesLength: 11,
        });
    });
});
