import { Link } from 'react-router-dom';

import { MISSING_ALERTS_BANNER_ID } from '@/components/MissingAlertsBanner';
import { MATERIALS_PAGE } from '@/constants/routes';
import { pluralise } from '@/lib/utils';
import { EVENTS, track } from '@/utils/analytics';

interface MissingAlertsNoticeProps {
    makeToOrder: boolean;
    count: number;
}

/**
 * One line on the Stock page for a seller who makes to order: material levels only matter if every material can
 * warn, so it points at the bulk action on the Materials page.
 */
export const MissingAlertsNotice = ({ makeToOrder, count }: MissingAlertsNoticeProps) => {
    if (!makeToOrder || count === 0) return null;

    return (
        <p className="text-sm text-muted-foreground">
            {pluralise(count, 'material')} {count === 1 ? 'has' : 'have'} no low-stock alert.{' '}
            <Link
                to={`${MATERIALS_PAGE.route}#${MISSING_ALERTS_BANNER_ID}`}
                onClick={() => track(EVENTS.noAlertNoticeLinkClicked, { count })}
                className="inline-flex min-h-11 items-center font-medium text-primary hover:underline md:min-h-0"
            >
                Set alerts
            </Link>
        </p>
    );
};
