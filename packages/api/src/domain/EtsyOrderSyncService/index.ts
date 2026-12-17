import type { Logger } from '@imapps/api-utils';
import type { Design, EtsyConnection, Sale } from '@jewellery-catalogue/types';

import { etsySalesImportedTotal, etsySyncsTotal } from '../../infrastructure/metrics';
import { resolveVariantMaterials } from '../../utils/design-materials';
import { requiredStockAmount, stockFieldOf, stockOnHand } from '../../utils/material-conversion';
import type { DesignRepository } from '../DesignRepository';
import { type EtsyClient, EtsyForbiddenError } from '../EtsyClient';
import type { EtsyConnectionRepository } from '../EtsyConnectionRepository';
import type { EtsyConnectionService } from '../EtsyConnectionService';
import type { MaterialRepository } from '../MaterialRepository';
import type { SaleRepository } from '../SaleRepository';
import type { UserSettingsRepository } from '../UserSettingsRepository';
import { buildSale, isCountableReceipt } from './mappers';

// Re-read receipts modified shortly before the watermark; duplicates are dropped by transactionId.
const WATERMARK_OVERLAP_SECONDS = 60 * 60;

// Absorbs floating-point noise when comparing a material's stock with what a sale needs.
const SHORTFALL_EPSILON = 1e-9;

export interface OrderSyncResult {
    imported: number;
    applied: number;
    unmatched: number;
}

export class EtsyOrderSyncService {
    constructor(
        private readonly connectionRepo: EtsyConnectionRepository,
        private readonly connectionService: EtsyConnectionService,
        private readonly etsyClient: EtsyClient,
        private readonly designRepo: DesignRepository,
        private readonly saleRepo: SaleRepository,
        private readonly materialRepo: MaterialRepository,
        private readonly settingsRepo: UserSettingsRepository,
        private readonly logger: Logger,
        private readonly now: () => number = Date.now
    ) {}

    // fallow-ignore-next-line unused-class-member
    async syncAll(): Promise<void> {
        const connections = await this.connectionRepo.getAll();

        for (const connection of connections) {
            if (connection.broken) continue;

            try {
                const result = await this.syncConnection(connection);
                etsySyncsTotal.inc({ outcome: 'ok' });

                if (result.imported > 0) etsySalesImportedTotal.inc(result.imported);
                this.logger.info('Synced Etsy orders', { userId: connection.userId, ...result });
            } catch (error) {
                etsySyncsTotal.inc({ outcome: 'failed' });
                this.logger.error('Failed to sync Etsy orders', {
                    userId: connection.userId,
                    error: error instanceof Error ? error.message : error,
                });
            }
        }
    }

    async syncConnection(connection: EtsyConnection): Promise<OrderSyncResult> {
        const startedAt = Math.floor(this.now() / 1000);

        // Stock was maintained by hand before syncing existed, so only sales from now on count.
        if (connection.ordersSyncedThrough === undefined) {
            await this.connectionRepo.setOrdersSyncedThrough(connection.userId, startedAt);

            return { imported: 0, applied: 0, unmatched: 0 };
        }

        const accessToken = await this.connectionService.getValidAccessToken(connection.userId);

        let receipts: Awaited<ReturnType<EtsyClient['getShopReceipts']>>;

        try {
            receipts = await this.etsyClient.getShopReceipts(
                accessToken,
                connection.shopId,
                connection.ordersSyncedThrough - WATERMARK_OVERLAP_SECONDS
            );
        } catch (error) {
            if (error instanceof EtsyForbiddenError) {
                // Surfaces the existing "reconnect" prompt in Settings so the user re-grants scopes. A targeted
                // update, because `connection` may hold tokens that getValidAccessToken has just refreshed.
                await this.connectionRepo.markBroken(connection.userId);
            }

            throw error;
        }

        const designs = await this.designRepo.getByUserId(connection.userId);

        const designsByListingId = new Map(
            designs
                .filter((d): d is Design & { etsy: NonNullable<Design['etsy']> } => !!d.etsy?.listingId)
                .map((d) => [d.etsy.listingId, d])
        );

        let imported = 0;

        for (const receipt of receipts.filter(isCountableReceipt)) {
            for (const transaction of receipt.transactions) {
                const sale = buildSale({ userId: connection.userId, receipt, transaction, designsByListingId });

                if (await this.saleRepo.insertIfNew(sale)) {
                    imported++;
                    this.logger.info('sale.recorded', {
                        event: 'sale.recorded',
                        entityId: String(sale.transactionId),
                        userId: connection.userId,
                        listingId: sale.listingId,
                    });
                }
            }
        }

        const { applied, unmatched } = await this.applyPendingSales(connection.userId);
        await this.connectionRepo.setOrdersSyncedThrough(connection.userId, startedAt);

        return { imported, applied, unmatched };
    }

    // Also retries sales left pending by an earlier run that stopped part-way.
    private async applyPendingSales(userId: string): Promise<{ applied: number; unmatched: number }> {
        let applied = 0;
        let unmatched = 0;

        // Read when sales are applied, so only sales applied after the switch is turned on use up materials.
        const makeToOrder = (await this.settingsRepo.getByUserId(userId))?.makeToOrder === true;

        for (const sale of await this.saleRepo.getPendingByUserId(userId)) {
            if (!sale.designId) continue;

            const result = await this.designRepo.applyEtsySale({
                designId: sale.designId,
                userId,
                variantId: sale.variantId,
                transactionId: sale.transactionId,
                quantity: sale.quantity,
                ...(makeToOrder ? { makeToOrder } : {}),
            });

            if (makeToOrder && result === 'applied') {
                await this.useUpMaterials(sale.designId, userId, sale);
            }

            if (result === 'design_not_found') {
                await this.saleRepo.setStatus(sale.transactionId, 'unmatched');
                unmatched++;
                this.logger.info('sale.unmatched', {
                    event: 'sale.unmatched',
                    entityId: String(sale.transactionId),
                    userId,
                    listingId: sale.listingId,
                    quantity: sale.quantity,
                });
            } else {
                await this.saleRepo.setStatus(sale.transactionId, 'applied');
                applied++;
                this.logger.info('sale.applied', {
                    event: 'sale.applied',
                    entityId: String(sale.transactionId),
                    userId,
                    listingId: sale.listingId,
                    quantity: sale.quantity,
                });
            }
        }

        return { applied, unmatched };
    }

    // A make-to-order piece is made when it sells, so the sale takes the design's materials (shared plus the
    // sold variant's options) instead of finished stock. Runs once per sale: only the 'applied' result gets here.
    private async useUpMaterials(designId: string, userId: string, sale: Sale): Promise<void> {
        const design = await this.designRepo.getByIdAndUserId(designId, userId);

        if (!design) return;

        const variant = sale.variantId ? design.variants?.find((v) => v.id === sale.variantId) : undefined;

        const required = [
            ...design.materials,
            ...(variant ? resolveVariantMaterials(variant, design.variationGroups ?? []) : []),
        ];

        const amounts = new Map<string, number>();

        for (const material of required) {
            amounts.set(material.id, (amounts.get(material.id) ?? 0) + requiredStockAmount(material) * sale.quantity);
        }

        for (const [materialId, amount] of amounts) {
            const material = await this.materialRepo.getByIdAndUserId(materialId, userId);

            if (!material) continue;

            const before = await this.materialRepo.deductStock(materialId, userId, stockFieldOf(material), amount);

            if (!before) continue;

            const shortfall = amount - stockOnHand(before);

            if (shortfall > SHORTFALL_EPSILON) {
                this.logger.warn('sale.material_shortfall', {
                    event: 'sale.material_shortfall',
                    entityId: String(sale.transactionId),
                    userId,
                    materialId,
                    required: amount,
                    available: stockOnHand(before),
                    shortfall,
                });
            }
        }
    }

    // fallow-ignore-next-line unused-class-member
    async listUnmatchedSales(userId: string): Promise<Sale[]> {
        return this.saleRepo.getUnmatchedByUserId(userId);
    }
}
