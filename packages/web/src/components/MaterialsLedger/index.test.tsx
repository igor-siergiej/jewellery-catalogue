import { type Material, MaterialType } from '@jewellery-catalogue/types';
import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { MaterialsLedger } from '.';

vi.mock('@imapps/web-utils', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@imapps/web-utils')>()),
    useAuth: () => ({ accessToken: 't', login: () => {}, logout: () => {} }),
}));

const beads = (id: string, totalQuantity: number, lowStockThreshold?: number): Material =>
    ({
        id,
        type: MaterialType.BEAD,
        name: `Beads ${id}`,
        brand: 'Brand',
        totalQuantity,
        quantityPerPack: 10,
        pricePerPack: 5,
        lowStockThreshold,
    }) as unknown as Material;

const renderLedger = (materials: Material[]) =>
    render(<MaterialsLedger materials={materials} tab="all" sortKey="name" sortDirection="asc" onSort={() => {}} />);

const setWidth = (width: number) => Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });

describe('MaterialsLedger low stock', () => {
    beforeEach(() => {
        vi.stubGlobal(
            'matchMedia',
            vi.fn((query: string) => ({
                matches: false,
                media: query,
                addEventListener: () => {},
                removeEventListener: () => {},
            }))
        );
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    const rows: Material[] = [beads('low', 29, 3), beads('ok', 30, 3), beads('none', 0)];

    it('flags only the low desktop row with a labelled cue', () => {
        setWidth(1280);
        renderLedger(rows);

        const row = (name: string) => screen.getByText(name).closest('tr') as HTMLElement;

        expect(within(row('Beads low')).getByLabelText('Low stock')).toBeTruthy();
        expect(within(row('Beads ok')).queryByLabelText('Low stock')).toBeNull();
        expect(within(row('Beads none')).queryByLabelText('Low stock')).toBeNull();
    });

    it('flags only the low mobile card with a labelled cue', () => {
        setWidth(400);
        renderLedger(rows);

        const row = (name: string) => screen.getByText(name).closest('li') as HTMLElement;

        expect(within(row('Beads low')).getByLabelText('Low stock')).toBeTruthy();
        expect(within(row('Beads ok')).queryByLabelText('Low stock')).toBeNull();
        expect(within(row('Beads none')).queryByLabelText('Low stock')).toBeNull();
    });

    it('clears the cue once an edit lifts stock to the threshold', () => {
        setWidth(1280);
        const { rerender } = renderLedger([beads('x', 29, 3)]);

        expect(screen.getByLabelText('Low stock')).toBeTruthy();

        rerender(
            <MaterialsLedger
                materials={[beads('x', 30, 3)]}
                tab="all"
                sortKey="name"
                sortDirection="asc"
                onSort={() => {}}
            />
        );

        expect(screen.queryByLabelText('Low stock')).toBeNull();
    });
});
