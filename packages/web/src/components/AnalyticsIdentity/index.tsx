import { useAuth, useUser } from '@imapps/web-utils';
import { useEffect } from 'react';

import { identify } from '@/utils/analytics';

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
        if (user) {
            const { id, ...profile } = user;
            identify(id, profile);
        }
    }, [user, accessToken]);

    return null;
};

export default AnalyticsIdentity;
