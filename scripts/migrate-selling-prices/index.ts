// scripts/migrate-selling-prices/index.ts
// Splits each design's `price` into `sellingPrice` and `suggestedPrice`. The API runs the same
// migration on startup; this script is for previewing it (`--dry-run`) or running it by hand.
import { MongoDbConnection } from '@imapps/api-utils';

import { config } from '../../packages/api/src/config';
import type { Collections } from '../../packages/api/src/dependencies/types';
import { migrateSellingPrices } from '../../packages/api/src/infrastructure/MongoMigrations/sellingPrice';

const isDryRun = process.argv.includes('--dry-run');

const money = (value: number | undefined) => (value === undefined ? '-' : `£${value.toFixed(2)}`);

async function main() {
    const database = new MongoDbConnection<Collections>();
    await database.connect({ connectionUri: config.get('connectionUri'), databaseName: config.get('databaseName') });

    const changes = await migrateSellingPrices(database, { dryRun: isDryRun });

    for (const change of changes) {
        console.log(
            `${change.name} (${change.id}): price ${money(change.price)} -> selling ${money(change.sellingPrice)}, suggested ${money(change.suggestedPrice)}`
        );
    }

    console.log(`${isDryRun ? 'Would change' : 'Changed'} ${changes.length} design(s).`);
    process.exit(0);
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
