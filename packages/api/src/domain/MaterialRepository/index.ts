import type { Material } from '@jewellery-catalogue/types';

import type { BaseRepository } from '../BaseRepository';

export type StockField = 'totalLength' | 'totalQuantity';

export interface MaterialRepository extends BaseRepository<Material> {
    getByUserId(userId: string): Promise<Array<Material>>;
    getByIdAndUserId(id: string, userId: string): Promise<Material | null>;
    // Atomically takes `amount` off a stock field, never below zero. Returns the material as it was
    // before the deduction, or null when it does not exist.
    deductStock(id: string, userId: string, field: StockField, amount: number): Promise<Material | null>;
}
