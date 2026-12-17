import { useAuth } from '@imapps/web-utils';
import type { Design } from '@jewellery-catalogue/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import type { EtsyListingWithLinkStatus } from '../api/endpoints/etsyListings';
import { makeCreateDesignFromListingRequest, makeLinkListingToDesignRequest } from '../api/endpoints/etsyReconcile';
import { EVENTS, track } from '../utils/analytics';
import { errorMessageOf } from '../utils/analytics/describe';

export const useEtsyReconcile = () => {
    const { accessToken, login, logout } = useAuth();
    const queryClient = useQueryClient();

    const listingTitle = (listingId: number) =>
        queryClient
            .getQueryData<EtsyListingWithLinkStatus[]>(['etsy-listings'])
            ?.find((listing) => listing.listingId === listingId)?.title;

    const designName = (designId: string) =>
        queryClient.getQueryData<Design[]>(['designs'])?.find((design) => design.id === designId)?.name;

    const createMutation = useMutation({
        mutationFn: ({ listingId, name }: { listingId: number; name: string }) =>
            makeCreateDesignFromListingRequest(listingId, name, () => accessToken, login, logout),
        onMutate: () => performance.now(),
        onSuccess: ({ designId }, { listingId, name }, startedAt) => {
            queryClient.invalidateQueries({ queryKey: ['etsy-listings'] });
            queryClient.invalidateQueries({ queryKey: ['designs'] });
            track(EVENTS.etsyListingImported, {
                action: 'created',
                etsyListingId: listingId,
                listingTitle: listingTitle(listingId),
                designId,
                designName: name,
                durationMs: Math.round(performance.now() - startedAt),
            });
        },
        onError: (error, { listingId }, startedAt) =>
            track(EVENTS.etsyListingImportFailed, {
                action: 'created',
                etsyListingId: listingId,
                listingTitle: listingTitle(listingId),
                durationMs: Math.round(performance.now() - (startedAt ?? performance.now())),
                errorMessage: errorMessageOf(error),
            }),
    });

    const linkMutation = useMutation({
        mutationFn: ({ listingId, designId }: { listingId: number; designId: string }) =>
            makeLinkListingToDesignRequest(listingId, designId, () => accessToken, login, logout),
        onMutate: () => performance.now(),
        onSuccess: ({ variantWarnings }, { listingId, designId }, startedAt) => {
            queryClient.invalidateQueries({ queryKey: ['etsy-listings'] });
            queryClient.invalidateQueries({ queryKey: ['designs'] });
            track(EVENTS.etsyListingImported, {
                action: 'linked',
                etsyListingId: listingId,
                listingTitle: listingTitle(listingId),
                designId,
                designName: designName(designId),
                variantWarnings: variantWarnings?.join(' '),
                durationMs: Math.round(performance.now() - startedAt),
            });
        },
        onError: (error, { listingId, designId }, startedAt) =>
            track(EVENTS.etsyListingImportFailed, {
                action: 'linked',
                etsyListingId: listingId,
                listingTitle: listingTitle(listingId),
                designId,
                designName: designName(designId),
                durationMs: Math.round(performance.now() - (startedAt ?? performance.now())),
                errorMessage: errorMessageOf(error),
            }),
    });

    return {
        createFromListing: createMutation.mutateAsync,
        linkToDesign: linkMutation.mutateAsync,
        isCreating: createMutation.isPending,
        isLinking: linkMutation.isPending,
    };
};
