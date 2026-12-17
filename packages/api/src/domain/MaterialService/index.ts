import type { Logger } from '@imapps/api-utils';
import {
    DEFAULT_LOW_STOCK_THRESHOLD,
    type DesignVariant,
    type FormMaterial,
    FormMaterialSchemas,
    type Material,
    MaterialType,
    type RequiredMaterial,
    type UpdateMaterial,
    type VariationGroup,
} from '@jewellery-catalogue/types';

import { convertFormDataToMaterial } from '../../utils/material-conversion';
import type { DesignRepository } from '../DesignRepository';
import type { IdGenerator } from '../IdGenerator';
import type { MaterialRepository } from '../MaterialRepository';
import type { UserSettingsService } from '../UserSettingsService';

export class MaterialService {
    constructor(
        private readonly materialRepo: MaterialRepository,
        private readonly idGenerator: IdGenerator,
        private readonly designRepo: DesignRepository,
        private readonly userSettingsService: Pick<UserSettingsService, 'recalculatePricesForMaterial'>,
        private readonly logger?: Logger
    ) {}

    // fallow-ignore-next-line unused-class-member
    async getMaterialsByUserId(userId: string): Promise<Array<Material>> {
        if (!userId) {
            throw Object.assign(new Error('User ID is required'), { status: 400 });
        }

        return this.materialRepo.getByUserId(userId);
    }

    // fallow-ignore-next-line unused-class-member
    async getMaterial(id: string, userId: string): Promise<Material> {
        if (!id) {
            throw Object.assign(new Error('Material ID is required'), { status: 400 });
        }

        if (!userId) {
            throw Object.assign(new Error('User ID is required'), { status: 400 });
        }

        const material = await this.materialRepo.getByIdAndUserId(id, userId);

        if (!material) {
            throw Object.assign(new Error('Material not found'), { status: 404 });
        }

        return material;
    }

    // fallow-ignore-next-line unused-class-member
    async addMaterial(materialData: FormMaterial, userId: string): Promise<Material> {
        if (!userId) {
            throw Object.assign(new Error('User ID is required'), { status: 400 });
        }

        // Validate and convert material
        const material = this.validateAndConvertMaterial(materialData, userId);

        material.lowStockThreshold ??= DEFAULT_LOW_STOCK_THRESHOLD;

        await this.materialRepo.insert(material);

        this.logger?.info('material.created', { event: 'material.created', entityId: material.id, userId });

        return material;
    }

    /** Gives every material that has no low-stock alert the default one, and returns how many it changed. */
    // fallow-ignore-next-line unused-class-member
    async setDefaultLowStockAlerts(userId: string): Promise<{ updated: number }> {
        if (!userId) {
            throw Object.assign(new Error('User ID is required'), { status: 400 });
        }

        const materials = await this.materialRepo.getByUserId(userId);
        const withoutAlert = materials.filter((m) => m.lowStockThreshold == null);

        for (const material of withoutAlert) {
            await this.materialRepo.update(material.id, {
                ...material,
                lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD,
            });
        }

        this.logger?.info('materials.low_stock_defaults_set', {
            event: 'materials.low_stock_defaults_set',
            userId,
            updated: withoutAlert.length,
        });

        return { updated: withoutAlert.length };
    }

    // fallow-ignore-next-line unused-class-member
    async updateMaterial(
        id: string,
        updates: UpdateMaterial,
        userId: string
    ): Promise<{ material: Material; affectedDesignsCount: number; priceChanged: boolean }> {
        if (!id) {
            throw Object.assign(new Error('Material ID is required'), { status: 400 });
        }

        if (!userId) {
            throw Object.assign(new Error('User ID is required'), { status: 400 });
        }

        const existing = await this.materialRepo.getByIdAndUserId(id, userId);

        if (!existing) {
            throw Object.assign(new Error('Material not found'), { status: 404 });
        }

        const oldPerUnitPrice = this.getPerUnitPrice(existing);
        const processed = this.processUpdateMaterial(existing, updates);
        const newPerUnitPrice = this.getPerUnitPrice(processed);
        const priceChanged = oldPerUnitPrice !== newPerUnitPrice;

        await this.materialRepo.update(id, processed);

        const affectedDesignsCount = await this.propagateMaterialUpdateToDesigns(id, processed, userId);

        // The new cost moves each design's suggested price; its selling price is left as it is.
        if (priceChanged) await this.userSettingsService.recalculatePricesForMaterial(id, userId);

        this.logger?.info('material.updated', {
            event: 'material.updated',
            entityId: id,
            userId,
            priceChanged,
        });

        return { material: processed, affectedDesignsCount, priceChanged };
    }

    private getPerUnitPrice(material: Material): number {
        switch (material.type) {
            case MaterialType.WIRE:
            case MaterialType.CHAIN:
                return material.pricePerMeter ?? 0;
            case MaterialType.BEAD:
                return material.pricePerBead ?? 0;
            case MaterialType.EAR_HOOK:
                return material.pricePerPiece ?? 0;
            default:
                return 0;
        }
    }

    private async propagateMaterialUpdateToDesigns(
        materialId: string,
        updatedMaterial: Material,
        userId: string
    ): Promise<number> {
        const designs = await this.designRepo.findByMaterialId(materialId);
        let count = 0;

        for (const design of designs) {
            if (design.userId !== userId) continue;

            const updatedMaterials = design.materials.map((rm) => {
                if (rm.id !== materialId) return rm;

                return { ...rm, ...updatedMaterial };
            });

            const totalMaterialCosts = parseFloat(
                updatedMaterials.reduce((sum, rm) => sum + this.calculateRequiredMaterialCost(rm), 0).toFixed(2)
            );

            const variantUpdate = this.updateVariantMaterials(
                updatedMaterials,
                design.variationGroups,
                design.variants,
                materialId,
                updatedMaterial
            );

            await this.designRepo.update(design.id, {
                ...design,
                materials: updatedMaterials,
                totalMaterialCosts,
                ...(variantUpdate ?? {}),
            });
            count++;
        }

        return count;
    }

    private updateVariantMaterials(
        updatedSharedMaterials: RequiredMaterial[],
        variationGroups: VariationGroup[] | undefined,
        variants: DesignVariant[] | undefined,
        materialId: string,
        updatedMaterial: Material
    ): { variationGroups: VariationGroup[]; variants: DesignVariant[] } | undefined {
        if (!variationGroups?.length || !variants?.length) return undefined;

        const updatedGroups = variationGroups.map((group) => ({
            ...group,
            options: group.options.map((option) =>
                option.material.id === materialId
                    ? { ...option, material: { ...option.material, ...updatedMaterial } }
                    : option
            ),
        }));

        const updatedVariants = variants.map((variant) => {
            const optionMaterials = this.resolveVariantOptionMaterials(variant.optionIds, updatedGroups);

            const totalMaterialCosts = parseFloat(
                [...updatedSharedMaterials, ...optionMaterials]
                    .reduce((sum, rm) => sum + this.calculateRequiredMaterialCost(rm), 0)
                    .toFixed(2)
            );

            return { ...variant, totalMaterialCosts };
        });

        return { variationGroups: updatedGroups, variants: updatedVariants };
    }

    private resolveVariantOptionMaterials(optionIds: string[], groups: VariationGroup[]): RequiredMaterial[] {
        const materials: RequiredMaterial[] = [];

        for (const optionId of optionIds) {
            for (const group of groups) {
                const option = group.options.find((o) => o.id === optionId);

                if (option) {
                    materials.push(option.material);
                    break;
                }
            }
        }

        return materials;
    }

    private calculateRequiredMaterialCost(rm: RequiredMaterial): number {
        switch (rm.type) {
            case MaterialType.WIRE:
                return parseFloat(((rm.requiredLength / 100) * rm.pricePerMeter).toFixed(2));
            case MaterialType.BEAD:
                return parseFloat((rm.requiredQuantity * rm.pricePerBead).toFixed(2));
            case MaterialType.CHAIN: {
                if (!rm.pricePerMeter) return 0;

                return parseFloat(((rm.requiredLength / 100) * rm.pricePerMeter).toFixed(2));
            }

            case MaterialType.EAR_HOOK: {
                if (!rm.pricePerPiece) return 0;

                return parseFloat((rm.requiredQuantity * rm.pricePerPiece).toFixed(2));
            }

            default:
                return 0;
        }
    }

    private processUpdateMaterial(existing: Material, updates: UpdateMaterial): Material {
        if (updates.type && updates.type !== existing.type) {
            throw Object.assign(new Error('Cannot change material type'), { status: 400 });
        }

        const { addPacks, ...fields } = updates;
        // SAFETY: the type check above guarantees updates and existing are the same variant, and every
        // update field is an optional field of that variant.
        const merged = { ...existing, ...fields } as Material;

        if (!addPacks) return this.withPackPrice(merged);

        return this.withAddedPacks(merged, addPacks);
    }

    /** Per-unit price from the current pack price and pack size. */
    private withPackPrice(material: Material): Material {
        switch (material.type) {
            case MaterialType.WIRE:
            case MaterialType.CHAIN:
                return { ...material, pricePerMeter: material.pricePerPack / material.lengthPerPack };
            case MaterialType.BEAD:
                return { ...material, pricePerBead: material.pricePerPack / material.quantityPerPack };
            case MaterialType.EAR_HOOK:
                return { ...material, pricePerPiece: material.pricePerPack / material.quantityPerPack };
            default:
                return material;
        }
    }

    /**
     * Adds whole packs to stock and re-prices at the weighted average of the existing stock (at its old
     * per-unit price, or free when it has none) and the new packs. With no cost at all, the pack price is used.
     */
    private withAddedPacks(material: Material, packs: number): Material {
        const addedCost = packs * material.pricePerPack;

        switch (material.type) {
            case MaterialType.WIRE:
            case MaterialType.CHAIN: {
                const totalLength = material.totalLength + packs * material.lengthPerPack;
                const totalCost = material.totalLength * (material.pricePerMeter ?? 0) + addedCost;

                const pricePerMeter = totalCost
                    ? totalCost / totalLength
                    : material.pricePerPack / material.lengthPerPack;

                return { ...material, totalLength, pricePerMeter };
            }

            case MaterialType.BEAD: {
                const totalQuantity = material.totalQuantity + packs * material.quantityPerPack;
                const totalCost = material.totalQuantity * material.pricePerBead + addedCost;

                const pricePerBead = totalCost
                    ? totalCost / totalQuantity
                    : material.pricePerPack / material.quantityPerPack;

                return { ...material, totalQuantity, pricePerBead };
            }

            case MaterialType.EAR_HOOK: {
                const totalQuantity = material.totalQuantity + packs * material.quantityPerPack;
                const totalCost = material.totalQuantity * (material.pricePerPiece ?? 0) + addedCost;

                const pricePerPiece = totalCost
                    ? totalCost / totalQuantity
                    : material.pricePerPack / material.quantityPerPack;

                return { ...material, totalQuantity, pricePerPiece };
            }

            default:
                return material;
        }
    }

    // fallow-ignore-next-line unused-class-member
    async deleteMaterial(id: string, userId: string): Promise<void> {
        if (!id) {
            throw Object.assign(new Error('Material ID is required'), { status: 400 });
        }

        if (!userId) {
            throw Object.assign(new Error('User ID is required'), { status: 400 });
        }

        const material = await this.materialRepo.getByIdAndUserId(id, userId);

        if (!material) {
            throw Object.assign(new Error('Material not found'), { status: 404 });
        }

        await this.materialRepo.delete(id);
        this.logger?.info('material.deleted', { event: 'material.deleted', entityId: id, userId });
    }

    private validateAndConvertMaterial(materialData: FormMaterial, userId: string): Material {
        const materialType = materialData?.type;

        if (!(materialType in MaterialType)) {
            throw Object.assign(new Error(`Unknown material type: ${materialType}`), { status: 400 });
        }

        const schema = FormMaterialSchemas[materialType];

        const result = schema.safeParse(materialData);

        if (!result.success) {
            const issues = result.error.issues.map((issue) => ({
                path: issue.path.join('.'),
                message: issue.message,
            }));

            throw Object.assign(
                new Error(
                    `Validation failed for material of type '${materialType}':\n${issues
                        .map((i) => `- ${i.path}: ${i.message}`)
                        .join('\n')}`
                ),
                { status: 400, issues }
            );
        }

        const material = this.convertFormDataToMaterial(result.data);

        return {
            id: this.idGenerator.generate(),
            userId: userId,
            dateAdded: new Date(),
            ...material,
        } as Material;
    }

    private convertFormDataToMaterial(formData: FormMaterial): Partial<Material> {
        return convertFormDataToMaterial(formData);
    }
}
