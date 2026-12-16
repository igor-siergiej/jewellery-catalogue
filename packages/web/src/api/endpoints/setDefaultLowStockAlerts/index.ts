import { MethodType } from '@jewellery-catalogue/types';

import { DEFAULT_LOW_STOCK_ALERTS_ENDPOINT } from '../../endpoints';
import { makeRequestWithAutoRefresh } from '../../makeRequest';

const makeSetDefaultLowStockAlertsRequest = async (
    getAccessToken: () => string,
    onTokenRefresh: (newToken: string) => void,
    onTokenClear: () => void
) => {
    return await makeRequestWithAutoRefresh<{ updated: number }>(
        {
            pathname: DEFAULT_LOW_STOCK_ALERTS_ENDPOINT,
            method: MethodType.POST,
            headers: {
                'Content-Type': 'application/json',
            },
            operationString: 'set low-stock alerts',
            accessToken: '',
        },
        getAccessToken,
        onTokenRefresh,
        onTokenClear
    );
};

export default makeSetDefaultLowStockAlertsRequest;
