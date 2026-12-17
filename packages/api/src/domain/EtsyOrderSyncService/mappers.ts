import type { Design, Sale } from '@jewellery-catalogue/types';

import type { EtsyReceipt, EtsyReceiptTransaction } from '../EtsyClient';

const NOT_SOLD_STATUSES = new Set(['canceled', 'fully refunded']);

export const isCountableReceipt = (receipt: EtsyReceipt): boolean =>
    receipt.isPaid && !NOT_SOLD_STATUSES.has(receipt.status.toLowerCase());

export const normalise = (value: string): string =>
    value
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .trim()
        .toLowerCase();

// Variants are pushed to Etsy with the group's Etsy property (else its name) as the property name and the
// option's Etsy value (else its material name) as the value (see EtsyPushService buildInventoryProducts),
// so match on those.
export const findVariantId = (design: Design, variations: Array<{ name: string; value: string }>): string | null => {
    const groups = design.variationGroups ?? [];
    const sold = new Map(variations.map((v) => [normalise(v.name), normalise(v.value)]));

    const variant = (design.variants ?? []).find((candidate) =>
        groups.every((group) => {
            const option = group.options.find((o) => candidate.optionIds.includes(o.id));

            return (
                !option ||
                sold.get(normalise(group.etsyProperty ?? group.name)) ===
                    normalise(option.etsyValue ?? option.material.name)
            );
        })
    );

    return variant?.id ?? null;
};

// Inverse of the label buildSale stores ("Name: value, Name2: value2"), for sales saved without their raw variations.
// A value that itself contains ", " has no ": " in its tail, so the tail is joined back onto the previous value.
export const parseVariationLabel = (label: string | undefined): Array<{ name: string; value: string }> => {
    const variations: Array<{ name: string; value: string }> = [];

    for (const part of (label ?? '').split(', ')) {
        const separator = part.indexOf(': ');

        if (separator === -1) {
            const previous = variations.at(-1);

            if (previous) previous.value += `, ${part}`;
        } else {
            variations.push({ name: part.slice(0, separator), value: part.slice(separator + 2) });
        }
    }

    return variations;
};

export const buildSale = (args: {
    userId: string;
    receipt: EtsyReceipt;
    transaction: EtsyReceiptTransaction;
    designsByListingId: Map<number, Design>;
}): Sale => {
    const { userId, receipt, transaction, designsByListingId } = args;
    const design = designsByListingId.get(transaction.listingId) ?? null;
    const hasVariants = (design?.variants?.length ?? 0) > 0;
    const variantId = design && hasVariants ? findVariantId(design, transaction.variations) : null;
    const matched = design !== null && (!hasVariants || variantId !== null);
    const variationLabel = transaction.variations.map((v) => `${v.name}: ${v.value}`).join(', ');

    return {
        userId,
        designId: design?.id ?? null,
        variantId,
        listingId: transaction.listingId,
        receiptId: receipt.receiptId,
        transactionId: transaction.transactionId,
        title: transaction.title,
        ...(variationLabel ? { variationLabel } : {}),
        quantity: transaction.quantity,
        price: transaction.price,
        soldAt: receipt.createdAt,
        status: matched ? 'pending' : 'unmatched',
    };
};
