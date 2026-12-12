import { describe, expect, it } from 'vite-plus/test';

import { designRef, errorMessageOf, namesOf } from './describe';

describe('describe helpers', () => {
    it('takes the message from an Error and the text of anything else', () => {
        expect(errorMessageOf(new Error('Response was not ok 502: Bad Gateway'))).toBe(
            'Response was not ok 502: Bad Gateway'
        );
        expect(errorMessageOf('boom')).toBe('boom');
    });

    it('joins the names of a list and skips unnamed entries', () => {
        expect(namesOf([{ name: 'Silver Spacer' }, { name: undefined }, { name: 'Amethyst Bead' }])).toBe(
            'Silver Spacer, Amethyst Bead'
        );
        expect(namesOf(undefined)).toBe('');
    });

    it('names a design by id and name', () => {
        expect(designRef({ id: 'd1', name: 'Ring', price: 4 } as { id: string; name: string })).toEqual({
            designId: 'd1',
            designName: 'Ring',
        });
    });
});
