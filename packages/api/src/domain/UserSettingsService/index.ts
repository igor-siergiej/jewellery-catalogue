import type { Design, UserSettings } from '@jewellery-catalogue/types';

import { DEFAULT_HOURLY_WAGE, DEFAULT_PROFIT_MARGIN, withSuggestedPrices } from '../../utils/suggested-price';
import type { DesignRepository } from '../DesignRepository';
import type { UserSettingsRepository } from '../UserSettingsRepository';

const DEFAULT_ETSY_DESCRIPTION_TEMPLATE = '{description}';

export class UserSettingsService {
    constructor(
        private readonly settingsRepo: UserSettingsRepository,
        private readonly designRepo: DesignRepository
    ) {}

    async get(userId: string): Promise<UserSettings> {
        const stored = await this.settingsRepo.getByUserId(userId);

        const defaults: UserSettings = {
            userId,
            hourlyWage: DEFAULT_HOURLY_WAGE,
            profitMargin: DEFAULT_PROFIT_MARGIN,
            etsyDescriptionTemplate: DEFAULT_ETSY_DESCRIPTION_TEMPLATE,
            etsyTaxonomyMap: {},
            etsyShippingProfileId: null,
            makeToOrder: false,
            ignoredEtsyListingIds: [],
        };

        // Documents saved before the single pricing model carry markupMultiplier and hourlyRate; they are dropped.
        const {
            markupMultiplier: _markup,
            hourlyRate: _rate,
            ...current
        } = (stored ?? {}) as Partial<UserSettings> & Record<string, unknown>;

        return { ...defaults, ...current };
    }

    async upsert(
        userId: string,
        updates: {
            hourlyWage: number;
            profitMargin: number;
            etsyDescriptionTemplate: string;
            etsyTaxonomyMap: Record<string, number>;
            etsyShippingProfileId: number | null;
            makeToOrder?: boolean;
        }
    ): Promise<UserSettings> {
        // The Settings form does not send makeToOrder or the ignored listings, so a save keeps what is stored.
        const { makeToOrder: requested, ...rest } = updates;
        const stored = await this.settingsRepo.getByUserId(userId);
        const makeToOrder = requested ?? stored?.makeToOrder;
        const ignoredEtsyListingIds = stored?.ignoredEtsyListingIds;

        const settings: UserSettings = {
            userId,
            ...rest,
            ...(makeToOrder === undefined ? {} : { makeToOrder }),
            ...(ignoredEtsyListingIds === undefined ? {} : { ignoredEtsyListingIds }),
        };

        await this.settingsRepo.upsert(settings);

        return settings;
    }

    async ignoreEtsyListing(userId: string, listingId: number): Promise<UserSettings> {
        await this.settingsRepo.addIgnoredEtsyListing(userId, listingId);

        return this.get(userId);
    }

    async unignoreEtsyListing(userId: string, listingId: number): Promise<UserSettings> {
        await this.settingsRepo.removeIgnoredEtsyListing(userId, listingId);

        return this.get(userId);
    }

    // Only the suggested price is recomputed: a selling price is the seller's (or Etsy's) and is never written here.
    // fallow-ignore-next-line unused-class-member
    async recalculatePricesForMaterial(
        materialId: string,
        userId: string
    ): Promise<{ updated: number; total: number }> {
        const settings = await this.get(userId);
        const designs = await this.designRepo.findByMaterialId(materialId);

        return this.recalculateSuggestedPrices(
            designs.filter((d) => d.userId === userId),
            settings
        );
    }

    async recalculatePrices(userId: string): Promise<{ updated: number; total: number }> {
        const [settings, designs] = await Promise.all([this.get(userId), this.designRepo.getByUserId(userId)]);

        return this.recalculateSuggestedPrices(designs, settings);
    }

    private async recalculateSuggestedPrices(
        designs: Design[],
        settings: UserSettings
    ): Promise<{ updated: number; total: number }> {
        for (const design of designs) {
            await this.designRepo.update(
                design.id,
                withSuggestedPrices(design, settings.hourlyWage, settings.profitMargin)
            );
        }

        return { updated: designs.length, total: designs.length };
    }
}
