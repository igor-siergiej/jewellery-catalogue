import { useAuth } from '@imapps/web-utils';
import { type Design, suggestShortName } from '@jewellery-catalogue/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { makeReviewShortNameRequest } from '@/api/endpoints/etsyReconcile';
import { Button } from '@/components/ui/button';
import { useEtsyConnection } from '@/hooks/useEtsyConnection';
import { useEtsyListings } from '@/hooks/useEtsyListings';

/**
 * A one-time offer to shorten a design that is still named after its Etsy listing title. Nothing is renamed until
 * she accepts, and either answer settles it for good.
 */
export const ShortNameSuggestion: React.FC<{ design: Design }> = ({ design }) => {
    const { accessToken, login, logout } = useAuth();
    const queryClient = useQueryClient();
    const { connected } = useEtsyConnection();
    const listingId = design.etsy?.listingId;
    const { listings } = useEtsyListings(connected && !!listingId && !design.shortNameReviewed);

    const review = useMutation({
        mutationFn: (name: string | undefined) =>
            makeReviewShortNameRequest(design.id, name, () => accessToken, login, logout),
        onSuccess: (updated) => {
            queryClient.setQueryData(['design', design.id], updated);
            queryClient.invalidateQueries({ queryKey: ['designs'] });
        },
    });

    const title = listings.find((listing) => listing.listingId === listingId)?.title;
    const suggestion = design.shortNameReviewed || !title ? undefined : suggestShortName(design.name, title);

    if (!suggestion) return null;

    return (
        <section
            aria-label="Short name suggestion"
            className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3"
        >
            <p className="text-sm">
                This design is named after its Etsy title. Use the shorter name{' '}
                <span className="font-medium">{suggestion}</span> in lists and on Stock? The Etsy title stays on the
                listing.
            </p>
            <div className="flex flex-wrap gap-2">
                <Button type="button" disabled={review.isPending} onClick={() => review.mutate(suggestion)}>
                    Use short name
                </Button>
                <Button
                    type="button"
                    variant="outline"
                    disabled={review.isPending}
                    onClick={() => review.mutate(undefined)}
                >
                    Keep full name
                </Button>
            </div>
        </section>
    );
};
