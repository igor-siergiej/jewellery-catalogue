import { RequestError } from '../api/makeRequest';

// The API answers 409 "Etsy connection is broken — reconnect required" when Etsy refuses to refresh the connection.
export const isReconnectRequired = (error: unknown): boolean =>
    error instanceof RequestError && error.status === 409 && /reconnect required/i.test(error.detail ?? '');
