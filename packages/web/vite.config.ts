import fs from 'node:fs';
import path from 'node:path';

import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { configDefaults, defineConfig } from 'vite-plus';

export default defineConfig(({ mode }) => {
    const isDev = mode === 'development';
    const packageJson = JSON.parse(fs.readFileSync('./package.json', 'utf8'));
    // Dev server pins the version so release bumps do not drift e2e visual baselines.
    const appVersion = process.env.APP_VERSION || (isDev ? 'localhost' : packageJson.version) || '';

    return {
        plugins: [
            react(),
            {
                // scripts/dev-stack: serve the runtime config for a public (tailnet) URL without editing public/config.json.
                name: 'dev-runtime-config',
                apply: 'serve',
                configureServer(server) {
                    if (!process.env.DEV_AUTH_URL) return;

                    server.middlewares.use('/config.json', (_req, res) => {
                        res.setHeader('Content-Type', 'application/json');
                        res.end(JSON.stringify({ AUTH_URL: process.env.DEV_AUTH_URL }));
                    });
                },
            },
            VitePWA({
                strategies: 'injectManifest',
                srcDir: 'src',
                filename: 'sw.ts',
                registerType: 'prompt',
                injectRegister: false,
                injectManifest: {
                    globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,webmanifest}'],
                },
                manifest: {
                    name: 'Jewellery Catalogue',
                    short_name: 'Jewellery',
                    description: 'Catalogue of jewellery designs, materials and Etsy listings',
                    start_url: '/',
                    scope: '/',
                    display: 'standalone',
                    background_color: '#CCDAF4',
                    theme_color: '#CCDAF4',
                    icons: [
                        { src: 'logo-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
                        { src: 'logo-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
                        { src: 'logo-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
                    ],
                },
                devOptions: { enabled: false },
            }),
        ],
        resolve: {
            alias: {
                '@': path.resolve(import.meta.dirname, './src'),
                '@jewellery-catalogue/types': path.resolve(import.meta.dirname, '../types/src'),
            },
        },
        define: {
            __APP_VERSION__: JSON.stringify(appVersion),
            __IS_PROD__: JSON.stringify(!isDev),
        },
        build: {
            outDir: './build',
        },
        server: {
            port: 3000,
            // DEV_ALLOWED_HOSTS (comma-separated) lets the dev server answer on a tailnet hostname.
            allowedHosts: process.env.DEV_ALLOWED_HOSTS?.split(',').filter(Boolean),
            // Pre-transform every page so the first e2e visit to a route doesn't wait on a cold transform.
            warmup: { clientFiles: ['./src/index.tsx', './src/pages/*/index.tsx'] },
            proxy: {
                '/api': {
                    target: 'http://localhost:3001',
                    changeOrigin: false,
                    secure: false,
                },
                '/login': {
                    target: 'http://localhost:3008',
                    changeOrigin: true,
                    secure: false,
                    bypass: (req) => (req.method === 'GET' ? '/' : null),
                },
                '/register': {
                    target: 'http://localhost:3008',
                    changeOrigin: true,
                    secure: false,
                    bypass: (req) => (req.method === 'GET' ? '/' : null),
                },
                '/refresh': {
                    target: 'http://localhost:3008',
                    changeOrigin: true,
                    secure: false,
                    bypass: (req) => (req.method === 'GET' ? '/' : null),
                },
                '/logout': {
                    target: 'http://localhost:3008',
                    changeOrigin: true,
                    secure: false,
                    bypass: (req) => (req.method === 'GET' ? '/' : null),
                },
            },
        },
        test: {
            environment: 'jsdom',
            globals: false,
            setupFiles: ['./src/test-setup.ts'],
            exclude: [...configDefaults.exclude, '**/tests/e2e/**'],
        },
    };
});
