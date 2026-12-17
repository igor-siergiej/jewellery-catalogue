import { APIError } from '@imapps/api-utils/hono';
import type { Context } from 'hono';

import { dependencyContainer } from '../../dependencies';
import { DependencyToken } from '../../dependencies/types';
import type { UserSettingsService } from '../../domain/UserSettingsService';

type Ctx = Context<{ Variables: { userId: string } }>;

const getService = (): UserSettingsService => dependencyContainer.resolve(DependencyToken.UserSettingsService);

export const getUserSettings = async (c: Ctx) => c.json(await getService().get(c.get('userId')));

export const updateUserSettings = async (c: Ctx) => {
    const { hourlyWage, profitMargin, etsyDescriptionTemplate, etsyTaxonomyMap, etsyShippingProfileId, makeToOrder } =
        (await c.req.json()) as {
            hourlyWage?: number;
            profitMargin?: number;
            etsyDescriptionTemplate?: string;
            etsyTaxonomyMap?: Record<string, number>;
            etsyShippingProfileId?: number | null;
            makeToOrder?: boolean;
        };

    if (
        hourlyWage === undefined ||
        profitMargin === undefined ||
        etsyDescriptionTemplate === undefined ||
        etsyTaxonomyMap === undefined
    ) {
        throw new APIError('hourlyWage, profitMargin, etsyDescriptionTemplate and etsyTaxonomyMap are required', 400);
    }

    return c.json(
        await getService().upsert(c.get('userId'), {
            hourlyWage: Number(hourlyWage),
            profitMargin: Number(profitMargin),
            etsyDescriptionTemplate,
            etsyTaxonomyMap,
            etsyShippingProfileId: etsyShippingProfileId ?? null,
            makeToOrder,
        })
    );
};

const parseListingId = (c: Ctx): number => {
    const listingId = Number(c.req.param('listingId'));

    if (!Number.isSafeInteger(listingId) || listingId <= 0) throw new APIError('listingId must be a listing id', 400);

    return listingId;
};

export const ignoreEtsyListing = async (c: Ctx) =>
    c.json(await getService().ignoreEtsyListing(c.get('userId'), parseListingId(c)));

export const unignoreEtsyListing = async (c: Ctx) =>
    c.json(await getService().unignoreEtsyListing(c.get('userId'), parseListingId(c)));

export const recalculatePrices = async (c: Ctx) => c.json(await getService().recalculatePrices(c.get('userId')));
