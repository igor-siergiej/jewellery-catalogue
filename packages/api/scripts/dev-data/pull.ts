#!/usr/bin/env bun
// Dev tool: pull one production user's catalogue into a LOCAL snapshot directory for seed.ts.
// Run it on the host that runs the production `mongodb` and `rustfs` containers (foundry).
//
//   MONGO_ADMIN_USER=... MONGO_ADMIN_PASSWORD=... \
//   RUSTFS_ACCESS_KEY=... RUSTFS_SECRET_KEY=... \
//   bun packages/api/scripts/dev-data/pull.ts --username <Kivo username> [--out .dev-data/<name>]
//
// Writes <out>/export.json (designs, materials, goals, tasks, userSettings, sales and the Etsy shop's
// id/name only), <out>/images/<key> and <out>/meta.json, mode 700/600. The default <out> lives under
// the gitignored .dev-data/. Etsy tokens are never read. Without RUSTFS_* the images are skipped.
// Credentials are passed to the containers through the environment, not the command line.

import { chmod, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { S3Client } from 'bun';

const argv = process.argv.slice(2);
const flag = (name: string) => argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const username = flag('username');

if (!username) {
    console.error('usage: pull.ts --username=<Kivo username> [--out=<dir>]');
    process.exit(2);
}

const adminUser = process.env.MONGO_ADMIN_USER;
const adminPassword = process.env.MONGO_ADMIN_PASSWORD;

if (!adminUser || !adminPassword) throw new Error('MONGO_ADMIN_USER and MONGO_ADMIN_PASSWORD are required');

const out = flag('out') ?? path.join('.dev-data', username.toLowerCase().replace(/[^a-z0-9]+/g, '-'));
const mongoContainer = process.env.MONGO_CONTAINER ?? 'mongodb';
const database = process.env.PROD_DATABASE_NAME ?? 'jewellery-catalogue';

// Runs inside the mongo container; PULL_USERNAME and the admin credentials arrive via its environment.
const mongoScript = `
const kivo = db.getSiblingDB('kivo');
const wanted = process.env.PULL_USERNAME.toLowerCase();
const user = kivo.users.find({}, { username: 1 }).toArray().find((u) => u.username.toLowerCase() === wanted);
if (!user) { print(EJSON.stringify({ error: 'no such user' })); quit(0); }
const userId = String(user._id);
const jc = db.getSiblingDB(${JSON.stringify(database)});
const out = { userId, username: user.username };
for (const c of ['designs', 'materials', 'goals', 'tasks', 'userSettings', 'sales']) out[c] = jc[c].find({ userId }).toArray();
const e = jc.etsyConnections.findOne({ userId });
out.etsyConnection = e ? { shopId: e.shopId, shopName: e.shopName, connectedAt: e.connectedAt } : null;
print(EJSON.stringify(out, null, 0, { relaxed: true }));
`;

const mongo = Bun.spawnSync(
    [
        'docker',
        'exec',
        '-e',
        'PULL_USERNAME',
        '-e',
        'MONGO_ADMIN_USER',
        '-e',
        'MONGO_ADMIN_PASSWORD',
        mongoContainer,
        'sh',
        '-c',
        'mongosh -u "$MONGO_ADMIN_USER" -p "$MONGO_ADMIN_PASSWORD" --authenticationDatabase admin --quiet --eval "$0"',
        mongoScript,
    ],
    { env: { ...process.env, PULL_USERNAME: username } }
);

if (mongo.exitCode !== 0) throw new Error(`mongosh failed: ${mongo.stderr.toString().trim()}`);

const raw = mongo.stdout.toString().trim();
const exported: Record<string, unknown> & { error?: string; userId?: string } = JSON.parse(raw);

if (exported.error) throw new Error(`${exported.error}: ${username}`);

await mkdir(path.join(out, 'images'), { recursive: true, mode: 0o700 });

await chmod(out, 0o700);

await chmod(path.join(out, 'images'), 0o700);

const exportPath = path.join(out, 'export.json');

await writeFile(exportPath, raw, { mode: 0o600 });

// --- Images ---
const accessKeyId = process.env.RUSTFS_ACCESS_KEY;
const secretAccessKey = process.env.RUSTFS_SECRET_KEY;
let imageCount = 0;

if (accessKeyId && secretAccessKey) {
    let endpoint = process.env.RUSTFS_ENDPOINT;

    if (!endpoint) {
        const inspect = Bun.spawnSync([
            'docker',
            'inspect',
            process.env.RUSTFS_CONTAINER ?? 'rustfs',
            '--format',
            '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}',
        ]);

        const candidates = inspect.stdout.toString().trim().split(/\s+/).filter(Boolean);

        for (const ip of candidates) {
            const alive = await fetch(`http://${ip}:9000/minio/health/live`, {
                signal: AbortSignal.timeout(2000),
            }).catch(() => null);

            if (alive?.ok) {
                endpoint = `${ip}:9000`;
                break;
            }
        }
    }

    if (!endpoint) throw new Error('could not reach rustfs: set RUSTFS_ENDPOINT=<host:9000>');

    const bucket = new S3Client({
        endpoint: `http://${endpoint}`,
        bucket: process.env.PROD_BUCKET_NAME ?? 'jewellery-catalogue',
        accessKeyId,
        secretAccessKey,
        region: 'us-east-1',
    });

    const referenced = new Set([...raw.matchAll(/"([0-9a-f]{24})"/g)].map((m) => m[1]));
    const listing = await bucket.list({ maxKeys: 10_000 });

    for (const { key } of listing.contents ?? []) {
        // Originals are <id>; resized copies are <id>__<size>.webp.
        if (!referenced.has(key.split('__')[0] ?? '')) continue;

        await writeFile(path.join(out, 'images', key), new Uint8Array(await bucket.file(key).arrayBuffer()), {
            mode: 0o600,
        });
        imageCount++;
    }
} else {
    console.warn('RUSTFS_ACCESS_KEY/RUSTFS_SECRET_KEY not set: skipping images');
}

const counts = Object.fromEntries(
    ['designs', 'materials', 'goals', 'tasks', 'userSettings', 'sales'].map((c) => [
        c,
        (exported[c] as unknown[] | undefined)?.length ?? 0,
    ])
);

await writeFile(
    path.join(out, 'meta.json'),
    JSON.stringify(
        { username, sourceUserId: exported.userId, pulledAt: new Date().toISOString(), counts, imageCount },
        null,
        2
    ),
    { mode: 0o600 }
);

console.log(`pulled ${username} (${exported.userId}) into ${out}:`, counts, `${imageCount} images`);
