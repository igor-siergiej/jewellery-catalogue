import { APIError } from '@imapps/api-utils/hono';
import type { Design, EtsyListingCopy } from '@jewellery-catalogue/types';

import { streamToBuffer } from '../../utils/streamToBuffer';
import type { DesignRepository } from '../DesignRepository';
import type { EtsyClient } from '../EtsyClient';
import type { EtsyConnectionService } from '../EtsyConnectionService';
import type { ImageService } from '../ImageService';
import type { UserSettingsService } from '../UserSettingsService';
import { buildDraftListingInput, buildInventoryProducts, renderDescriptionTemplate } from './mappers';

const MAX_VARIATION_GROUPS = 2;

export class EtsyPushService {
    constructor(
        private readonly designRepo: DesignRepository,
        private readonly imageService: ImageService,
        private readonly etsyClient: EtsyClient,
        private readonly etsyConnectionService: EtsyConnectionService,
        private readonly userSettingsService: UserSettingsService
    ) {}

    async push(
        designId: string,
        userId: string,
        overrides: { title?: string; description?: string; tags?: string[]; price?: number } = {}
    ): Promise<Design> {
        const design = await this.designRepo.getByIdAndUserId(designId, userId);
        if (!design) {
            throw new APIError('Design not found', 404);
        }

        if (design.etsy?.listingId && !design.etsy.pushIncomplete) {
            throw new APIError('Design is already on Etsy', 409);
        }

        if (design.catalogueOnly) {
            throw new APIError('Design is marked catalogue-only and cannot be sent to Etsy', 400);
        }

        const groups = design.variationGroups ?? [];
        if (groups.length > MAX_VARIATION_GROUPS) {
            throw new APIError(`Etsy supports at most ${MAX_VARIATION_GROUPS} variation properties`, 400);
        }

        const settings = await this.userSettingsService.get(userId);
        const { accessToken, shopId } = await this.etsyConnectionService.getPushCredentials(userId);

        let etsyListing: EtsyListingCopy | undefined = design.etsyListing;
        let listingId = design.etsy?.listingId;

        if (!listingId) {
            const taxonomyId = design.designType ? settings.etsyTaxonomyMap[design.designType] : undefined;
            if (!taxonomyId) {
                throw new APIError('No Etsy category is mapped for this design type', 400);
            }

            const shippingProfileId =
                settings.etsyShippingProfileId ?? (await this.resolveDefaultShippingProfileId(accessToken, shopId));
            const readinessStateId = await this.resolveDefaultReadinessStateId(accessToken, shopId);

            const saved = design.etsyListing;
            etsyListing = {
                title: overrides.title ?? saved?.title ?? design.name,
                description:
                    overrides.description ??
                    saved?.description ??
                    renderDescriptionTemplate(settings.etsyDescriptionTemplate, design),
                tags: overrides.tags ?? saved?.tags ?? [],
            };
            const price = overrides.price ?? design.sellingPrice;

            const draftInput = buildDraftListingInput({
                design,
                ...etsyListing,
                price,
                taxonomyId,
                shippingProfileId,
                readinessStateId,
            });
            const created = await this.etsyClient.createDraftListing(accessToken, shopId, draftInput);
            listingId = created.listingId;

            await this.designRepo.update(designId, {
                ...design,
                etsyListing,
                etsy: { listingId, state: 'draft', lastPushedAt: null, pushIncomplete: true },
            });
        }

        const alreadyUploaded = await this.etsyClient.getListingImages(accessToken, listingId);
        const remainingImageIds = design.imageIds.slice(alreadyUploaded.imageIds.length);

        for (const [index, imageId] of remainingImageIds.entries()) {
            const image = await this.imageService.getImage(imageId);
            const buffer = await streamToBuffer(image.stream);
            await this.etsyClient.uploadListingImage(
                accessToken,
                shopId,
                listingId,
                { buffer, contentType: image.contentType, filename: imageId },
                alreadyUploaded.imageIds.length + index + 1
            );
        }

        if (groups.length > 0 && design.variants && design.variants.length > 0) {
            const products = buildInventoryProducts(design.variants, groups);
            await this.etsyClient.updateListingInventory(accessToken, listingId, products);
        }

        const updated: Design = {
            ...design,
            ...(etsyListing ? { etsyListing } : {}),
            etsy: { listingId, state: 'draft', lastPushedAt: Date.now(), pushIncomplete: false },
        };
        await this.designRepo.update(designId, updated);

        return updated;
    }

    private async resolveDefaultShippingProfileId(accessToken: string, shopId: number): Promise<number> {
        const shippingProfiles = await this.etsyClient.getShopShippingProfiles(accessToken, shopId);
        if (shippingProfiles.length === 0) {
            throw new APIError(
                'No Etsy shipping profile found — create one in your Etsy shop settings before sending designs.',
                400
            );
        }
        if (shippingProfiles.length > 1) {
            throw new APIError(
                'Your Etsy shop has multiple shipping profiles — choose one in Settings before sending designs.',
                400
            );
        }
        return shippingProfiles[0].shippingProfileId;
    }

    private async resolveDefaultReadinessStateId(accessToken: string, shopId: number): Promise<number> {
        const readinessStates = await this.etsyClient.getShopReadinessStateDefinitions(accessToken, shopId);
        if (readinessStates.length === 0) {
            throw new APIError(
                'No Etsy processing profile found — create one in your Etsy shop settings before sending designs.',
                400
            );
        }

        // Designs are always listed as when_made: 'made_to_order', so prefer the shop's
        // matching processing profile over any 'ready_to_ship' one when both exist.
        const madeToOrder = readinessStates.find((r) => r.readinessState === 'made_to_order');
        if (madeToOrder) {
            return madeToOrder.readinessStateId;
        }
        if (readinessStates.length === 1) {
            return readinessStates[0].readinessStateId;
        }
        throw new APIError(
            "Your Etsy shop has multiple processing profiles and none are set to 'Made to order' — set one up in Etsy before sending designs.",
            400
        );
    }
}
