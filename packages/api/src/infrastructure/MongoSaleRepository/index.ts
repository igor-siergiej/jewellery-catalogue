import type { MongoDbConnection } from '@imapps/api-utils';
import type { Sale, SaleStatus } from '@jewellery-catalogue/types';

import { CollectionNames, type Collections } from '../../dependencies/types';
import type { SaleRepository } from '../../domain/SaleRepository';

const DUPLICATE_KEY_ERROR = 11000;

export const ensureSaleIndexes = async (db: MongoDbConnection<Collections>): Promise<void> => {
    const sales = db.getCollection(CollectionNames.Sales);
    await sales.createIndex({ transactionId: 1 }, { unique: true });
    await sales.createIndex({ userId: 1, status: 1 });
    await sales.createIndex({ userId: 1, soldAt: 1 });
};

export class MongoSaleRepository implements SaleRepository {
    constructor(private readonly db: MongoDbConnection<Collections>) {}

    private collection() {
        return this.db.getCollection(CollectionNames.Sales);
    }

    async insertIfNew(sale: Sale): Promise<boolean> {
        try {
            await this.collection().insertOne({ ...sale });
            return true;
        } catch (error) {
            if ((error as { code?: number }).code === DUPLICATE_KEY_ERROR) return false;
            throw error;
        }
    }

    async getPendingByUserId(userId: string): Promise<Sale[]> {
        return this.collection()
            .find({ userId, status: 'pending' }, { projection: { _id: 0 } })
            .toArray();
    }

    async getUnmatchedByUserId(userId: string): Promise<Sale[]> {
        return this.collection()
            .find({ userId, status: 'unmatched' }, { projection: { _id: 0 } })
            .sort({ soldAt: -1 })
            .toArray();
    }

    async getUnmatchedByListingId(userId: string, listingId: number): Promise<Sale[]> {
        return this.collection()
            .find({ userId, listingId, status: 'unmatched' }, { projection: { _id: 0 } })
            .toArray();
    }

    async attribute(transactionId: number, designId: string, variantId: string | null): Promise<void> {
        await this.collection().updateOne(
            { transactionId, status: 'unmatched' },
            { $set: { designId, variantId, status: 'attributed' } }
        );
    }

    async revertAttributed(userId: string, listingId: number): Promise<number> {
        const result = await this.collection().updateMany(
            { userId, listingId, status: 'attributed' },
            { $set: { designId: null, variantId: null, status: 'unmatched' } }
        );

        return result.modifiedCount;
    }

    async getByUserIdSoldBetween(userId: string, from: number | null, to: number | null): Promise<Sale[]> {
        const soldAt = {
            ...(from !== null ? { $gte: from } : {}),
            ...(to !== null ? { $lt: to } : {}),
        };
        return this.collection()
            .find({ userId, ...(Object.keys(soldAt).length > 0 ? { soldAt } : {}) }, { projection: { _id: 0 } })
            .toArray();
    }

    async hasAnyForUser(userId: string): Promise<boolean> {
        return (await this.collection().countDocuments({ userId }, { limit: 1 })) > 0;
    }

    async setStatus(transactionId: number, status: SaleStatus): Promise<void> {
        await this.collection().updateOne({ transactionId }, { $set: { status } });
    }
}
