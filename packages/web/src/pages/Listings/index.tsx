import { useAuth } from '@imapps/web-utils';
import type { Design } from '@jewellery-catalogue/types';
import { useQuery } from '@tanstack/react-query';
import Fuse from 'fuse.js';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { getDesignsQuery } from '../../api/endpoints/getDesigns';
import { CreateFromListingDialog } from '../../components/CreateFromListingDialog';
import { EtsyReconnectPrompt } from '../../components/EtsyReconnectPrompt';
import { LinkDesignDialog } from '../../components/LinkDesignDialog';
import { ListingCopyRefresh } from '../../components/ListingCopyRefresh';
import { ListingsLedger } from '../../components/ListingsLedger';
import { NeedsLinkingPanel } from '../../components/NeedsLinkingPanel';
import { StateView } from '../../components/StateView';
import { Button } from '../../components/ui/button';
import { SETTINGS_PAGE, VIEW_DESIGN_PAGE } from '../../constants/routes';
import { useAlert } from '../../context/Alert';
import { AlertStoreActions } from '../../context/Alert/types';
import { useSearch } from '../../context/SearchContext';
import { useEtsyConnection } from '../../hooks/useEtsyConnection';
import { useEtsyListings } from '../../hooks/useEtsyListings';
import { useEtsyReconcile } from '../../hooks/useEtsyReconcile';
import { useLinkListing } from '../../hooks/useLinkListing';
import { useSearchAnalytics } from '../../hooks/useSearchAnalytics';
import { useUnmatchedEtsySales } from '../../hooks/useUnmatchedEtsySales';
import { useUserSettings } from '../../hooks/useUserSettings';
import { buildNeedsLinkingRows, type NeedsLinkingRow } from '../../lib/needsLinking';
import { pluralise } from '../../lib/utils';
import { EVENTS, track } from '../../utils/analytics';

const Listings = () => {
    const { accessToken, login, logout } = useAuth();
    const { connected: etsyConnected, isLoading: isConnectionLoading } = useEtsyConnection();
    const { listings, isLoading, isError, reconnectRequired, refetch } = useEtsyListings(etsyConnected);
    const { sales: unmatchedSales } = useUnmatchedEtsySales(etsyConnected);
    const navigate = useNavigate();
    const { createFromListing, isCreating } = useEtsyReconcile();
    const { link: linkListing, isLinking } = useLinkListing();
    const { ignoredEtsyListingIds, setEtsyListingIgnored, isSettingIgnored } = useUserSettings();
    const { dispatch } = useAlert();
    const [linkDialogListingId, setLinkDialogListingId] = useState<number | null>(null);
    const [createDialogListingId, setCreateDialogListingId] = useState<number | null>(null);
    const { searchQuery } = useSearch();

    const { data: designs } = useQuery({
        ...getDesignsQuery(() => accessToken, login, logout),
        enabled: etsyConnected && !!accessToken,
    });

    const designsById = useMemo(() => new Map((designs ?? []).map((d) => [d.id, d])), [designs]);

    const fuse = useMemo(() => {
        return new Fuse(listings, {
            keys: ['title'],
            threshold: 0.4,
            includeScore: true,
        });
    }, [listings]);

    const filteredListings = searchQuery ? fuse.search(searchQuery).map((result) => result.item) : listings;

    useSearchAnalytics('listings', filteredListings.length);

    const createDialogListing = listings.find((listing) => listing.listingId === createDialogListingId);

    const handleCreate = async (listingId: number, name: string) => {
        const { designId } = await createFromListing({ listingId, name });
        setCreateDialogListingId(null);
        navigate(VIEW_DESIGN_PAGE.getRoute(designId), { state: { from: 'listing' } });
    };

    const needsLinkingRows = useMemo(() => buildNeedsLinkingRows(unmatchedSales, listings), [unmatchedSales, listings]);

    const showError = (title: string, error: unknown) =>
        dispatch({
            type: AlertStoreActions.SHOW_ALERT,
            payload: {
                title,
                message: `Details: ${error instanceof Error ? error.message : 'Unknown error'}`,
                severity: 'error',
                variant: 'standard',
            },
        });

    const handleLinkSuggested = async (row: NeedsLinkingRow, design: Design) => {
        try {
            await linkListing(row.listingId, design.id);
        } catch (error) {
            showError(`Couldn't link ${row.title}`, error);
        }
    };

    const handleSetIgnored = async (row: NeedsLinkingRow, ignored: boolean) => {
        try {
            await setEtsyListingIgnored({ listingId: row.listingId, ignored });
            track(EVENTS.etsyListingIgnoreChanged, {
                etsyListingId: row.listingId,
                listingTitle: row.title,
                ignored,
            });
        } catch (error) {
            showError(`Couldn't ${ignored ? 'ignore' : 'unignore'} ${row.title}`, error);
        }
    };

    const handleLink = (listingId: number) => {
        track(EVENTS.etsyListingLinkStarted, {
            etsyListingId: listingId,
            listingTitle: listings.find((listing) => listing.listingId === listingId)?.title,
        });
        setLinkDialogListingId(listingId);
    };

    if (isConnectionLoading) {
        return (
            <div className="p-4 md:p-6">
                <StateView kind="loading" what="Etsy" />
            </div>
        );
    }

    if (!etsyConnected) {
        return (
            <div className="p-4 md:p-6">
                <StateView
                    kind="empty"
                    title="Etsy is not connected"
                    body="Connect your shop to see its listings here."
                    action={
                        <Button asChild>
                            <Link to={SETTINGS_PAGE.route}>Connect your Etsy shop</Link>
                        </Button>
                    }
                />
            </div>
        );
    }

    if (isLoading) {
        return (
            <div className="p-4 md:p-6">
                <StateView kind="loading" what="your Etsy listings" />
            </div>
        );
    }

    if (reconnectRequired) {
        return (
            <div className="p-4 md:p-6">
                <EtsyReconnectPrompt />
            </div>
        );
    }

    if (isError) {
        return (
            <div className="p-4 md:p-6">
                <StateView kind="error" what="your Etsy listings" onRetry={() => refetch()} />
            </div>
        );
    }

    return (
        <div className="space-y-6 p-4 md:p-6">
            <div>
                <h1 className="font-display text-3xl font-semibold">Etsy</h1>
                <p className="text-sm text-muted-foreground">
                    {pluralise(listings.length, 'listing')} on Etsy (active and sold out). Drafts sitting on Etsy
                    outside this app aren't included.
                </p>
            </div>

            <NeedsLinkingPanel
                rows={needsLinkingRows}
                ignoredListingIds={ignoredEtsyListingIds}
                designs={designs}
                busy={isLinking || isCreating || isSettingIgnored}
                onLinkSuggested={handleLinkSuggested}
                onLinkOther={handleLink}
                onCreate={setCreateDialogListingId}
                onIgnore={(row) => handleSetIgnored(row, true)}
                onUnignore={(row) => handleSetIgnored(row, false)}
            />

            <ListingCopyRefresh listings={listings.filter((l) => l.linkedDesignId !== null)} />

            {listings.length === 0 ? (
                <StateView
                    kind="empty"
                    title="No listings"
                    body="Your shop has no active or sold-out Etsy listings right now."
                />
            ) : filteredListings.length === 0 ? (
                <StateView kind="empty" title="No matching listings" body="Try a different search." />
            ) : (
                <ListingsLedger
                    listings={filteredListings}
                    designsById={designsById}
                    creating={isCreating}
                    onCreate={setCreateDialogListingId}
                    onLink={handleLink}
                />
            )}

            {createDialogListing && (
                <CreateFromListingDialog
                    listing={createDialogListing}
                    creating={isCreating}
                    onOpenChange={(o) => !o && setCreateDialogListingId(null)}
                    onCreate={handleCreate}
                />
            )}

            {linkDialogListingId !== null && (
                <LinkDesignDialog
                    listingId={linkDialogListingId}
                    open={linkDialogListingId !== null}
                    onOpenChange={(o) => !o && setLinkDialogListingId(null)}
                    onLinked={() => setLinkDialogListingId(null)}
                />
            )}
        </div>
    );
};

export default Listings;
