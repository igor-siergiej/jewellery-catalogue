import { describe, expect, it } from 'vite-plus/test';

import { diffFields } from './diff';

describe('diffFields', () => {
    it('names the changed fields with their old and new values', () => {
        const diff = diffFields(
            { name: 'Ring', price: 10, designType: 'RING' },
            { name: 'Gold Ring', price: 12, designType: 'RING' }
        );

        expect(diff.changedFields).toEqual(['name', 'price']);
        expect(diff.changes).toEqual({ name: { from: 'Ring', to: 'Gold Ring' }, price: { from: 10, to: 12 } });
    });

    it('reports nothing when every field is equal', () => {
        expect(
            diffFields(
                { name: 'Ring', materials: [{ id: 'a', qty: 2 }] },
                { name: 'Ring', materials: [{ id: 'a', qty: 2 }] }
            )
        ).toEqual({
            changedFields: [],
            changes: {},
        });
    });

    it('treats null, undefined, an empty string and an empty list as the same absence', () => {
        const diff = diffFields(
            { description: undefined, notes: null, tags: [], threshold: undefined },
            { description: '', notes: undefined, tags: undefined, threshold: null }
        );

        expect(diff.changedFields).toEqual([]);
    });

    it('reports a field that was set or cleared, including one present on one side only', () => {
        const diff = diffFields({ price: 5, note: 'x' }, { price: undefined, colour: 'red' });

        expect(diff.changedFields).toEqual(['price', 'colour', 'note']);
        expect(diff.changes.colour).toEqual({ from: undefined, to: 'red' });
        expect(diff.changes.price).toEqual({ from: 5, to: undefined });
    });

    it('compares lists and objects by value and reports them as JSON text', () => {
        const diff = diffFields(
            { materials: [{ id: 'a', qty: 2 }], tags: ['x', 'y'] },
            { materials: [{ id: 'a', qty: 3 }], tags: ['x', 'y'] }
        );

        expect(diff.changedFields).toEqual(['materials']);
        expect(diff.changes.materials).toEqual({ from: '[{"id":"a","qty":2}]', to: '[{"id":"a","qty":3}]' });
    });

    it('describes an unsaved file by name and size rather than as an empty object', () => {
        const file = new File(['abc'], 'ring.png', { type: 'image/png' });
        const diff = diffFields({ images: ['img-1'] }, { images: ['img-1', file] });

        expect(diff.changes.images.to).toBe('["img-1","ring.png (3 bytes)"]');
    });

    it('only looks at the listed fields when given them', () => {
        const diff = diffFields({ name: 'a', price: 1 }, { name: 'b', price: 2 }, ['price']);

        expect(diff.changedFields).toEqual(['price']);
    });
});
