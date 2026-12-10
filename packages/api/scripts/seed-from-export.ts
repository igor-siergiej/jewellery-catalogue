#!/usr/bin/env bun
// Dev tool: load one user's catalogue (a JSON export of designs, materials, goals, tasks,
// userSettings and sales, in relaxed EJSON) into the local database under another userId,
// and mirror that user's Etsy shop into the running etsy-mock with the real listing and
// receipt ids, so design.etsy.listingId and sales line up.
//
//   bun packages/api/scripts/seed-from-export.ts <export.json> --user-id=<target userId>
//     [--mongo-uri=...] [--database=...] [--mock-url=http://localhost:3010] [--shop-name=...]
//
// Replaces the target user's existing documents in those collections. Refuses a
// non-localhost Mongo host. Etsy connection and OAuth tokens are never copied: connect
// through Settings, which goes through the mock's consent page.

import { BSON, MongoClient } from 'mongodb';

const argv = process.argv.slice(2);
const file = argv.find((a) => !a.startsWith('--'));
const flag = (name: string) => argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);

const userId = flag('user-id');

if (!file || !userId) {
    console.error(
        'usage: seed-from-export.ts <export.json> --user-id=<userId> [--mongo-uri=] [--database=] [--mock-url=] [--shop-name=]'
    );
    process.exit(2);
}

const mongoUri = flag('mongo-uri') ?? process.env.CONNECTION_URI;
const database = flag('database') ?? process.env.DATABASE_NAME ?? 'jewellery-catalogue';
const mockUrl = flag('mock-url') ?? process.env.ETSY_MOCK_URL ?? 'http://localhost:3010';

if (!mongoUri) throw new Error('CONNECTION_URI or --mongo-uri is required');

if (!/@?(localhost|127\.0\.0\.1)(:|\/)/.test(mongoUri)) throw new Error('refusing to seed a non-local MongoDB');

const COLLECTIONS = ['designs', 'materials', 'goals', 'tasks', 'userSettings', 'sales'] as const;

type Doc = Record<string, unknown> & { userId?: string; materials?: Array<Record<string, unknown>> };

const exported = BSON.EJSON.parse(await Bun.file(file).text(), { relaxed: true }) as Record<
    (typeof COLLECTIONS)[number],
    Doc[]
>;

const retarget = (doc: Doc): Doc => ({
    ...doc,
    userId,
    ...(doc.materials ? { materials: doc.materials.map((m) => ({ ...m, userId })) } : {}),
});

const client = await new MongoClient(mongoUri).connect();

try {
    const db = client.db(database);

    for (const name of COLLECTIONS) {
        const docs = (exported[name] ?? []).map(retarget);
        await db.collection(name).deleteMany({ userId });
        // Other users in this database may hold the same ids; skip rather than overwrite them.
        const ids = docs.map((d) => d._id);

        const taken = new Set(
            (
                await db
                    .collection(name)
                    .find({ _id: { $in: ids as never[] } })
                    .project({ _id: 1 })
                    .toArray()
            ).map((d) => String(d._id))
        );

        const fresh = docs.filter((d) => !taken.has(String(d._id)));

        if (fresh.length) await db.collection(name).insertMany(fresh as never[]);
        console.log(`${name}: ${fresh.length} inserted${taken.size ? `, ${taken.size} skipped (id in use)` : ''}`);
    }
} finally {
    await client.close();
}

// --- Etsy mock ---
const strip = (html: unknown) =>
    String(html ?? '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&gt;/g, '>')
        .replace(/&lt;/g, '<')
        .replace(/&amp;/g, '&')
        .replace(/\s+/g, ' ')
        .trim();

type Listing = {
    listingId: number;
    title: string;
    description: string;
    state: string;
    price: number;
    quantity: number;
};

const listings = new Map<number, Listing>();

for (const d of exported.designs ?? []) {
    const etsy = d.etsy as { listingId?: number; state?: string } | undefined;

    if (!etsy?.listingId) continue;
    listings.set(etsy.listingId, {
        listingId: etsy.listingId,
        title: String(d.name),
        description: strip(d.description),
        state: etsy.state ?? 'active',
        price: Number(d.price) || 1,
        quantity: Math.max(1, Number(d.totalQuantity) || 1),
    });
}

type Sale = {
    listingId: number;
    receiptId: number;
    transactionId: number;
    title: string;
    quantity: number;
    price: number;
    soldAt: number;
    status: string;
};

const sales = (exported.sales ?? []) as unknown as Sale[];

for (const s of sales) {
    if (!listings.has(s.listingId)) {
        listings.set(s.listingId, {
            listingId: s.listingId,
            title: s.title,
            description: '',
            state: 'active',
            price: s.price,
            quantity: 1,
        });
    }
}

const receipts = new Map<number, { receiptId: number; createdAt: number; transactions: unknown[] }>();

for (const s of sales) {
    const r = receipts.get(s.receiptId) ?? {
        receiptId: s.receiptId,
        createdAt: Math.floor(s.soldAt / 1000),
        transactions: [],
    };

    r.transactions.push({
        transactionId: s.transactionId,
        listingId: s.listingId,
        title: s.title,
        quantity: s.quantity,
        amount: Math.round(s.price * 100),
    });
    receipts.set(s.receiptId, r);
}

const shopName =
    flag('shop-name') ?? (exported as unknown as { etsyConnection?: { shopName?: string } }).etsyConnection?.shopName;

const shops = (await (
    await fetch(`${mockUrl}/__mock/shops${shopName ? `?name=${encodeURIComponent(shopName)}` : ''}`)
).json()) as Array<{ shopId: number }>;

const shopId =
    shops[0]?.shopId ??
    (
        (await (
            await fetch(`${mockUrl}/__mock/shops`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ shopName, scenario: 'empty' }),
            })
        ).json()) as { shopId: number }
    ).shopId;

const res = await fetch(`${mockUrl}/__mock/shops/${shopId}/import-snapshot`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ listings: [...listings.values()], receipts: [...receipts.values()] }),
});

console.log(`etsy-mock shop ${shopId} (${shopName ?? 'unnamed'}):`, await res.json());
