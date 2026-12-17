import { APIError } from '@imapps/api-utils/hono';
import {
    type Design,
    type DesignVariant,
    plainTextToHtml,
    proposeShortName,
    type VariationGroup,
} from '@jewellery-catalogue/types';

import type { DesignRepository } from '../DesignRepository';
import type { EtsyClient } from '../EtsyClient';
import type { EtsyConnectionService } from '../EtsyConnectionService';
import { findVariantId, parseVariationLabel } from '../EtsyOrderSyncService/mappers';
import type { IdGenerator } from '../IdGenerator';
import type { MaterialRepository } from '../MaterialRepository';
import type { SaleRepository } from '../SaleRepository';
import { findVariantMismatches, mapEtsyInventoryToVariations } from './mappers';

export class EtsyReconcileService {
    constructor(
        private readonly designRepo: DesignRepository,
        private readonly etsyClient: EtsyClient,
        private readonly etsyConnectionService: EtsyConnectionService,
        private readonly idGenerator: IdGenerator,
        private readonly materialRepo: MaterialRepository,
        private readonly saleRepo: SaleRepository
    ) {}

    // Credits the listing's earlier unmatched sales to the design it has just been linked to, for reporting only:
    // stock was kept by hand before syncing, so nothing is deducted. The variant is set where the sale's Etsy
    // property/value matches one; otherwise the sale counts against the design as a whole.
    private async attributePastSales(design: Design, listingId: number, userId: string): Promise<void> {
        const hasVariants = (design.variants?.length ?? 0) > 0;

        for (const sale of await this.saleRepo.getUnmatchedByListingId(userId, listingId)) {
            const variantId = hasVariants ? findVariantId(design, parseVariationLabel(sale.variationLabel)) : null;

            await this.saleRepo.attribute(sale.transactionId, design.id, variantId);
        }
    }

    // Best-effort: a listing may have no inventory record at all (Etsy 404s), or the
    // token may lack scope — either way this must never block design creation itself.
    private async importVariations(
        listingId: number,
        userId: string
    ): Promise<{ variationGroups: VariationGroup[]; variants: DesignVariant[] }> {
        try {
            const [accessToken, materials] = await Promise.all([
                this.etsyConnectionService.getValidAccessToken(userId),
                this.materialRepo.getByUserId(userId),
            ]);

            const inventory = await this.etsyClient.getListingInventory(accessToken, listingId);
            const { variationGroups, variants } = mapEtsyInventoryToVariations(inventory, materials, this.idGenerator);

            return { variationGroups, variants };
        } catch {
            return { variationGroups: [], variants: [] };
        }
    }

    // Throws if the listing isn't an active listing in this user's shop, or is already
    // linked to one of their designs — the precondition shared by create-from and link-to.
    private async assertListingIsLinkable(listingId: number, userId: string): Promise<void> {
        const [shopId, accessToken] = await Promise.all([
            this.etsyConnectionService.getShopId(userId),
            this.etsyConnectionService.getValidAccessToken(userId),
        ]);

        const [listings, designs] = await Promise.all([
            this.etsyClient.getShopListingsByState(accessToken, shopId, 'active'),
            this.designRepo.getByUserId(userId),
        ]);

        if (!listings.some((l) => l.listingId === listingId)) {
            throw new APIError('Listing not found in your Etsy shop', 400);
        }

        if (designs.some((d) => d.etsy?.listingId === listingId)) {
            throw new APIError('This listing is already linked to a design', 409);
        }
    }

    // fallow-ignore-next-line unused-class-member
    async createDesignFromListing(listingId: number, userId: string, name?: string): Promise<{ designId: string }> {
        await this.assertListingIsLinkable(listingId, userId);

        const [detail, { variationGroups, variants }] = await Promise.all([
            this.etsyClient.getListingDetail(listingId),
            this.importVariations(listingId, userId),
        ]);

        const designId = this.idGenerator.generate();

        const design: Design = {
            id: designId,
            userId,
            // The design gets a short name of its own; the Etsy title stays with the listing's copy.
            name: name?.trim() || proposeShortName(detail.title),
            shortNameReviewed: true,
            etsyListing: { title: detail.title, description: detail.description, tags: detail.tags },
            description: plainTextToHtml(detail.description),
            timeRequired: '00:00',
            materials: [],
            imageIds: [],
            diagramImageIds: [],
            makingNotes: '',
            sellingPrice: detail.price,
            totalMaterialCosts: 0,
            dateAdded: new Date(),
            totalQuantity: 0,
            ...(variationGroups.length > 0 ? { variationGroups, variants } : {}),
            etsy: {
                listingId,
                state: 'active',
                lastPushedAt: null,
                pushIncomplete: true,
                imageUrls: detail.imageUrls,
                listingPrice: detail.price,
            },
        };

        await this.designRepo.insert(design);
        await this.attributePastSales(design, listingId, userId);

        return { designId };
    }

    // fallow-ignore-next-line unused-class-member
    async linkListingToDesign(
        listingId: number,
        designId: string,
        userId: string
    ): Promise<{ variantWarnings: string[] }> {
        const design = await this.designRepo.getByIdAndUserId(designId, userId);

        if (!design) {
            throw new APIError('Design not found', 404);
        }

        if (design.etsy?.listingId) {
            throw new APIError('This design is already linked to an Etsy listing', 409);
        }

        await this.assertListingIsLinkable(listingId, userId);

        const detail = await this.etsyClient.getListingDetail(listingId);

        const updated: Design = {
            ...design,
            sellingPrice: detail.price,
            etsy: {
                listingId,
                state: 'active',
                lastPushedAt: null,
                imageUrls: detail.imageUrls,
                listingPrice: detail.price,
            },
        };

        await this.designRepo.update(designId, updated);
        await this.attributePastSales(updated, listingId, userId);

        return { variantWarnings: await this.variantWarnings(updated, listingId, userId) };
    }

    // Detaches the design from its listing locally (nothing changes on Etsy) and takes back the sales that linking
    // credited to it. Sales that order sync matched stay with the design, as their stock was already deducted.
    // fallow-ignore-next-line unused-class-member
    async unlinkListingFromDesign(designId: string, userId: string): Promise<void> {
        const design = await this.designRepo.getByIdAndUserId(designId, userId);

        if (!design) {
            throw new APIError('Design not found', 404);
        }

        if (!design.etsy?.listingId) {
            throw new APIError('This design is not linked to an Etsy listing', 409);
        }

        const { etsy, ...unlinked } = design;

        await this.designRepo.update(designId, unlinked);
        await this.saleRepo.revertAttributed(userId, etsy.listingId);
    }

    // Best-effort, like importVariations: a missing inventory must not undo a link that has been made.
    private async variantWarnings(design: Design, listingId: number, userId: string): Promise<string[]> {
        if (!design.variants?.length) return [];

        try {
            const accessToken = await this.etsyConnectionService.getValidAccessToken(userId);
            const inventory = await this.etsyClient.getListingInventory(accessToken, listingId);

            return findVariantMismatches(design, inventory);
        } catch {
            return [];
        }
    }
}
