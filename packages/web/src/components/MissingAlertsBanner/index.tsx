import { DEFAULT_LOW_STOCK_THRESHOLD } from '@jewellery-catalogue/types';
import { Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { pluralise } from '@/lib/utils';

export const MISSING_ALERTS_BANNER_ID = 'set-alerts';

interface MissingAlertsBannerProps {
    count: number;
    isSetting: boolean;
    onSet: () => void;
}

/** Offers to give every material without a low-stock alert the default one, so none can run out unnoticed. */
export const MissingAlertsBanner = ({ count, isSetting, onSet }: MissingAlertsBannerProps) => {
    if (count === 0) return null;

    return (
        <section
            id={MISSING_ALERTS_BANNER_ID}
            aria-label="Materials without an alert"
            className="flex flex-col gap-3 rounded-md border bg-card p-4 md:flex-row md:items-center md:justify-between"
        >
            <p className="text-sm">
                {pluralise(count, 'material')} {count === 1 ? 'has' : 'have'} no low-stock alert, so{' '}
                {count === 1 ? 'it' : 'they'} will never show as running low.
            </p>
            <Button
                type="button"
                variant="outline"
                onClick={onSet}
                disabled={isSetting}
                className="min-h-11 md:min-h-9"
            >
                {isSetting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Set alert to {pluralise(DEFAULT_LOW_STOCK_THRESHOLD, 'pack')} for {pluralise(count, 'material')}
            </Button>
        </section>
    );
};
