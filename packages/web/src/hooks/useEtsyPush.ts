import { useAuth } from '@imapps/web-utils';
import type { Design } from '@jewellery-catalogue/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { type EtsyPushOverrides, makePushDesignToEtsyRequest } from '../api/endpoints/etsyPush';
import { EVENTS, track } from '../utils/analytics';
import { designRef, errorMessageOf } from '../utils/analytics/describe';

export const useEtsyPush = (design: Pick<Design, 'id' | 'name' | 'etsyListing'>) => {
    const { accessToken, login, logout } = useAuth();
    const queryClient = useQueryClient();
    const designId = design.id;

    const pushMutation = useMutation({
        mutationFn: async (overrides: EtsyPushOverrides) => {
            // A resumed push sends only the price, so the title is the one already on the listing.
            const listingTitle = overrides.title ?? design.etsyListing?.title ?? design.name;
            const startedAt = performance.now();
            track(EVENTS.etsyPushStarted, {
                ...designRef(design),
                listingTitle,
                price: overrides.price,
                tagCount: overrides.tags?.length ?? 0,
                resume: overrides.title === undefined,
            });

            try {
                const updated = await makePushDesignToEtsyRequest(
                    designId,
                    overrides,
                    () => accessToken,
                    login,
                    logout
                );

                track(EVENTS.etsyPushCompleted, {
                    ...designRef(design),
                    listingTitle,
                    price: overrides.price,
                    etsyListingId: updated.etsy?.listingId,
                    durationMs: Math.round(performance.now() - startedAt),
                });

                return updated;
            } catch (e) {
                track(EVENTS.etsyPushFailed, {
                    ...designRef(design),
                    listingTitle,
                    price: overrides.price,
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
        push: pushMutation.mutateAsync,
        isPushing: pushMutation.isPending,
        pushError: pushMutation.error,
    };
};
