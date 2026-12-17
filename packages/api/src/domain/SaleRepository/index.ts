import type { Sale, SaleStatus } from '@jewellery-catalogue/types';

export interface SaleRepository {
    // Returns false when a sale with the same transactionId already exists.
    insertIfNew(sale: Sale): Promise<boolean>;
    getPendingByUserId(userId: string): Promise<Sale[]>;
    getUnmatchedByUserId(userId: string): Promise<Sale[]>;
    // from is inclusive and to exclusive; null leaves that end of the range open.
    getByUserIdSoldBetween(userId: string, from: number | null, to: number | null): Promise<Sale[]>;
    hasAnyForUser(userId: string): Promise<boolean>;
    getUnmatchedByListingId(userId: string, listingId: number): Promise<Sale[]>;
    // Credits an unmatched sale to a design for reporting only. Leaves a sale in any other status alone.
    attribute(transactionId: number, designId: string, variantId: string | null): Promise<void>;
    // Makes every sale of the listing that was attributed by linking unmatched again, and returns how many there were.
    // Sales matched by order sync are not touched.
    revertAttributed(userId: string, listingId: number): Promise<number>;
    setStatus(transactionId: number, status: SaleStatus): Promise<void>;
}
