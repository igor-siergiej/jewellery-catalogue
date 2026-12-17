import { APIError } from '@imapps/api-utils/hono';
import type { Design } from '@jewellery-catalogue/types';

import type { DesignRepository } from '../DesignRepository';
import type { EtsyClient, EtsyShopListingSummary } from '../EtsyClient';
import type { EtsyConnectionService } from '../EtsyConnectionService';

export interface EtsyListingWithLinkStatus extends EtsyShopListingSummary {
    linkedDesignId: string | null;
}

export class EtsyStatusService {
    constructor(
        private readonly designRepo: DesignRepository,
        private readonly etsyClient: EtsyClient,
        private readonly etsyConnectionService: EtsyConnectionService
    ) {}

    // fallow-ignore-next-line unused-class-member
    async refreshStatus(designId: string, userId: string): Promise<Design> {
        const design = await this.designRepo.getByIdAndUserId(designId, userId);

        if (!design) {
            throw new APIError('Design not found', 404);
        }

        if (!design.etsy?.listingId) {
            throw new APIError('Design is not linked to an Etsy listing', 400);
        }

        const accessToken = await this.etsyConnectionService.getValidAccessToken(userId);
        const status = await this.etsyClient.getListing(accessToken, design.etsy.listingId);

        if (
            status.state === design.etsy.state &&
            status.price === design.etsy.listingPrice &&
            status.price === design.sellingPrice
        ) {
            return design;
        }

        const updated: Design = {
            ...design,
            // A linked design sells for what its listing sells for.
            sellingPrice: status.price,
            etsy: { ...design.etsy, state: status.state, listingPrice: status.price },
        };

        await this.designRepo.update(designId, updated);

        return updated;
    }

    // fallow-ignore-next-line unused-class-member
    async syncQuantityFromEtsy(designId: string, userId: string): Promise<Design> {
        const design = await this.designRepo.getByIdAndUserId(designId, userId);

        if (!design) {
            throw new APIError('Design not found', 404);
        }

        if (!design.etsy?.listingId) {
            throw new APIError('Design is not linked to an Etsy listing', 400);
        }

        if (design.variants && design.variants.length > 0) {
            throw new APIError('Cannot sync quantity from Etsy for a design with variants', 400);
        }

        const accessToken = await this.etsyConnectionService.getValidAccessToken(userId);
        const status = await this.etsyClient.getListing(accessToken, design.etsy.listingId);

        const updated: Design = { ...design, totalQuantity: status.quantity };
        await this.designRepo.update(designId, updated);

        return updated;
    }

    // fallow-ignore-next-line unused-class-member
    async listShopListings(userId: string): Promise<EtsyListingWithLinkStatus[]> {
        const shopId = await this.etsyConnectionService.getShopId(userId);

        const [[activeListings, soldOutListings], designs] = await Promise.all([
            this.etsyConnectionService.withAccessToken(userId, (accessToken) =>
                Promise.all([
                    this.etsyClient.getShopListingsByState(accessToken, shopId, 'active'),
                    this.etsyClient.getShopListingsByState(accessToken, shopId, 'sold_out'),
                ])
            ),
            this.designRepo.getByUserId(userId),
        ]);

        const listings = [...activeListings, ...soldOutListings];

        const designIdByListingId = new Map(
            designs
                .filter((d): d is Design & { etsy: NonNullable<Design['etsy']> } => !!d.etsy?.listingId)
                .map((d) => [d.etsy.listingId, d.id])
        );

        return listings.map((listing) => ({
            ...listing,
            linkedDesignId: designIdByListingId.get(listing.listingId) ?? null,
        }));
    }
}
