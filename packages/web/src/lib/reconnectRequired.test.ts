import { describe, expect, it } from 'vite-plus/test';

import { RequestError } from '../api/makeRequest';
import { isReconnectRequired } from './reconnectRequired';

describe('isReconnectRequired', () => {
    it.each([
        [
            'the API says the connection needs re-authorising',
            new RequestError('x', 409, 'Etsy connection is broken — reconnect required'),
            true,
        ],
        ['another 409', new RequestError('x', 409, 'This listing is already linked to a design'), false],
        ['a 502 from Etsy', new RequestError('x', 502, 'Etsy getShop failed: 503'), false],
        ['a 409 with no message', new RequestError('x', 409), false],
        ['a network failure', new TypeError('Failed to fetch'), false],
        ['no error', null, false],
    ])('%s', (_name, error, expected) => {
        expect(isReconnectRequired(error)).toBe(expected);
    });
});
