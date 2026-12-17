import { type Design, type Material, MaterialType } from '@jewellery-catalogue/types';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';

import { buildLowMaterialLines } from '@/lib/lowMaterials';

import { MaterialsRunningLow } from '.';

const bead = (id: string, name: string, totalQuantity: number) =>
    ({
        id,
        name,
        type: MaterialType.BEAD,
        totalQuantity,
        quantityPerPack: 50,
        lowStockThreshold: 2,
    }) as unknown as Material;

const ring = { id: 'd1', name: 'Beaded Ring', materials: [{ id: 'b1' }] } as unknown as Design;

const renderList = (materials: Material[]) =>
    render(
        <MemoryRouter>
            <MaterialsRunningLow lines={buildLowMaterialLines(materials, [ring])} />
        </MemoryRouter>
    );

describe('MaterialsRunningLow', () => {
    beforeEach(() => localStorage.clear());
    afterEach(cleanup);

    it('shows the amount left in pieces and packs, the threshold and the designs that use it', () => {
        renderList([bead('b1', 'Red Bead', 25)]);

        const row = screen.getByRole('listitem');
        expect(row.textContent).toContain('Red Bead');
        expect(row.textContent).toContain('25 pcs (0.5 packs)');
        expect(row.textContent).toContain('2 packs');
        expect(screen.getByRole('link', { name: 'Beaded Ring' }).getAttribute('href')).toBe('/designs/d1');
    });

    it('says all materials are stocked, with no Add all action, when none is low', () => {
        renderList([]);

        expect(screen.getByText('All materials stocked')).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Add all to shopping list' })).toBeNull();
    });

    it('ticks one material onto the shopping list, then Add all puts the rest on it', () => {
        renderList([bead('b1', 'Red Bead', 25), bead('b2', 'Blue Bead', 10)]);

        fireEvent.click(screen.getByRole('checkbox', { name: 'Blue Bead' }));
        expect(JSON.parse(localStorage.getItem('jewellery-catalogue.shopping-list') ?? '[]')).toEqual([
            { materialId: 'b2', packs: 1 },
        ]);

        fireEvent.click(screen.getByRole('button', { name: 'Add all to shopping list' }));
        expect(
            JSON.parse(localStorage.getItem('jewellery-catalogue.shopping-list') ?? '[]').map(
                (e: { materialId: string }) => e.materialId
            )
        ).toEqual(['b2', 'b1']);
    });
});
