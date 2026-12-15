import type { ProducibleSummary } from '@jewellery-catalogue/types';

import type { DesignRepository } from '../DesignRepository';
import type { MaterialRepository } from '../MaterialRepository';
import { summariseProducible } from './plan';

export class ProductionPlanner {
    constructor(
        private readonly designRepo: DesignRepository,
        private readonly materialRepo: MaterialRepository
    ) {}

    private async load(userId: string) {
        const [designs, materials] = await Promise.all([
            this.designRepo.getByUserId(userId),
            this.materialRepo.getByUserId(userId),
        ]);

        return {
            designsById: new Map(designs.map((d) => [d.id, d])),
            materialsById: new Map(materials.map((m) => [m.id, m])),
        };
    }

    // fallow-ignore-next-line unused-class-member
    async getProducible(userId: string): Promise<ProducibleSummary[]> {
        const { designsById, materialsById } = await this.load(userId);

        return [...designsById.values()].map((design) => summariseProducible(design, materialsById));
    }
}
