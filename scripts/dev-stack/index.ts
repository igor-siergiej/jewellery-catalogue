#!/usr/bin/env bun
// One command for the local mock stack: mock auth (logs in as one fixed user), etsy-mock, the API and
// the web dev server, optionally seeded from a snapshot pulled with packages/api/scripts/dev-data/pull.ts.
//
//   bun dev:stack [--data=.dev-data/mari] [--user-id=<userId>]
//
// Needs the local Mongo and object store (utils docker compose) and the root .env. Every login lands
// on --user-id (default: the mock auth server's own user), so the seeded catalogue shows up as that user.
//
// To reach it from another tailnet device, set the public URLs and add the two `tailscale serve`
// mappings this prints:
//   DEV_PUBLIC_URL=https://<host>.ts.net:8448  DEV_PUBLIC_MOCK_URL=https://<host>.ts.net:8447

const argv = process.argv.slice(2);
const flag = (name: string) => argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);

const data = flag('data');
const userId = flag('user-id') ?? process.env.MOCK_USER_ID ?? '68c6f0f5b97c946129015116';
const webUrl = process.env.DEV_PUBLIC_URL?.replace(/\/$/, '');
const mockUrl = process.env.DEV_PUBLIC_MOCK_URL?.replace(/\/$/, '');

if (!!webUrl !== !!mockUrl) throw new Error('set both DEV_PUBLIC_URL and DEV_PUBLIC_MOCK_URL, or neither');

const env: Record<string, string | undefined> = {
    ...process.env,
    MOCK_USER_ID: userId,
    ETSY_MOCK_URL: mockUrl ?? process.env.ETSY_MOCK_URL ?? 'http://localhost:3010',
    ...(webUrl && mockUrl
        ? {
              ETSY_MOCK_PUBLIC_URL: mockUrl,
              WEB_APP_URL: webUrl,
              ETSY_REDIRECT_URI: `${webUrl}/api/etsy/oauth/callback`,
              DEV_AUTH_URL: webUrl,
              DEV_ALLOWED_HOSTS: new URL(webUrl).hostname,
          }
        : {}),
};

const stack = Bun.spawn(
    [
        'bunx',
        'concurrently',
        '--kill-others',
        '--names',
        'auth,etsy,api,web',
        'node packages/web/mock-auth-server.js',
        'PORT=3010 bun packages/etsy-mock/src/index.ts',
        'bun run start:api',
        'bun run start:web',
    ],
    { env, stdio: ['inherit', 'inherit', 'inherit'] }
);

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => stack.kill(signal));

const waitFor = async (url: string) => {
    for (let i = 0; i < 60; i++) {
        if ((await fetch(url, { signal: AbortSignal.timeout(1000) }).catch(() => null))?.ok) return;

        await Bun.sleep(1000);
    }

    throw new Error(`${url} did not come up`);
};

await Promise.all([waitFor('http://localhost:3010/health'), waitFor('http://localhost:3001/api/health')]);

if (data) {
    const seed = Bun.spawnSync(['bun', 'packages/api/scripts/dev-data/seed.ts', data, `--user-id=${userId}`], {
        env,
        stdio: ['inherit', 'inherit', 'inherit'],
    });

    if (seed.exitCode !== 0) console.error('seeding failed; the stack is still running');
}

console.log(`\nDev stack ready: ${webUrl ?? 'http://localhost:3000'} (any username, 6+ char password)`);

if (webUrl && mockUrl) {
    console.log(
        `tailscale serve --bg --https=${new URL(webUrl).port || 443} http://127.0.0.1:3000\n` +
            `tailscale serve --bg --https=${new URL(mockUrl).port || 443} http://127.0.0.1:3010`
    );
}

await stack.exited;
