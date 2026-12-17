import type { UserSettings } from '@jewellery-catalogue/types';

export interface UserSettingsRepository {
    getByUserId(userId: string): Promise<UserSettings | null>;
    upsert(settings: UserSettings): Promise<void>;
    // Atomic, so two devices ignoring listings at once do not lose one.
    addIgnoredEtsyListing(userId: string, listingId: number): Promise<void>;
    removeIgnoredEtsyListing(userId: string, listingId: number): Promise<void>;
}
