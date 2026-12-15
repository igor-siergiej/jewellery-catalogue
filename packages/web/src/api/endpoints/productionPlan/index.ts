import { MethodType, type ProducibleSummary } from '@jewellery-catalogue/types';

import { PRODUCIBLE_ENDPOINT } from '../../endpoints';
import { makeRequestWithAutoRefresh } from '../../makeRequest';

export const makeGetProducibleRequest = (
    getAccessToken: () => string,
    onTokenRefresh: (newToken: string) => void,
    onTokenClear: () => void
) =>
    makeRequestWithAutoRefresh<ProducibleSummary[]>(
        {
            pathname: PRODUCIBLE_ENDPOINT,
            method: MethodType.GET,
            operationString: 'fetch producible quantities',
            accessToken: '',
        },
        getAccessToken,
        onTokenRefresh,
        onTokenClear
    );
