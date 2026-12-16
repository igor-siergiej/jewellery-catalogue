import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vite-plus/test';

import { MissingAlertsBanner } from '.';

describe('MissingAlertsBanner', () => {
    it('names the bulk action with the number of materials it will change', () => {
        const onSet = vi.fn();

        render(<MissingAlertsBanner count={9} isSetting={false} onSet={onSet} />);
        fireEvent.click(screen.getByRole('button', { name: 'Set alert to 1 pack for 9 materials' }));

        expect(onSet).toHaveBeenCalledTimes(1);
    });

    it('uses the singular for one material', () => {
        render(<MissingAlertsBanner count={1} isSetting={false} onSet={() => {}} />);

        expect(screen.getByRole('button', { name: 'Set alert to 1 pack for 1 material' })).toBeTruthy();
    });

    it('is not shown when every material has an alert', () => {
        const { container } = render(<MissingAlertsBanner count={0} isSetting={false} onSet={() => {}} />);

        expect(container.firstChild).toBeNull();
    });
});
