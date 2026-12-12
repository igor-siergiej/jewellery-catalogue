import { useAuth } from '@imapps/web-utils';
import type { Design } from '@jewellery-catalogue/types';
import { useMutation } from '@tanstack/react-query';

import { makeGenerateEtsyListingRequest } from '../api/endpoints/etsyListingCopy';
import { EVENTS, track } from '../utils/analytics';
import { designRef, errorMessageOf, namesOf } from '../utils/analytics/describe';

export const useGenerateEtsyListing = (design: Pick<Design, 'id' | 'name' | 'materials' | 'imageIds'>) => {
    const { accessToken, login, logout } = useAuth();

    const mutation = useMutation({
        mutationFn: async () => {
            const startedAt = performance.now();
            // The prompt is built on the server from the design's materials and photos.
            track(EVENTS.etsyListingGenerationStarted, {
                ...designRef(design),
                materialNames: namesOf(design.materials),
                imageCount: design.imageIds.length,
            });

            try {
                const copy = await makeGenerateEtsyListingRequest(design.id, () => accessToken, login, logout);
                track(EVENTS.etsyListingGenerationCompleted, {
                    ...designRef(design),
                    durationMs: Math.round(performance.now() - startedAt),
                    listingTitle: copy.title,
                    titleLength: copy.title.length,
                    description: copy.description,
                    descriptionLength: copy.description.length,
                    tagCount: copy.tags.length,
                    tags: copy.tags.join(', '),
                });

                return copy;
            } catch (e) {
                track(EVENTS.etsyListingGenerationFailed, {
                    ...designRef(design),
                    durationMs: Math.round(performance.now() - startedAt),
                    errorMessage: errorMessageOf(e),
                });
                throw e;
            }
        },
    });

    return {
        generate: mutation.mutate,
        isGenerating: mutation.isPending,
        generateError: mutation.error,
        resetGenerate: mutation.reset,
    };
};
