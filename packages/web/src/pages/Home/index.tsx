import { useAuth } from '@imapps/web-utils';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';

import { getDesignsQuery } from '@/api/endpoints/getDesigns';
import { getMaterialsQuery } from '@/api/endpoints/getMaterials';
import { EtsyReconnectPrompt } from '@/components/EtsyReconnectPrompt';
import { MaterialsRunningLow } from '@/components/MaterialsRunningLow';
import { MissingAlertsNotice } from '@/components/MissingAlertsNotice';
import { SalesDashboard } from '@/components/SalesDashboard';
import { StateView } from '@/components/StateView';
import { StockLedger } from '@/components/StockLedger';
import { StockSidePanel } from '@/components/StockSidePanel';
import { Button } from '@/components/ui/button';
import { ADD_DESIGN_PAGE } from '@/constants/routes';
import { useEtsyConnection } from '@/hooks/useEtsyConnection';
import { useEtsyListings } from '@/hooks/useEtsyListings';
import { useProducible } from '@/hooks/useProducible';
import { useUserSettings } from '@/hooks/useUserSettings';
import { isNotOnEtsyYet } from '@/lib/etsyStatus';
import { buildLowMaterialLines } from '@/lib/lowMaterials';
import { buildStockRows, type StockRow } from '@/lib/stockLedger';
import { pluralise } from '@/lib/utils';
import { EVENTS, track } from '@/utils/analytics';
import { getLowStockMaterials, getMaterialsWithoutAlert } from '@/utils/lowStock';

const LISTINGS_STALE_MS = 5 * 60 * 1000;

const summarise = (rows: StockRow[]) => {
    const out = rows.filter((r) => r.severity === 'out').length;
    const low = rows.filter((r) => r.severity === 'low').length;

    const parts = [
        out > 0 && `${pluralise(out, 'design')} out of stock`,
        low > 0 && `${pluralise(low, 'design')} running low`,
    ].filter(Boolean);

    if (parts.length) return parts.join(', ');

    return 'Everything is in stock';
};

const names = (rows: StockRow[]) => rows.map((r) => r.design.name).join(', ');

const stockOverview = (rows: StockRow[], notOnEtsyCount: number) => {
    const out = rows.filter((r) => r.severity === 'out');
    const low = rows.filter((r) => r.severity === 'low');
    const producible = rows.filter((r) => (r.canMake ?? 0) > 0);

    return {
        designCount: rows.length,
        outOfStockCount: out.length,
        outOfStockNames: names(out),
        lowStockCount: low.length,
        lowStockNames: names(low),
        producibleCount: producible.length,
        producibleNames: names(producible),
        notOnEtsyCount,
    };
};

const AddDesignButton = () => (
    <Button asChild>
        <Link to={ADD_DESIGN_PAGE.route}>
            <Plus />
            Add design
        </Link>
    </Button>
);

const Home = () => {
    const { accessToken, login, logout } = useAuth();
    const producible = useProducible();
    const { makeToOrder, ignoredEtsyListingIds, isLoading: settingsLoading } = useUserSettings();
    const { connected: etsyConnected } = useEtsyConnection();

    const {
        listings,
        isSuccess: listingsLoaded,
        reconnectRequired,
    } = useEtsyListings(etsyConnected, LISTINGS_STALE_MS);

    const designsQuery = useQuery({
        ...getDesignsQuery(() => accessToken, login, logout),
        enabled: !!accessToken,
    });

    const materialsQuery = useQuery({
        ...getMaterialsQuery(() => accessToken, login, logout),
        enabled: !!accessToken,
    });

    const designs = designsQuery.data;
    const materials = materialsQuery.data;

    const lowMaterialLines = useMemo(
        () => (makeToOrder && materials && designs ? buildLowMaterialLines(materials, designs) : []),
        [makeToOrder, materials, designs]
    );

    const rows = useMemo(() => (designs ? buildStockRows(designs, producible) : []), [designs, producible]);
    const overviewShown = useRef(false);

    // Wait for the producible figures so "can make" is real, then report once per visit.
    useEffect(() => {
        if (makeToOrder || overviewShown.current || !designs || rows.length === 0 || producible.size === 0) return;
        overviewShown.current = true;
        track(EVENTS.stockOverviewShown, stockOverview(rows, designs.filter(isNotOnEtsyYet).length));
    }, [makeToOrder, designs, rows, producible]);

    if (designsQuery.isError) {
        return (
            <div className="p-4 md:p-6">
                <StateView kind="error" what="your stock" onRetry={() => designsQuery.refetch()} />
            </div>
        );
    }

    if (makeToOrder && materialsQuery.isError) {
        return (
            <div className="p-4 md:p-6">
                <StateView kind="error" what="your materials" onRetry={() => materialsQuery.refetch()} />
            </div>
        );
    }

    if (!designs || settingsLoading || (makeToOrder && !materials)) {
        return (
            <div className="p-4 md:p-6">
                <StateView kind="loading" what="your stock" />
            </div>
        );
    }

    // Make-to-order: finished stock is noise, so the page is the materials to buy, then the sales.
    if (makeToOrder) {
        return (
            <div className="space-y-6 p-4 md:p-6">
                <div className="min-w-0">
                    <h1 className="font-display text-3xl font-semibold">Stock</h1>
                    <p className="text-sm text-muted-foreground">
                        {lowMaterialLines.length > 0
                            ? `${pluralise(lowMaterialLines.length, 'material')} running low`
                            : 'All materials stocked'}
                    </p>
                </div>

                <MissingAlertsNotice makeToOrder count={getMaterialsWithoutAlert(materials).length} />
                <MaterialsRunningLow lines={lowMaterialLines} />

                {etsyConnected && (reconnectRequired ? <EtsyReconnectPrompt /> : <SalesDashboard />)}
            </div>
        );
    }

    const unlinkedListingsCount =
        etsyConnected && listingsLoaded
            ? listings.filter((l) => l.linkedDesignId === null && !ignoredEtsyListingIds.includes(l.listingId)).length
            : null;

    return (
        <div className="space-y-6 p-4 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                    <h1 className="font-display text-3xl font-semibold">Stock</h1>
                    {rows.length > 0 && <p className="text-sm text-muted-foreground">{summarise(rows)}</p>}
                </div>
                {rows.length > 0 && <AddDesignButton />}
            </div>

            {rows.length === 0 ? (
                <StateView
                    kind="empty"
                    title="No designs yet"
                    body="Add your first design to start tracking stock."
                    action={<AddDesignButton />}
                />
            ) : (
                <div className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[minmax(0,1fr)_16rem] lg:grid-cols-[minmax(0,1fr)_18rem]">
                    <StockLedger rows={rows} />
                    <StockSidePanel
                        notOnEtsyCount={designs.filter(isNotOnEtsyYet).length}
                        unlinkedListingsCount={unlinkedListingsCount}
                        reconnectRequired={reconnectRequired}
                        lowMaterials={materials && getLowStockMaterials(materials)}
                    />
                </div>
            )}

            {etsyConnected && (reconnectRequired ? <EtsyReconnectPrompt /> : <SalesDashboard />)}
        </div>
    );
};

export default Home;
