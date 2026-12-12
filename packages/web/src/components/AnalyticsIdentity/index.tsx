import { useAuth, useUser } from '@imapps/web-utils';
import { useEffect } from 'react';

import { identify } from '@/utils/analytics';
import { getActor } from '@/utils/analytics/actor';

/**
 * Ties the analytics session to the signed-in user: on login, when the login switches to another
 * user, and when the access token is refreshed (the profile claims can change with it).
 */
const AnalyticsIdentity = (): null => {
    const { user } = useUser();
    const { accessToken } = useAuth();

    // The token is a dependency on purpose: a refresh re-identifies the session.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => {
        const actor = getActor();
        // Test traffic shares one distinct id per actor (`actor:claude`), signed in or not, so a heatmap or
        // session list filtered on it shows only that actor; the real user's id stays in `userId`.
        const distinctId = (id?: string): string | undefined => (actor === 'human' ? id : `actor:${actor}`);

        if (user) {
            const { id, ...profile } = user;
            identify(distinctId(id) as string, { ...profile, userId: id, actor });
        } else if (actor !== 'human') {
            identify(`actor:${actor}`, { actor });
        }
    }, [user, accessToken]);

    return null;
};

export default AnalyticsIdentity;
