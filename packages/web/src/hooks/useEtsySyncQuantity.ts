import { useAuth } from '@imapps/web-utils';
import type { Design } from '@jewellery-catalogue/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { makeSyncEtsyQuantityRequest } from '../api/endpoints/etsySyncQuantity';
import { EVENTS, track } from '../utils/analytics';
import { designRef, errorMessageOf } from '../utils/analytics/describe';

export const useEtsySyncQuantity = (design: Pick<Design, 'id' | 'name'>) => {
    const { accessToken, login, logout } = useAuth();
    const queryClient = useQueryClient();
    const designId = design.id;

    const syncMutation = useMutation({
        mutationFn: async () => {
            const startedAt = performance.now();

            try {
                const updated = await makeSyncEtsyQuantityRequest(designId, () => accessToken, login, logout);
                track(EVENTS.etsyQuantitySynced, {
                    ...designRef(design),
                    quantity: updated.totalQuantity,
                    etsyListingId: updated.etsy?.listingId,
                    durationMs: Math.round(performance.now() - startedAt),
                });

                return updated;
            } catch (e) {
                track(EVENTS.etsyQuantitySyncFailed, {
                    ...designRef(design),
                    durationMs: Math.round(performance.now() - startedAt),
                    errorMessage: errorMessageOf(e),
                });
                throw e;
            }
        },
        onSuccess: (updated) => {
            queryClient.setQueryData(['design', designId], updated);
        },
    });

    return {
        sync: syncMutation.mutateAsync,
        isSyncing: syncMutation.isPending,
        syncError: syncMutation.error,
    };
};
