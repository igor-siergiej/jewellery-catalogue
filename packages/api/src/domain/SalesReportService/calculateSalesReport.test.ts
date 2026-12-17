import { describe, expect, it } from 'bun:test';

import type { Design, Sale } from '@jewellery-catalogue/types';

import { calculateSalesReport } from './calculateSalesReport';

const makeDesign = (overrides: Partial<Design> = {}): Design => ({
    id: 'ring',
    userId: 'user-1',
    name: 'Silver Ring',
    description: '',
    timeRequired: '01:30',
    materials: [],
    imageIds: [],
    diagramImageIds: [],
    makingNotes: '',
    price: 30,
    totalMaterialCosts: 4,
    dateAdded: new Date(),
    totalQuantity: 0,
    ...overrides,
});

let nextTransactionId = 1;

const makeSale = (overrides: Partial<Sale> = {}): Sale => ({
    userId: 'user-1',
    designId: 'ring',
    variantId: null,
    listingId: 1,
    receiptId: 1,
    transactionId: nextTransactionId++,
    title: 'Silver Ring',
    quantity: 1,
    price: 30,
    soldAt: 0,
    status: 'applied',
    ...overrides,
});

describe('calculateSalesReport', () => {
    it('returns zeroed totals and a null margin when there are no sales', () => {
        const report = calculateSalesReport({ sales: [], designs: [makeDesign()], hourlyWage: 10 });

        expect(report.totals).toEqual({
            unitsSold: 0,
            revenue: 0,
            materialCost: 0,
            labourCost: 0,
            profit: 0,
            marginPercent: null,
            designsMissingTime: 0,
        });
        expect(report.designs).toEqual([]);
    });

    it('computes revenue, material cost, labour cost and profit per design', () => {
        const report = calculateSalesReport({
            sales: [makeSale({ quantity: 2 }), makeSale()],
            designs: [makeDesign()],
            hourlyWage: 10,
        });

        // 3 units at £30, materials £4 each, 1.5h × £10 labour each
        expect(report.designs).toEqual([
            {
                designId: 'ring',
                name: 'Silver Ring',
                unitsSold: 3,
                revenue: 90,
                materialCost: 12,
                labourCost: 45,
                profit: 33,
                marginPercent: 36.67,
            },
        ]);
        expect(report.totals).toMatchObject({ unitsSold: 3, revenue: 90, profit: 33, marginPercent: 36.67 });
    });

    it.each([
        ['00:15', 2.5],
        ['00:00', null],
        ['', null],
        ['abc', null],
        ['2', 20],
    ])('charges making time %p at the hourly wage (labour %p)', (timeRequired, labourCost) => {
        const report = calculateSalesReport({
            sales: [makeSale()],
            designs: [makeDesign({ timeRequired })],
            hourlyWage: 10,
        });

        expect(report.designs[0]?.labourCost).toBe(labourCost);
    });

    it('shows no profit for a design with no making time and leaves it out of the labour and profit totals', () => {
        const report = calculateSalesReport({
            sales: [makeSale(), makeSale({ designId: 'charm', price: 10 })],
            designs: [makeDesign(), makeDesign({ id: 'charm', name: 'Charm', timeRequired: '00:00' })],
            hourlyWage: 10,
        });

        // ring: £30 - £4 materials - 1.5h × £10 = £11; charm: £10 revenue, £4 materials, labour unknown
        expect(report.designs.find((d) => d.designId === 'charm')).toMatchObject({
            labourCost: null,
            profit: null,
            marginPercent: null,
            materialCost: 4,
        });
        expect(report.totals).toEqual({
            unitsSold: 2,
            revenue: 40,
            materialCost: 8,
            labourCost: 15,
            profit: 11,
            marginPercent: 36.67,
            designsMissingTime: 1,
        });
    });

    it("uses the sold variant's material cost when the sale has one", () => {
        const design = makeDesign({
            timeRequired: '00:30',
            totalMaterialCosts: 0,
            variants: [
                { id: 'gold', optionIds: [], name: 'Gold', totalQuantity: 0, totalMaterialCosts: 9, sellingPrice: 40 },
            ],
        });

        const report = calculateSalesReport({
            sales: [makeSale({ variantId: 'gold', price: 40 })],
            designs: [design],
            hourlyWage: 10,
        });

        expect(report.designs[0]).toMatchObject({ materialCost: 9, labourCost: 5, profit: 26 });
    });

    it('keeps sales without a known design out of totals and reports them separately', () => {
        const report = calculateSalesReport({
            sales: [makeSale(), makeSale({ designId: null, quantity: 2, price: 12.5 }), makeSale({ designId: 'gone' })],
            designs: [makeDesign()],
            hourlyWage: 0,
        });

        expect(report.unmatched).toEqual({ unitsSold: 3, revenue: 55 });
        expect(report.totals).toMatchObject({ unitsSold: 1, revenue: 30 });
    });

    it('sorts designs by revenue so best sellers come first, and can show a loss', () => {
        const report = calculateSalesReport({
            sales: [
                makeSale({ designId: 'cheap', price: 5 }),
                makeSale({ designId: 'ring', price: 30 }),
                makeSale({ designId: 'cheap', price: 5 }),
            ],
            designs: [makeDesign(), makeDesign({ id: 'cheap', name: 'Cheap Charm', totalMaterialCosts: 6 })],
            hourlyWage: 0,
        });

        expect(report.designs.map((d) => d.designId)).toEqual(['ring', 'cheap']);
        expect(report.designs[1]).toMatchObject({ revenue: 10, materialCost: 12, profit: -2, marginPercent: -20 });
    });
});
