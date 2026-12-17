import type { Design, Sale } from '@jewellery-catalogue/types';
import Fuse from 'fuse.js';

import type { EtsyListingWithLinkStatus } from '@/api/endpoints/etsyListings';

type ShopListing = Pick<EtsyListingWithLinkStatus, 'listingId' | 'title' | 'linkedDesignId'>;

export interface NeedsLinkingRow {
    listingId: number;
    title: string;
    saleCount: number;
    revenue: number;
    lastSoldAt: number;
    /** Set when the listing is linked to a design but its sales named an option the design does not have. */
    designId: string | null;
    /** The options (for example "Stone: Ruby") the design is missing; empty unless `designId` is set. */
    missingOptions: string[];
    /** False for a listing Etsy no longer returns (ended or deleted), which cannot be turned into a design. */
    inShop: boolean;
}

/**
 * One row per Etsy listing with unmatched sales, most sales first, then most revenue. A listing that has been linked
 * since its sales came in drops out, because linking it is all it needed; one linked at the time of the sale stays,
 * because its design lacked an option the buyer chose.
 */
export const buildNeedsLinkingRows = (sales: Sale[], listings: ShopListing[]): NeedsLinkingRow[] => {
    const shopListings = new Map(listings.map((listing) => [listing.listingId, listing]));
    const salesByListing = new Map<number, Sale[]>();

    for (const sale of sales) {
        salesByListing.set(sale.listingId, [...(salesByListing.get(sale.listingId) ?? []), sale]);
    }

    const rows: NeedsLinkingRow[] = [];

    for (const [listingId, listingSales] of salesByListing) {
        const shopListing = shopListings.get(listingId);
        const withDesign = listingSales.filter((sale) => sale.designId);
        const counted = withDesign.length > 0 ? withDesign : listingSales;

        if (withDesign.length === 0 && shopListing?.linkedDesignId) continue;

        const latest = counted.reduce((a, b) => (b.soldAt > a.soldAt ? b : a));

        rows.push({
            listingId,
            title: shopListing?.title ?? latest.title,
            saleCount: counted.length,
            revenue: counted.reduce((sum, sale) => sum + sale.price * sale.quantity, 0),
            lastSoldAt: latest.soldAt,
            designId: withDesign[0]?.designId ?? null,
            missingOptions: withDesign.length
                ? [
                      ...new Set(
                          withDesign.map((sale) => sale.variationLabel).filter((label): label is string => !!label)
                      ),
                  ]
                : [],
            inShop: !!shopListing,
        });
    }

    return rows.sort((a, b) => b.saleCount - a.saleCount || b.revenue - a.revenue);
};

// How far a word may differ from a title word and still count as the same (Fuse score, 0 is exact): "Assymetrical" is
// "Asymmetrical", "ring" is "rings", but "box" is not "bow".
const WORD_THRESHOLD = 0.3;

const words = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/**
 * The unlinked design whose name best fits an Etsy listing title, or null. Every word of the design's name has to
 * appear (approximately) in the title, and the design with the most words wins, so "Spiral ring" does not beat
 * "Asymmetrical spiral ring" for a listing about the latter. Only ever a suggestion for the seller to confirm.
 */
export const suggestDesignForListing = (listingTitle: string, designs: Design[]): Design | null => {
    const titleWords = new Fuse(words(listingTitle), { threshold: WORD_THRESHOLD, ignoreLocation: true });
    let best: { design: Design; wordCount: number } | null = null;

    for (const design of designs) {
        if (design.etsy?.listingId) continue;

        const nameWords = words(design.name);

        if (nameWords.length === 0 || !nameWords.every((word) => titleWords.search(word).length > 0)) continue;

        if (!best || nameWords.length > best.wordCount) best = { design, wordCount: nameWords.length };
    }

    return best?.design ?? null;
};
