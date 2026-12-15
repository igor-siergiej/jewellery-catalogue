import type { Context } from 'hono';

import { dependencyContainer } from '../../dependencies';
import { DependencyToken } from '../../dependencies/types';

type Ctx = Context<{ Variables: { userId: string } }>;

const getPlanner = () => dependencyContainer.resolve(DependencyToken.ProductionPlanner);

export const getProducible = async (c: Ctx) => c.json(await getPlanner().getProducible(c.get('userId')), 200);
