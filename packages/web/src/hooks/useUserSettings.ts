import { useAuth } from '@imapps/web-utils';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
    makeGetUserSettingsRequest,
    makeRecalculatePricesRequest,
    makeSetEtsyListingIgnoredRequest,
    makeUpdateUserSettingsRequest,
} from '../api/endpoints/userSettings';

const QUERY_KEY = ['user-settings'];
const NONE_IGNORED: number[] = [];

export const useUserSettings = () => {
    const { accessToken, login, logout } = useAuth();
    const queryClient = useQueryClient();

    const { data, isPending } = useQuery({
        queryKey: QUERY_KEY,
        queryFn: () => makeGetUserSettingsRequest(() => accessToken, login, logout),
        enabled: !!accessToken,
    });

    const updateMutation = useMutation({
        mutationFn: (updates: {
            hourlyWage: number;
            profitMargin: number;
            etsyDescriptionTemplate: string;
            etsyTaxonomyMap: Record<string, number>;
            etsyShippingProfileId: number | null;
            makeToOrder?: boolean;
        }) => makeUpdateUserSettingsRequest(updates, () => accessToken, login, logout),
        onSuccess: (updated) => {
            queryClient.setQueryData(QUERY_KEY, updated);
        },
    });

    const ignoreMutation = useMutation({
        mutationFn: ({ listingId, ignored }: { listingId: number; ignored: boolean }) =>
            makeSetEtsyListingIgnoredRequest(listingId, ignored, () => accessToken, login, logout),
        onSuccess: (updated) => {
            queryClient.setQueryData(QUERY_KEY, updated);
        },
    });

    const recalculateMutation = useMutation({
        mutationFn: () => makeRecalculatePricesRequest(() => accessToken, login, logout),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['designs'] });
        },
    });

    return {
        hourlyWage: data?.hourlyWage ?? 10,
        profitMargin: data?.profitMargin ?? 15,
        etsyDescriptionTemplate: data?.etsyDescriptionTemplate ?? '',
        etsyTaxonomyMap: data?.etsyTaxonomyMap ?? {},
        etsyShippingProfileId: data?.etsyShippingProfileId ?? null,
        makeToOrder: data?.makeToOrder ?? false,
        ignoredEtsyListingIds: data?.ignoredEtsyListingIds ?? NONE_IGNORED,
        setEtsyListingIgnored: ignoreMutation.mutateAsync,
        isSettingIgnored: ignoreMutation.isPending,
        // `isLoading` is false while the query is disabled awaiting the access token, which is when edits get lost.
        isLoading: isPending,
        updateSettings: updateMutation.mutateAsync,
        recalculate: recalculateMutation.mutateAsync,
        isRecalculating: recalculateMutation.isPending,
        recalculateResult: recalculateMutation.data,
        recalculateError: recalculateMutation.error,
    };
};
