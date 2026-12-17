import { describe, expect, it } from 'bun:test';

import { formDesignSchema } from './index';

const empty = {
    name: '',
    timeRequired: '',
    materials: [],
    description: '',
    totalMaterialCosts: 0,
};

const messages = (input: Record<string, unknown>) => {
    const result = formDesignSchema.safeParse(input);

    return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

describe('formDesignSchema', () => {
    it('reports every missing required field at once, including the selling price of a design with no making time', () => {
        expect(messages({ ...empty, sellingPrice: undefined })).toEqual([
            'Please enter the design name',
            'Please enter the time required',
            'Please enter the selling price',
            'Please add at least one material or variation group',
        ]);
    });

    it('rejects a negative selling price', () => {
        expect(messages({ ...empty, name: 'x', timeRequired: '01:00', sellingPrice: -1 })).toContain(
            'Selling price must be 0 or greater'
        );
    });
});
