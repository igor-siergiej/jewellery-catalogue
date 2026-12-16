import type { Logger } from '@imapps/api-utils';
import {
    type FormGoal,
    formGoalSchema,
    type Goal,
    type GoalSource,
    type UpdateGoal,
    updateGoalSchema,
} from '@jewellery-catalogue/types';

import type { EtsyClient } from '../EtsyClient';
import type { EtsyConnectionRepository } from '../EtsyConnectionRepository';
import type { GoalRepository } from '../GoalRepository';
import type { IdGenerator } from '../IdGenerator';

const isAchieved = (goal: Goal): boolean => goal.currentValue >= goal.targetValue;

/** The date the goal was reached: kept once set, stamped `now` when first reached, cleared when no longer reached. */
const achievedAtFor = (goal: Goal, now: Date): Date | undefined =>
    isAchieved(goal) ? (goal.achievedAt ?? now) : undefined;

export class GoalService {
    constructor(
        private readonly goalRepo: GoalRepository,
        private readonly idGenerator: IdGenerator,
        private readonly etsyClient: EtsyClient,
        private readonly etsyConnectionRepo: EtsyConnectionRepository,
        private readonly logger?: Logger
    ) {}

    // fallow-ignore-next-line unused-class-member
    async getGoalsByUserId(userId: string): Promise<Array<Goal>> {
        if (!userId) {
            throw Object.assign(new Error('User ID is required'), { status: 400 });
        }

        const goals = await this.goalRepo.getByUserId(userId);

        // Achieved goals go after active ones; each group keeps the repository's order.
        return [...goals.filter((g) => !isAchieved(g)), ...goals.filter(isAchieved)];
    }

    // fallow-ignore-next-line unused-class-member
    async addGoal(goalData: FormGoal, userId: string): Promise<Goal> {
        if (!userId) {
            throw Object.assign(new Error('User ID is required'), { status: 400 });
        }

        const result = formGoalSchema.safeParse(goalData);
        if (!result.success) {
            throw Object.assign(new Error('Invalid goal data'), { status: 400 });
        }

        const now = new Date();
        const currentValue =
            result.data.source === 'manual'
                ? (result.data.currentValue ?? 0)
                : await this.fetchEtsyValue(result.data.source, userId);

        const goal: Goal = {
            id: this.idGenerator.generate(),
            userId,
            title: result.data.title,
            targetValue: result.data.targetValue,
            currentValue,
            unit: result.data.unit,
            source: result.data.source,
            targetDate: result.data.targetDate,
            favourite: false,
            createdAt: now,
            updatedAt: now,
        };
        goal.achievedAt = achievedAtFor(goal, now);

        await this.goalRepo.insert(goal);

        this.logger?.info('goal.created', { event: 'goal.created', entityId: goal.id, userId });

        return goal;
    }

    // fallow-ignore-next-line unused-class-member
    async updateGoal(id: string, updates: UpdateGoal, userId: string): Promise<Goal> {
        if (!userId) {
            throw Object.assign(new Error('User ID is required'), { status: 400 });
        }

        const result = updateGoalSchema.safeParse(updates);
        if (!result.success) {
            throw Object.assign(new Error('Invalid goal data'), { status: 400 });
        }

        const existing = await this.goalRepo.getByIdAndUserId(id, userId);

        if (!existing) {
            throw Object.assign(new Error('Goal not found'), { status: 404 });
        }

        const now = new Date();
        const updated: Goal = { ...existing, ...result.data, updatedAt: now };
        updated.achievedAt = achievedAtFor(updated, now);

        await this.goalRepo.update(id, updated);

        this.logger?.info('goal.updated', { event: 'goal.updated', entityId: id, userId });

        return updated;
    }

    // fallow-ignore-next-line unused-class-member
    async syncFromEtsy(id: string, userId: string): Promise<Goal> {
        if (!userId) {
            throw Object.assign(new Error('User ID is required'), { status: 400 });
        }

        const existing = await this.goalRepo.getByIdAndUserId(id, userId);

        if (!existing) {
            throw Object.assign(new Error('Goal not found'), { status: 404 });
        }

        if (existing.source === 'manual') {
            throw Object.assign(new Error('Goal is not linked to Etsy'), { status: 400 });
        }

        const currentValue = await this.fetchEtsyValue(existing.source, userId);
        const now = new Date();
        const updated: Goal = { ...existing, currentValue, updatedAt: now };
        updated.achievedAt = achievedAtFor(updated, now);

        await this.goalRepo.update(id, updated);

        this.logger?.info('goal.synced_from_etsy', {
            event: 'goal.synced_from_etsy',
            entityId: id,
            userId,
            currentValue,
        });

        return updated;
    }

    // fallow-ignore-next-line unused-class-member
    async deleteGoal(id: string, userId: string): Promise<void> {
        if (!userId) {
            throw Object.assign(new Error('User ID is required'), { status: 400 });
        }

        const existing = await this.goalRepo.getByIdAndUserId(id, userId);

        if (!existing) {
            throw Object.assign(new Error('Goal not found'), { status: 404 });
        }

        await this.goalRepo.delete(id);
        this.logger?.info('goal.deleted', { event: 'goal.deleted', entityId: id, userId });
    }

    private async fetchEtsyValue(source: GoalSource, userId: string): Promise<number> {
        const connection = await this.etsyConnectionRepo.getByUserId(userId);

        if (!connection) {
            throw Object.assign(new Error('Etsy is not connected'), { status: 400 });
        }

        const shop = await this.etsyClient.getShop(connection.shopId);

        return source === 'etsy_active_listings' ? shop.listingActiveCount : shop.transactionSoldCount;
    }
}
