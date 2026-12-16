import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vite-plus/test';

import { MissingAlertsNotice } from '.';

const renderNotice = (makeToOrder: boolean, count: number) =>
    render(
        <MemoryRouter>
            <MissingAlertsNotice makeToOrder={makeToOrder} count={count} />
        </MemoryRouter>
    );

describe('MissingAlertsNotice', () => {
    it('counts the materials without an alert and links to the bulk action on the Materials page', () => {
        renderNotice(true, 9);

        expect(screen.getByText(/9 materials have no low-stock alert/)).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Set alerts' }).getAttribute('href')).toBe('/materials#set-alerts');
    });

    it('is hidden when make-to-order is off', () => {
        const { container } = renderNotice(false, 9);

        expect(container.firstChild).toBeNull();
    });

    it('is hidden when every material has an alert', () => {
        const { container } = renderNotice(true, 0);

        expect(container.firstChild).toBeNull();
    });
});
