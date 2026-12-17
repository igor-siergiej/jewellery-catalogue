import 'dotenv/config';
import { createApp } from '@imapps/api-utils/hono';

import { config } from './config';
import { dependencyContainer, registerDepdendencies } from './dependencies';
import { CollectionNames, DependencyToken } from './dependencies/types';
import {
    httpRequestDurationSeconds,
    httpRequestsTotal,
    metricsRegister,
    startDefaultMetrics,
} from './infrastructure/metrics';
import { ensureAiUsageIndexes } from './infrastructure/MongoAiUsageRepository';
import { runMigrations } from './infrastructure/MongoMigrations';
import { migrateSellingPrices } from './infrastructure/MongoMigrations/sellingPrice';
import { ensureSaleIndexes } from './infrastructure/MongoSaleRepository';
import { createRoutes } from './routes';

const port = config.get('port');
const PURGE_INTERVAL_MS = 24 * 60 * 60 * 1000;
const ETSY_ORDER_SYNC_INTERVAL_MS = 15 * 60 * 1000;

const allowedOrigins = [
    'http://localhost:3000',
    'http://localhost:8082',
    'http://192.168.68.54:8082',
    'https://jewellerycatalogue.imapps.co.uk',
];

export const onStartup = async () => {
    startDefaultMetrics();

    registerDepdendencies();

    const appLogger = dependencyContainer.resolve(DependencyToken.Logger);
    const database = dependencyContainer.resolve(DependencyToken.Database);
    const bucket = dependencyContainer.resolve(DependencyToken.Bucket);

    if (!appLogger) throw new Error('Logger dependency not resolved');

    if (!database) throw new Error('Could not connect to DB');

    try {
        appLogger.info('Starting API server - connecting to database and object store');
        await database.connect({
            connectionUri: config.get('connectionUri'),
            databaseName: config.get('databaseName'),
        });
        appLogger.info('Connected to database');

        if (config.get('inMemoryImageStore')) {
            appLogger.warn('IN_MEMORY_IMAGE_STORE is set: images are kept in memory, not the object store');
        } else {
            await bucket.connect?.({
                endpoint: config.get('bucketEndpoint'),
                accessKey: config.get('bucketAccessKey'),
                secretKey: config.get('bucketSecretKey'),
                bucketName: config.get('bucketName'),
            });
            appLogger.info('Connected to object store');
        }

        appLogger.info('Creating database indexes');
        const designsCollection = database.getCollection(CollectionNames.Designs);
        const materialsCollection = database.getCollection(CollectionNames.Materials);
        await designsCollection.createIndex({ userId: 1 });
        await designsCollection.createIndex({ id: 1, userId: 1 });
        await designsCollection.createIndex({ 'etsy.listingId': 1 }, { unique: true, sparse: true });
        await materialsCollection.createIndex({ userId: 1 });
        await materialsCollection.createIndex({ id: 1, userId: 1 });
        const draftsCollection = database.getCollection(CollectionNames.Drafts);
        await draftsCollection.createIndex({ userId: 1 });
        await draftsCollection.createIndex({ id: 1, userId: 1 });
        await ensureSaleIndexes(database);
        await ensureAiUsageIndexes(database);
        appLogger.info('Database indexes created');

        const migrated = await runMigrations(database);
        appLogger.info('Database migrations done', migrated);

        const repriced = await migrateSellingPrices(database);
        appLogger.info('Selling price migration done', { designs: repriced.length });

        const taskService = dependencyContainer.resolve(DependencyToken.TaskService);

        const purgeCompletedTasks = async () => {
            try {
                const deleted = await taskService.purgeCompletedTasks();
                appLogger.info('Purged completed tasks', { deleted });
            } catch (error: unknown) {
                appLogger.error('Failed to purge completed tasks', {
                    error: error instanceof Error ? error.message : error,
                });
            }
        };

        await purgeCompletedTasks();
        setInterval(purgeCompletedTasks, PURGE_INTERVAL_MS).unref();

        // Not awaited: an Etsy outage must not delay startup. syncAll logs its own per-shop failures.
        const etsyOrderSync = dependencyContainer.resolve(DependencyToken.EtsyOrderSyncService);

        const syncEtsyOrders = () =>
            etsyOrderSync
                .syncAll()
                .catch((error: unknown) =>
                    appLogger.error('Etsy order sync failed', { error: error instanceof Error ? error.message : error })
                );

        syncEtsyOrders();
        setInterval(syncEtsyOrders, ETSY_ORDER_SYNC_INTERVAL_MS).unref();

        const app = createApp({ logger: appLogger, allowedOrigins });

        // Prometheus scrape endpoint — exposed before auth so the
        // monitor (which has no Kivo token) can poll it. Same pattern
        // as shoppingo. Not reachable from the public internet; the
        // api container is on the dokploy internal network.
        app.get('/api/metrics', async (c) => {
            c.header('Content-Type', metricsRegister.contentType);

            return c.body(await metricsRegister.metrics());
        });

        // Per-request timing + count. Labels use the matched route
        // pattern so /api/designs/:id groups together instead of
        // fanning out per-id.
        app.use(async (c, next) => {
            const endTimer = httpRequestDurationSeconds.startTimer();
            await next();
            const route = c.req.routePath ?? 'unmatched';
            const labels = { method: c.req.method, route, status: String(c.res.status) };
            endTimer(labels);
            httpRequestsTotal.inc(labels);
        });

        app.route('/', createRoutes());

        const etsyMockUrl = config.get('etsyMockUrl');

        if (etsyMockUrl) appLogger.warn(`ETSY_MOCK_URL is set: all Etsy calls go to ${etsyMockUrl}`);

        Bun.serve({ port, fetch: app.fetch });
        appLogger.info(`Jewellery Catalogue Api server running on port ${port}`);
    } catch (error: unknown) {
        appLogger.error('Encountered an error on start up', {
            error: error instanceof Error ? error.message : error,
        });
        process.exit(1);
    }
};

onStartup();
