import { useAuth } from '@imapps/web-utils';
import { useQuery } from '@tanstack/react-query';

import { type EtsyListingWithLinkStatus, makeGetEtsyListingsRequest } from '../api/endpoints/etsyListings';
import { isReconnectRequired } from '../lib/reconnectRequired';

export const useEtsyListings = (
    enabled: boolean,
    staleTime?: number
): {
    listings: EtsyListingWithLinkStatus[];
    isLoading: boolean;
    isError: boolean;
    reconnectRequired: boolean;
    refetch: () => void;
} => {
    const { accessToken, login, logout } = useAuth();

    const { data, isLoading, isError, error, refetch } = useQuery({
        queryKey: ['etsy-listings'],
        queryFn: () => makeGetEtsyListingsRequest(() => accessToken, login, logout),
        enabled: enabled && !!accessToken,
        staleTime,
    });

    return {
        listings: data ?? [],
        isLoading,
        isError,
        reconnectRequired: isReconnectRequired(error),
        refetch,
    };
};
