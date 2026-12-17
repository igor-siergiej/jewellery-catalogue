import type { MongoDbConnection } from '@imapps/api-utils';
import type { Material } from '@jewellery-catalogue/types';

import { CollectionNames, type Collections } from '../../dependencies/types';
import type { MaterialRepository, StockField } from '../../domain/MaterialRepository';
import { MongoRepository } from '../MongoRepository';

export class MongoMaterialRepository extends MongoRepository<Material> implements MaterialRepository {
    constructor(db: MongoDbConnection<Collections>) {
        super(db, CollectionNames.Materials);
    }

    protected usesObjectId(): boolean {
        return false; // Materials use string id, not ObjectId _id
    }

    async getByUserId(userId: string): Promise<Array<Material>> {
        return this.collection()
            .find({ userId }, { projection: { _id: 0 } })
            .toArray();
    }

    async getByIdAndUserId(id: string, userId: string): Promise<Material | null> {
        return this.collection().findOne({ id, userId }, { projection: { _id: 0 } });
    }

    async deductStock(id: string, userId: string, field: StockField, amount: number): Promise<Material | null> {
        return this.collection().findOneAndUpdate(
            { id, userId },
            [{ $set: { [field]: { $max: [0, { $subtract: [{ $ifNull: [`$${field}`, 0] }, amount] }] } } }],
            { returnDocument: 'before', projection: { _id: 0 } }
        );
    }
}
