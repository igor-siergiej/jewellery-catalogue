import { describe, expect, it } from 'bun:test';

import { proposeShortName, suggestShortName } from './index';

describe('proposeShortName', () => {
    it.each([
        ['Silver Hoop Earrings, Handmade Gift for Her', 'Silver Hoop Earrings'],
        ['Blue Bead Necklace - Boho Jewellery', 'Blue Bead Necklace'],
        ['Blue Bead Necklace – Boho Jewellery', 'Blue Bead Necklace'],
        ['Blue Bead Necklace—Boho', 'Blue Bead Necklace'],
        ['Wire Wrapped Ring: Gift for Mum', 'Wire Wrapped Ring'],
        ['Sterling-silver Ring', 'Sterling-silver Ring'],
        ['Simple Ring', 'Simple Ring'],
        ['  Padded Name  , tail', 'Padded Name'],
        [', leading comma', ', leading comma'],
    ])('%j becomes %j', (title, expected) => {
        expect(proposeShortName(title)).toBe(expected);
    });
});

describe('suggestShortName', () => {
    it('proposes the first clause for a design named after its listing title', () => {
        expect(suggestShortName('Silver Hoops, Gift for Her', 'Silver Hoops, Gift for Her')).toBe('Silver Hoops');
    });

    it('proposes nothing for a design that already has its own name', () => {
        expect(suggestShortName('Silver Hoops', 'Silver Hoops, Gift for Her')).toBeUndefined();
    });

    it('proposes nothing when the title has no shorter clause', () => {
        expect(suggestShortName('Silver Hoops', 'Silver Hoops')).toBeUndefined();
    });
});
