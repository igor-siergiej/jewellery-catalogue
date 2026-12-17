import type { Design } from '@jewellery-catalogue/types';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import { VIEW_DESIGN_PAGE } from '@/constants/routes';
import { type NeedsLinkingRow, suggestDesignForListing } from '@/lib/needsLinking';
import { pluralise } from '@/lib/utils';
import { EVENTS, track } from '@/utils/analytics';
import { formatDate } from '@/utils/formatDate';

interface NeedsLinkingPanelProps {
    rows: NeedsLinkingRow[];
    ignoredListingIds: number[];
    /** Undefined while designs load, when no suggestion can be made yet. */
    designs: Design[] | undefined;
    busy: boolean;
    onLinkSuggested: (row: NeedsLinkingRow, design: Design) => void;
    onLinkOther: (listingId: number) => void;
    onCreate: (listingId: number) => void;
    onIgnore: (row: NeedsLinkingRow) => void;
    onUnignore: (row: NeedsLinkingRow) => void;
}

const money = (value: number) => `£${value.toFixed(2)}`;

export const NeedsLinkingPanel = ({
    rows,
    ignoredListingIds,
    designs,
    busy,
    onLinkSuggested,
    onLinkOther,
    onCreate,
    onIgnore,
    onUnignore,
}: NeedsLinkingPanelProps) => {
    const [showIgnored, setShowIgnored] = useState(false);

    const ignored = useMemo(() => new Set(ignoredListingIds), [ignoredListingIds]);
    // A listing linked to a design has nothing to ignore: its row is about a missing option.
    const isIgnored = (row: NeedsLinkingRow) => !row.designId && ignored.has(row.listingId);
    const open = rows.filter((row) => !isIgnored(row));
    const ignoredRows = rows.filter(isIgnored);
    const shown = showIgnored ? [...open, ...ignoredRows] : open;
    const saleTotal = open.reduce((sum, row) => sum + row.saleCount, 0);

    const suggestions = useMemo(
        () =>
            new Map(
                designs
                    ? open
                          .filter((row) => !row.designId)
                          .map((row) => [row.listingId, suggestDesignForListing(row.title, designs)] as const)
                    : []
            ),
        // `open` is derived from `rows` and `ignored`.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [designs, rows, ignored]
    );

    // Once per distinct set of listings, not per render or refetch.
    const listingIds = open.map((row) => row.listingId).join(',');

    useEffect(() => {
        if (!listingIds) return;

        track(EVENTS.needsLinkingShown, {
            listings: open.length,
            sales: saleTotal,
            titles: open.map((row) => row.title).join(', '),
        });
        // `open` and `saleTotal` are represented by `listingIds`.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [listingIds]);

    if (rows.length === 0) return null;

    return (
        <section data-testid="needs-linking" className="rounded-lg border bg-card" aria-labelledby="needs-linking">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b px-4 py-3">
                <div className="min-w-0">
                    <h2 id="needs-linking" className="text-base font-semibold">
                        Needs linking
                    </h2>
                    <p className="text-sm text-muted-foreground" data-testid="needs-linking-totals">
                        {pluralise(open.length, 'listing')}, {pluralise(saleTotal, 'sale')}
                    </p>
                    <p className="text-sm text-muted-foreground">
                        These sales couldn't be matched to a design or variant, so stock was left unchanged. Link each
                        listing to a design so future sales are tracked.
                    </p>
                </div>
                {ignoredRows.length > 0 && (
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-11 md:min-h-8"
                        aria-pressed={showIgnored}
                        onClick={() => setShowIgnored((value) => !value)}
                    >
                        Ignored ({ignoredRows.length})
                    </Button>
                )}
            </div>
            {shown.length === 0 ? (
                <p className="px-4 py-3 text-sm text-muted-foreground">Nothing needs linking.</p>
            ) : (
                <ul className="divide-y px-4">
                    {shown.map((row) => {
                        const suggestion = suggestions.get(row.listingId) ?? null;
                        const rowIgnored = isIgnored(row);

                        return (
                            <li key={row.listingId} className="space-y-2 py-3 text-sm">
                                <div className="min-w-0">
                                    <p className="truncate font-medium" title={row.title}>
                                        {row.title}
                                    </p>
                                    <p className="text-muted-foreground">
                                        {pluralise(row.saleCount, 'sale')} · {money(row.revenue)} · last sale{' '}
                                        {formatDate(row.lastSoldAt)}
                                    </p>
                                    {row.designId && (
                                        <p className="text-muted-foreground">
                                            {row.missingOptions.length > 0
                                                ? `Option not on the design: ${row.missingOptions.join(', ')}`
                                                : 'The option bought is not on the design.'}
                                        </p>
                                    )}
                                    {suggestion && !rowIgnored && (
                                        <p>
                                            Suggested design: <span className="font-medium">{suggestion.name}</span>
                                        </p>
                                    )}
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {row.designId ? (
                                        <Link
                                            to={VIEW_DESIGN_PAGE.getRoute(row.designId)}
                                            state={{ from: 'listing' }}
                                            className="inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline md:min-h-0"
                                        >
                                            Variant not recognised: view design
                                        </Link>
                                    ) : rowIgnored ? (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            className="min-h-11 md:min-h-8"
                                            disabled={busy}
                                            onClick={() => onUnignore(row)}
                                        >
                                            Unignore
                                        </Button>
                                    ) : (
                                        <>
                                            {suggestion && (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    className="min-h-11 md:min-h-8"
                                                    disabled={busy}
                                                    onClick={() => onLinkSuggested(row, suggestion)}
                                                >
                                                    Link to suggested design
                                                </Button>
                                            )}
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                className="min-h-11 md:min-h-8"
                                                disabled={busy}
                                                onClick={() => onLinkOther(row.listingId)}
                                            >
                                                Link to another design
                                            </Button>
                                            {row.inShop && (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    className="min-h-11 md:min-h-8"
                                                    disabled={busy}
                                                    onClick={() => onCreate(row.listingId)}
                                                >
                                                    Create design from listing
                                                </Button>
                                            )}
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="ghost"
                                                className="min-h-11 md:min-h-8"
                                                disabled={busy}
                                                onClick={() => onIgnore(row)}
                                            >
                                                Ignore
                                            </Button>
                                        </>
                                    )}
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
};
