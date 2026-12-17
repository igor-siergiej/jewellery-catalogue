import { DependencyContainer, Logger, MongoDbConnection, ObjectStoreConnection } from '@imapps/api-utils';

import { config } from '../config';
import { DesignService } from '../domain/DesignService';
import { DraftService } from '../domain/DraftService';
import { EtsyClient, etsyUrls } from '../domain/EtsyClient';
import { EtsyConnectionService } from '../domain/EtsyConnectionService';
import { EtsyListingCopyService } from '../domain/EtsyListingCopyService';
import { EtsyListingRefreshService } from '../domain/EtsyListingRefreshService';
import { EtsyOAuthStateStore } from '../domain/EtsyOAuthStateStore';
import { EtsyOrderSyncService } from '../domain/EtsyOrderSyncService';
import { EtsyPushService } from '../domain/EtsyPushService';
import { EtsyReconcileService } from '../domain/EtsyReconcileService';
import { EtsyStatusService } from '../domain/EtsyStatusService';
import { ExportService } from '../domain/ExportService';
import { GoalService } from '../domain/GoalService';
import { ImageService } from '../domain/ImageService';
import { MaterialService } from '../domain/MaterialService';
import { PriceSuggestionService } from '../domain/PriceSuggestionService';
import { ProductionPlanner } from '../domain/ProductionPlanner';
import { SalesReportService } from '../domain/SalesReportService';
import { TaskService } from '../domain/TaskService';
import { UserSettingsService } from '../domain/UserSettingsService';
import { BucketStore } from '../infrastructure/BucketStore';
import { InMemoryImageStore } from '../infrastructure/InMemoryImageStore';
import { MongoAiUsageRepository } from '../infrastructure/MongoAiUsageRepository';
import { MongoDesignRepository } from '../infrastructure/MongoDesignRepository';
import { MongoDraftRepository } from '../infrastructure/MongoDraftRepository';
import { MongoEtsyConnectionRepository } from '../infrastructure/MongoEtsyConnectionRepository';
import { MongoGoalRepository } from '../infrastructure/MongoGoalRepository';
import { MongoMaterialRepository } from '../infrastructure/MongoMaterialRepository';
import { MongoSaleRepository } from '../infrastructure/MongoSaleRepository';
import { MongoTaskRepository } from '../infrastructure/MongoTaskRepository';
import { MongoUserSettingsRepository } from '../infrastructure/MongoUserSettingsRepository';
import { OpenRouterVisionClient } from '../infrastructure/OpenRouterVisionClient';
import { SharpImageResizer } from '../infrastructure/SharpImageResizer';
import { UuidGenerator } from '../infrastructure/UuidGenerator';
import { type Dependencies, DependencyToken } from './types';

export const dependencyContainer = DependencyContainer.getInstance<Dependencies>();

export const registerDepdendencies = () => {
    // Core infrastructure services
    dependencyContainer.registerSingleton(DependencyToken.Database, MongoDbConnection);

    dependencyContainer.registerSingleton(DependencyToken.Logger, Logger);
    dependencyContainer.registerSingleton(DependencyToken.Bucket, ObjectStoreConnection);
    dependencyContainer.registerSingleton(DependencyToken.IdGenerator, UuidGenerator);

    // Infrastructure adapters
    dependencyContainer.registerFactory(DependencyToken.ImageStore, () =>
        config.get('inMemoryImageStore')
            ? new InMemoryImageStore()
            : new BucketStore(dependencyContainer.resolve(DependencyToken.Bucket))
    );

    // Repositories
    dependencyContainer.registerFactory(
        DependencyToken.DesignRepository,
        () => new MongoDesignRepository(dependencyContainer.resolve(DependencyToken.Database))
    );

    dependencyContainer.registerFactory(
        DependencyToken.MaterialRepository,
        () => new MongoMaterialRepository(dependencyContainer.resolve(DependencyToken.Database))
    );

    // Domain services
    dependencyContainer.registerFactory(
        DependencyToken.MaterialService,
        () =>
            new MaterialService(
                dependencyContainer.resolve(DependencyToken.MaterialRepository),
                dependencyContainer.resolve(DependencyToken.IdGenerator),
                dependencyContainer.resolve(DependencyToken.DesignRepository),
                dependencyContainer.resolve(DependencyToken.UserSettingsService),
                dependencyContainer.resolve(DependencyToken.Logger)
            )
    );

    dependencyContainer.registerFactory(
        DependencyToken.ImageService,
        () =>
            new ImageService(
                dependencyContainer.resolve(DependencyToken.ImageStore),
                undefined,
                dependencyContainer.resolve(DependencyToken.Logger),
                new SharpImageResizer()
            )
    );

    dependencyContainer.registerFactory(
        DependencyToken.DesignService,
        () =>
            new DesignService(
                dependencyContainer.resolve(DependencyToken.DesignRepository),
                dependencyContainer.resolve(DependencyToken.ImageService),
                dependencyContainer.resolve(DependencyToken.IdGenerator),
                dependencyContainer.resolve(DependencyToken.MaterialRepository),
                dependencyContainer.resolve(DependencyToken.Logger)
            )
    );

    dependencyContainer.registerFactory(
        DependencyToken.DraftRepository,
        () => new MongoDraftRepository(dependencyContainer.resolve(DependencyToken.Database))
    );

    dependencyContainer.registerFactory(
        DependencyToken.DraftService,
        () =>
            new DraftService(
                dependencyContainer.resolve(DependencyToken.DraftRepository),
                dependencyContainer.resolve(DependencyToken.ImageService),
                dependencyContainer.resolve(DependencyToken.IdGenerator),
                dependencyContainer.resolve(DependencyToken.Logger)
            )
    );

    dependencyContainer.registerFactory(
        DependencyToken.UserSettingsRepository,
        () => new MongoUserSettingsRepository(dependencyContainer.resolve(DependencyToken.Database))
    );

    dependencyContainer.registerFactory(
        DependencyToken.UserSettingsService,
        () =>
            new UserSettingsService(
                dependencyContainer.resolve(DependencyToken.UserSettingsRepository),
                dependencyContainer.resolve(DependencyToken.DesignRepository)
            )
    );

    dependencyContainer.registerFactory(
        DependencyToken.EtsyConnectionRepository,
        () => new MongoEtsyConnectionRepository(dependencyContainer.resolve(DependencyToken.Database))
    );

    dependencyContainer.registerFactory(
        DependencyToken.SaleRepository,
        () => new MongoSaleRepository(dependencyContainer.resolve(DependencyToken.Database))
    );

    dependencyContainer.registerFactory(
        DependencyToken.EtsyOrderSyncService,
        () =>
            new EtsyOrderSyncService(
                dependencyContainer.resolve(DependencyToken.EtsyConnectionRepository),
                dependencyContainer.resolve(DependencyToken.EtsyConnectionService),
                dependencyContainer.resolve(DependencyToken.EtsyClient),
                dependencyContainer.resolve(DependencyToken.DesignRepository),
                dependencyContainer.resolve(DependencyToken.SaleRepository),
                dependencyContainer.resolve(DependencyToken.MaterialRepository),
                dependencyContainer.resolve(DependencyToken.UserSettingsRepository),
                dependencyContainer.resolve(DependencyToken.Logger)
            )
    );

    dependencyContainer.registerFactory(
        DependencyToken.SalesReportService,
        () =>
            new SalesReportService(
                dependencyContainer.resolve(DependencyToken.SaleRepository),
                dependencyContainer.resolve(DependencyToken.DesignRepository),
                dependencyContainer.resolve(DependencyToken.UserSettingsService)
            )
    );

    dependencyContainer.registerFactory(
        DependencyToken.ProductionPlanner,
        () =>
            new ProductionPlanner(
                dependencyContainer.resolve(DependencyToken.DesignRepository),
                dependencyContainer.resolve(DependencyToken.MaterialRepository)
            )
    );

    dependencyContainer.registerFactory(
        DependencyToken.PriceSuggestionService,
        () =>
            new PriceSuggestionService(
                dependencyContainer.resolve(DependencyToken.DesignRepository),
                dependencyContainer.resolve(DependencyToken.SaleRepository),
                dependencyContainer.resolve(DependencyToken.UserSettingsService),
                dependencyContainer.resolve(DependencyToken.VisionLlm)
            )
    );

    dependencyContainer.registerFactory(
        DependencyToken.EtsyListingRefreshService,
        () =>
            new EtsyListingRefreshService(
                dependencyContainer.resolve(DependencyToken.DesignRepository),
                dependencyContainer.resolve(DependencyToken.EtsyListingCopyService),
                dependencyContainer.resolve(DependencyToken.EtsyClient),
                dependencyContainer.resolve(DependencyToken.EtsyConnectionService)
            )
    );

    dependencyContainer.registerFactory(
        DependencyToken.AiUsageRepository,
        () => new MongoAiUsageRepository(dependencyContainer.resolve(DependencyToken.Database))
    );

    dependencyContainer.registerFactory(
        DependencyToken.ExportService,
        () =>
            new ExportService(
                dependencyContainer.resolve(DependencyToken.DesignRepository),
                dependencyContainer.resolve(DependencyToken.MaterialRepository),
                dependencyContainer.resolve(DependencyToken.DraftRepository),
                dependencyContainer.resolve(DependencyToken.GoalRepository),
                dependencyContainer.resolve(DependencyToken.TaskRepository),
                dependencyContainer.resolve(DependencyToken.SaleRepository),
                dependencyContainer.resolve(DependencyToken.UserSettingsService)
            )
    );

    dependencyContainer.registerFactory(
        DependencyToken.EtsyClient,
        () =>
            new EtsyClient(
                config.get('etsyApiKey'),
                config.get('etsySharedSecret'),
                etsyUrls(config.get('etsyMockUrl'))
            )
    );

    dependencyContainer.registerFactory(DependencyToken.EtsyOAuthStateStore, () => new EtsyOAuthStateStore());

    dependencyContainer.registerFactory(
        DependencyToken.EtsyConnectionService,
        () =>
            new EtsyConnectionService(
                dependencyContainer.resolve(DependencyToken.EtsyClient),
                dependencyContainer.resolve(DependencyToken.EtsyConnectionRepository),
                dependencyContainer.resolve(DependencyToken.EtsyOAuthStateStore),
                config.get('etsyRedirectUri')
            )
    );

    dependencyContainer.registerFactory(
        DependencyToken.EtsyPushService,
        () =>
            new EtsyPushService(
                dependencyContainer.resolve(DependencyToken.DesignRepository),
                dependencyContainer.resolve(DependencyToken.ImageService),
                dependencyContainer.resolve(DependencyToken.EtsyClient),
                dependencyContainer.resolve(DependencyToken.EtsyConnectionService),
                dependencyContainer.resolve(DependencyToken.UserSettingsService)
            )
    );

    dependencyContainer.registerFactory(
        DependencyToken.VisionLlm,
        () =>
            new OpenRouterVisionClient(
                config.get('openRouterApiKey') ?? '',
                dependencyContainer.resolve(DependencyToken.Logger),
                config.get('llmModel') || undefined,
                config.get('webAppUrl')
            )
    );

    dependencyContainer.registerFactory(
        DependencyToken.EtsyListingCopyService,
        () =>
            new EtsyListingCopyService(
                dependencyContainer.resolve(DependencyToken.DesignRepository),
                dependencyContainer.resolve(DependencyToken.ImageService),
                dependencyContainer.resolve(DependencyToken.VisionLlm),
                dependencyContainer.resolve(DependencyToken.Logger)
            )
    );

    dependencyContainer.registerFactory(
        DependencyToken.EtsyStatusService,
        () =>
            new EtsyStatusService(
                dependencyContainer.resolve(DependencyToken.DesignRepository),
                dependencyContainer.resolve(DependencyToken.EtsyClient),
                dependencyContainer.resolve(DependencyToken.EtsyConnectionService)
            )
    );

    dependencyContainer.registerFactory(
        DependencyToken.EtsyReconcileService,
        () =>
            new EtsyReconcileService(
                dependencyContainer.resolve(DependencyToken.DesignRepository),
                dependencyContainer.resolve(DependencyToken.EtsyClient),
                dependencyContainer.resolve(DependencyToken.EtsyConnectionService),
                dependencyContainer.resolve(DependencyToken.IdGenerator),
                dependencyContainer.resolve(DependencyToken.MaterialRepository),
                dependencyContainer.resolve(DependencyToken.SaleRepository)
            )
    );

    dependencyContainer.registerFactory(
        DependencyToken.GoalRepository,
        () => new MongoGoalRepository(dependencyContainer.resolve(DependencyToken.Database))
    );

    dependencyContainer.registerFactory(
        DependencyToken.TaskRepository,
        () => new MongoTaskRepository(dependencyContainer.resolve(DependencyToken.Database))
    );

    dependencyContainer.registerFactory(
        DependencyToken.GoalService,
        () =>
            new GoalService(
                dependencyContainer.resolve(DependencyToken.GoalRepository),
                dependencyContainer.resolve(DependencyToken.IdGenerator),
                dependencyContainer.resolve(DependencyToken.EtsyClient),
                dependencyContainer.resolve(DependencyToken.EtsyConnectionRepository),
                dependencyContainer.resolve(DependencyToken.Logger)
            )
    );

    dependencyContainer.registerFactory(
        DependencyToken.TaskService,
        () =>
            new TaskService(
                dependencyContainer.resolve(DependencyToken.TaskRepository),
                dependencyContainer.resolve(DependencyToken.IdGenerator),
                dependencyContainer.resolve(DependencyToken.Logger)
            )
    );
};
