import { describe, expect, it } from 'vite-plus/test';

import { toEventPayload } from './payload';

describe('truncate', () => {
    it('leaves a 500 character string alone and cuts a 501 character one to 500 ending in an ellipsis', () => {
        expect(toEventPayload({ text: 'a'.repeat(500) }).text).toBe('a'.repeat(500));
        expect(toEventPayload({ text: 'a'.repeat(501) }).text).toBe(`${'a'.repeat(499)}…`);
    });
});

describe('toEventPayload', () => {
    it('flattens nested objects and arrays to dotted keys', () => {
        expect(
            toEventPayload({ connection: { rtt: 50, saveData: false }, tags: ['ring', 'gold'], name: 'Mari' })
        ).toEqual({
            'connection.rtt': 50,
            'connection.saveData': false,
            'tags.0': 'ring',
            'tags.1': 'gold',
            name: 'Mari',
        });
    });

    it('keeps typed text in full up to 500 characters and cuts the rest', () => {
        const payload = toEventPayload({ value: 'Silver hoop earrings', long: 'x'.repeat(900) });

        expect(payload.value).toBe('Silver hoop earrings');
        expect(String(payload.long)).toHaveLength(500);
    });

    it('drops values Umami cannot store', () => {
        expect(
            toEventPayload({ a: undefined, b: null, c: Number.NaN, d: Infinity, e: () => 1, f: 0, g: '', h: false })
        ).toEqual({ f: 0, g: '', h: false });
    });

    it('turns dates into ISO strings and stops at 50 properties', () => {
        expect(toEventPayload({ at: new Date('2026-12-12T10:00:00Z') })).toEqual({ at: '2026-12-12T10:00:00.000Z' });
        const many = Object.fromEntries(Array.from({ length: 80 }, (_, i) => [`k${i}`, i]));

        expect(Object.keys(toEventPayload(many))).toHaveLength(50);
    });

    it('returns an empty payload for no data', () => {
        expect(toEventPayload(undefined)).toEqual({});
    });
});
