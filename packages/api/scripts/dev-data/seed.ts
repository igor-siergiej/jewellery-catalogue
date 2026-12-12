#!/usr/bin/env bun
// Dev tool: load a pulled catalogue snapshot (see pull.ts) into the LOCAL database and object store
// under a chosen userId, and mirror its Etsy shop into the running etsy-mock with the real listing
// and receipt ids so design.etsy.listingId and sales line up.
//
//   bun packages/api/scripts/dev-data/seed.ts <snapshot-dir> --user-id=<userId>
//     [--mock-url=http://localhost:3010] [--shop-name=...]
//
// Replaces that user's existing designs, materials, goals, tasks, userSettings and sales. Refuses a
// non-localhost MongoDB or bucket. The Etsy connection and OAuth tokens are never in a snapshot:
// connect through Settings, which goes through the mock's consent page.

import { readdir } from 'node:fs/promises';
import path from 'node:path';

import { S3Client } from 'bun';
import { BSON, MongoClient } from 'mongodb';

import { buildMockShop, type ExportedDesign, type ExportedSale } from './mock-shop';

const argv = process.argv.slice(2);
const dir = argv.find((a) => !a.startsWith('--'));
const flag = (name: string) => argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const userId = flag('user-id');

if (!dir || !userId) {
    console.error('usage: seed.ts <snapshot-dir> --user-id=<userId> [--mock-url=] [--shop-name=]');
    process.exit(2);
}

const LOCAL_HOST = /(^|@|\/\/)(localhost|127\.0\.0\.1)(:|\/|$)/;
const mongoUri = process.env.CONNECTION_URI;
const database = process.env.DATABASE_NAME ?? 'jewellery-catalogue';
const mockUrl = flag('mock-url') ?? process.env.ETSY_MOCK_URL ?? 'http://localhost:3010';
const bucketEndpoint = process.env.BUCKET_ENDPOINT ?? 'localhost:9000';

if (!mongoUri) throw new Error('CONNECTION_URI is required (root .env)');

if (!LOCAL_HOST.test(mongoUri)) throw new Error('refusing to seed a non-local MongoDB');

if (!LOCAL_HOST.test(bucketEndpoint)) throw new Error('refusing to seed a non-local object store');

const COLLECTIONS = ['designs', 'materials', 'goals', 'tasks', 'userSettings', 'sales'] as const;

type Doc = Record<string, unknown> & { materials?: Array<Record<string, unknown>> };

type Snapshot = Record<(typeof COLLECTIONS)[number], Doc[]> & { etsyConnection?: { shopName?: string } };

const snapshot = BSON.EJSON.parse(await Bun.file(path.join(dir, 'export.json')).text(), {
    relaxed: true,
}) as Snapshot;

const retarget = (doc: Doc): Doc => ({
    ...doc,
    userId,
    ...(doc.materials ? { materials: doc.materials.map((m) => ({ ...m, userId })) } : {}),
});

const client = await new MongoClient(mongoUri).connect();

try {
    const db = client.db(database);

    for (const name of COLLECTIONS) {
        const docs = (snapshot[name] ?? []).map(retarget);

        // The same snapshot seeded earlier under another userId holds these ids: move it rather than skip it.
        const { deletedCount } = await db
            .collection(name)
            .deleteMany({ $or: [{ userId }, { _id: { $in: docs.map((d) => d._id) as never[] } }] });

        if (docs.length) await db.collection(name).insertMany(docs as never[]);
        console.log(`${name}: ${docs.length} inserted (${deletedCount} replaced)`);
    }
} finally {
    await client.close();
}

// --- Images: snapshot/images/<key> -> local bucket under the same key ---
const imagesDir = path.join(dir, 'images');
const imageFiles = await readdir(imagesDir).catch(() => [] as string[]);

if (imageFiles.length) {
    const bucket = new S3Client({
        endpoint: `http://${bucketEndpoint}`,
        bucket: process.env.BUCKET_NAME ?? 'jewellery-catalogue',
        accessKeyId: process.env.BUCKET_ACCESS_KEY ?? 'rustfsadmin',
        secretAccessKey: process.env.BUCKET_SECRET_KEY ?? 'rustfsadmin',
        region: 'us-east-1',
    });

    for (const key of imageFiles) await bucket.write(key, Bun.file(path.join(imagesDir, key)));
    console.log(`images: ${imageFiles.length} uploaded`);
}

// --- Etsy mock ---
const { listings, receipts } = buildMockShop(
    (snapshot.designs ?? []) as unknown as ExportedDesign[],
    (snapshot.sales ?? []) as unknown as ExportedSale[]
);

const shopName = flag('shop-name') ?? snapshot.etsyConnection?.shopName;
const json = { 'Content-Type': 'application/json' };
const shopsResponse = await fetch(`${mockUrl}/__mock/shops${shopName ? `?name=${encodeURIComponent(shopName)}` : ''}`);
const shops: Array<{ shopId: number }> = await shopsResponse.json();
let shopId = shops[0]?.shopId;

if (shopId === undefined) {
    const created = await fetch(`${mockUrl}/__mock/shops`, {
        method: 'POST',
        headers: json,
        body: JSON.stringify({ shopName, scenario: 'empty' }),
    });

    const body: { shopId: number } = await created.json();

    shopId = body.shopId;
}

const res = await fetch(`${mockUrl}/__mock/shops/${shopId}/import-snapshot`, {
    method: 'POST',
    headers: json,
    body: JSON.stringify({ listings, receipts }),
});

console.log(`etsy-mock shop ${shopId} (${shopName ?? 'unnamed'}):`, await res.json());
