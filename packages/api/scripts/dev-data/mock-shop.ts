// Derives an etsy-mock shop snapshot (listings and receipts with their real Etsy ids) from a catalogue
// export, so design.etsy.listingId and sales.receiptId line up with the mock.

export interface ExportedDesign {
    name?: unknown;
    description?: unknown;
    sellingPrice?: unknown;
    // Snapshots pulled before the price split still carry `price`.
    price?: unknown;
    totalQuantity?: unknown;
    etsy?: { listingId?: number; state?: string };
}

export interface ExportedSale {
    listingId: number;
    receiptId: number;
    transactionId: number;
    title: string;
    quantity: number;
    price: number;
    soldAt: number; // epoch ms
    variationLabel?: string;
}

interface MockListing {
    listingId: number;
    title: string;
    description: string;
    state: string;
    price: number;
    quantity: number;
}

interface MockReceipt {
    receiptId: number;
    createdAt: number; // epoch seconds
    transactions: Array<{
        transactionId: number;
        listingId: number;
        title: string;
        quantity: number;
        amount: number; // minor units
        variations: Array<{ formattedName: string; formattedValue: string }>;
    }>;
}

const stripHtml = (html: unknown): string =>
    (typeof html === 'string' ? html : '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&gt;/g, '>')
        .replace(/&lt;/g, '<')
        .replace(/&amp;/g, '&')
        .replace(/\s+/g, ' ')
        .trim();

// "Ring size: W UK/AU, Color: Gold" back into the name/value pairs Etsy sent. Splitting on ", "
// is safe for the values seen in practice; a value containing ", " just becomes a looser pair.
const parseVariationLabel = (label: string | undefined): MockReceipt['transactions'][number]['variations'] =>
    (label ?? '')
        .split(/,\s+(?=[^:,]+:)/)
        .map((part) => part.split(/:\s+/))
        .filter((pair): pair is [string, string] => pair.length === 2 && !!pair[0] && !!pair[1])
        .map(([formattedName, formattedValue]) => ({ formattedName, formattedValue }));

export const buildMockShop = (designs: ExportedDesign[], sales: ExportedSale[]) => {
    const listings = new Map<number, MockListing>();

    for (const d of designs) {
        const listingId = d.etsy?.listingId;

        if (!listingId) continue;

        listings.set(listingId, {
            listingId,
            title: String(d.name ?? ''),
            description: stripHtml(d.description),
            state: d.etsy?.state ?? 'active',
            price: Number(d.sellingPrice ?? d.price) || 1,
            quantity: Math.max(1, Number(d.totalQuantity) || 1),
        });
    }

    for (const s of sales) {
        if (!listings.has(s.listingId)) {
            listings.set(s.listingId, {
                listingId: s.listingId,
                title: s.title,
                description: '',
                state: 'active',
                price: s.price,
                quantity: 1,
            });
        }
    }

    const receipts = new Map<number, MockReceipt>();

    for (const s of sales) {
        const receipt = receipts.get(s.receiptId) ?? {
            receiptId: s.receiptId,
            createdAt: Math.floor(s.soldAt / 1000),
            transactions: [],
        };

        receipt.transactions.push({
            transactionId: s.transactionId,
            listingId: s.listingId,
            title: s.title,
            quantity: s.quantity,
            amount: Math.round(s.price * 100),
            variations: parseVariationLabel(s.variationLabel),
        });
        receipts.set(s.receiptId, receipt);
    }

    return { listings: [...listings.values()], receipts: [...receipts.values()] };
};
