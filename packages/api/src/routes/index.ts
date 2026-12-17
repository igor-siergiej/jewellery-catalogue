import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';

import { config } from '../config';
import { dependencyContainer } from '../dependencies';
import { DependencyToken } from '../dependencies/types';
import {
    addDesign,
    deleteDesign,
    editDesignProperties,
    getDesign,
    getDesigns,
    reviewDesignShortName,
    updateDesign,
} from '../handlers/Design';
import { suggestDesignPrice } from '../handlers/DesignSuggestion';
import { createDraft, deleteDraft, getDraft, getDrafts, updateDraft, uploadDraftImage } from '../handlers/Draft';
import {
    applyEtsyListingCopy,
    createDesignFromEtsyListing,
    disconnectEtsyConnection,
    etsyOAuthCallback,
    generateEtsyListingCopy,
    getEtsyConnectionStatus,
    getEtsyShippingProfiles,
    getEtsyShopListings,
    getEtsyTaxonomy,
    getUnmatchedEtsySales,
    linkEtsyListingToDesign,
    proposeEtsyListingCopy,
    pushDesignToEtsy,
    refreshDesignEtsyStatus,
    startEtsyOAuth,
    syncDesignEtsyQuantity,
    unlinkEtsyListingFromDesign,
} from '../handlers/Etsy';
import { exportBackupJson, exportDesignsCsv, exportMaterialsCsv } from '../handlers/Export';
import { addGoal, deleteGoal, getGoals, syncGoalEtsyValue, updateGoal } from '../handlers/Goal';
import { getImage, uploadImage } from '../handlers/Image';
import { createReceiveLogs } from '../handlers/Log';
import {
    addMaterial,
    deleteMaterial,
    getMaterial,
    getMaterials,
    setDefaultLowStockAlerts,
    updateMaterial,
} from '../handlers/Material';
import { getProducible } from '../handlers/ProductionPlan';
import { getSalesReport } from '../handlers/Sales';
import { addTask, deleteTask, getTasks, updateTask } from '../handlers/Task';
import {
    getUserSettings,
    ignoreEtsyListing,
    recalculatePrices,
    unignoreEtsyListing,
    updateUserSettings,
} from '../handlers/UserSettings';
import { DEFAULT_LLM_MODEL } from '../infrastructure/OpenRouterVisionClient';
import { createAiUsageMiddleware } from '../middleware/aiUsage';
import { authenticate, authenticateImageRequest } from '../middleware/auth';

type Env = { Variables: { userId: string } };

const DEFAULT_AI_LIMIT_PER_HOUR = 20;
const DEFAULT_AI_LIMIT_PER_DAY = 100;

const aiUsage = createAiUsageMiddleware({
    repo: () => dependencyContainer.resolve(DependencyToken.AiUsageRepository),
    logger: () => dependencyContainer.resolve(DependencyToken.Logger),
    limits: () => ({
        perHour: config.get('aiLimitPerHour') ?? DEFAULT_AI_LIMIT_PER_HOUR,
        perDay: config.get('aiLimitPerDay') ?? DEFAULT_AI_LIMIT_PER_DAY,
    }),
    model: () => config.get('llmModel') || DEFAULT_LLM_MODEL,
});

const receiveLogs = createReceiveLogs({ logger: () => dependencyContainer.resolve(DependencyToken.Logger) });

export const createRoutes = (): Hono<Env> => {
    const app = new Hono<Env>();

    app.get('/api/health', async (c) => {
        try {
            const databaseConnectionExists = await dependencyContainer.resolve(DependencyToken.Database).ping();

            return c.body(null, databaseConnectionExists ? 200 : 500);
        } catch {
            return c.body(null, 500);
        }
    });

    app.post('/api/logs', bodyLimit({ maxSize: 64 * 1024 }), authenticate, receiveLogs);

    app.get('/api/user-settings', authenticate, getUserSettings);
    app.put('/api/user-settings', authenticate, updateUserSettings);
    app.put('/api/user-settings/ignored-etsy-listings/:listingId', authenticate, ignoreEtsyListing);
    app.delete('/api/user-settings/ignored-etsy-listings/:listingId', authenticate, unignoreEtsyListing);

    app.get('/api/etsy/oauth/start', authenticate, startEtsyOAuth);
    app.get('/api/etsy/oauth/callback', etsyOAuthCallback);
    app.get('/api/etsy/connection', authenticate, getEtsyConnectionStatus);
    app.delete('/api/etsy/connection', authenticate, disconnectEtsyConnection);
    app.post('/api/designs/:id/etsy-push', authenticate, pushDesignToEtsy);
    app.post(
        '/api/designs/:id/etsy-listing/generate',
        authenticate,
        aiUsage('etsy.listingCopy'),
        generateEtsyListingCopy
    );
    app.post('/api/designs/:id/price-suggestion', authenticate, aiUsage('design.priceSuggestion'), suggestDesignPrice);
    app.get('/api/etsy/taxonomy', authenticate, getEtsyTaxonomy);
    app.get('/api/etsy/shipping-profiles', authenticate, getEtsyShippingProfiles);
    app.get('/api/etsy/listings', authenticate, getEtsyShopListings);
    app.post(
        '/api/etsy/listings/:listingId/copy/propose',
        authenticate,
        aiUsage('etsy.listingCopyRefresh'),
        proposeEtsyListingCopy
    );
    app.put('/api/etsy/listings/:listingId/copy', authenticate, applyEtsyListingCopy);
    app.get('/api/etsy/sales/unmatched', authenticate, getUnmatchedEtsySales);
    app.get('/api/sales/report', authenticate, getSalesReport);
    app.post('/api/etsy/reconcile/create', authenticate, createDesignFromEtsyListing);
    app.post('/api/etsy/reconcile/link', authenticate, linkEtsyListingToDesign);
    app.post('/api/etsy/reconcile/unlink', authenticate, unlinkEtsyListingFromDesign);
    app.get('/api/designs/:id/etsy-status', authenticate, refreshDesignEtsyStatus);
    app.post('/api/designs/:id/etsy-sync-quantity', authenticate, syncDesignEtsyQuantity);

    app.get('/api/designs', authenticate, getDesigns);
    app.post('/api/designs', authenticate, addDesign);
    app.post('/api/designs/recalculate-prices', authenticate, recalculatePrices);
    app.get('/api/designs/producible', authenticate, getProducible);
    app.get('/api/designs/:id', authenticate, getDesign);
    app.put('/api/designs/:id', authenticate, updateDesign);
    app.patch('/api/designs/:id', authenticate, editDesignProperties);
    app.post('/api/designs/:id/short-name', authenticate, reviewDesignShortName);
    app.delete('/api/designs/:id', authenticate, deleteDesign);

    app.get('/api/materials', authenticate, getMaterials);
    app.post('/api/materials', authenticate, addMaterial);
    app.post('/api/materials/default-low-stock-alerts', authenticate, setDefaultLowStockAlerts);
    app.get('/api/materials/:id', authenticate, getMaterial);
    app.put('/api/materials/:id', authenticate, updateMaterial);
    app.delete('/api/materials/:id', authenticate, deleteMaterial);

    app.get('/api/drafts', authenticate, getDrafts);
    app.post('/api/drafts', authenticate, createDraft);
    app.get('/api/drafts/:id', authenticate, getDraft);
    app.put('/api/drafts/:id', authenticate, updateDraft);
    app.post('/api/drafts/:id/image', authenticate, uploadDraftImage);
    app.delete('/api/drafts/:id', authenticate, deleteDraft);

    app.get('/api/goals', authenticate, getGoals);
    app.post('/api/goals', authenticate, addGoal);
    app.put('/api/goals/:id', authenticate, updateGoal);
    app.post('/api/goals/:id/etsy-sync', authenticate, syncGoalEtsyValue);
    app.delete('/api/goals/:id', authenticate, deleteGoal);

    app.get('/api/tasks', authenticate, getTasks);
    app.post('/api/tasks', authenticate, addTask);
    app.put('/api/tasks/:id', authenticate, updateTask);
    app.delete('/api/tasks/:id', authenticate, deleteTask);

    app.get('/api/export/materials.csv', authenticate, exportMaterialsCsv);
    app.get('/api/export/designs.csv', authenticate, exportDesignsCsv);
    app.get('/api/export/backup.json', authenticate, exportBackupJson);

    app.post('/api/images', authenticate, uploadImage);
    app.get('/api/image/:name', authenticateImageRequest, getImage);

    return app;
};
