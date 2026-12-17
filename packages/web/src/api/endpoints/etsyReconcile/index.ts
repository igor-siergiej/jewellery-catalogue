import { type Design, MethodType } from '@jewellery-catalogue/types';

import { DESIGNS_ENDPOINT, ETSY_RECONCILE_CREATE_ENDPOINT, ETSY_RECONCILE_LINK_ENDPOINT } from '../../endpoints';
import { makeRequestWithAutoRefresh } from '../../makeRequest';

export const makeCreateDesignFromListingRequest = (
    listingId: number,
    name: string,
    getAccessToken: () => string,
    onTokenRefresh: (newToken: string) => void,
    onTokenClear: () => void
) =>
    makeRequestWithAutoRefresh<{ designId: string }>(
        {
            pathname: ETSY_RECONCILE_CREATE_ENDPOINT,
            method: MethodType.POST,
            headers: { 'Content-Type': 'application/json' },
            operationString: 'create design from etsy listing',
            body: { listingId, name },
            accessToken: '',
        },
        getAccessToken,
        onTokenRefresh,
        onTokenClear
    );

export const makeLinkListingToDesignRequest = (
    listingId: number,
    designId: string,
    getAccessToken: () => string,
    onTokenRefresh: (newToken: string) => void,
    onTokenClear: () => void
) =>
    makeRequestWithAutoRefresh<{ message: string; variantWarnings: string[] }>(
        {
            pathname: ETSY_RECONCILE_LINK_ENDPOINT,
            method: MethodType.POST,
            headers: { 'Content-Type': 'application/json' },
            operationString: 'link etsy listing to design',
            body: { listingId, designId },
            accessToken: '',
        },
        getAccessToken,
        onTokenRefresh,
        onTokenClear
    );

/** Settles the short-name suggestion: with a name the design is renamed, without one it keeps its name. */
export const makeReviewShortNameRequest = (
    designId: string,
    name: string | undefined,
    getAccessToken: () => string,
    onTokenRefresh: (newToken: string) => void,
    onTokenClear: () => void
) =>
    makeRequestWithAutoRefresh<Design>(
        {
            pathname: `${DESIGNS_ENDPOINT}/${designId}/short-name`,
            method: MethodType.POST,
            headers: { 'Content-Type': 'application/json' },
            operationString: 'review design short name',
            body: { name },
            accessToken: '',
        },
        getAccessToken,
        onTokenRefresh,
        onTokenClear
    );
