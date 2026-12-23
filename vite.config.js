import {resolve} from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

const rawBase = process.env.VITE_BASE_URL || '/';
const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
const buildVersion = new Date().toISOString();

const emitVersionPlugin = {
    name: 'emit-version-json',
    generateBundle () {
        this.emitFile({
            type: 'asset',
            fileName: 'version.json',
            source: JSON.stringify({version: buildVersion})
        });
    }
};

export default defineConfig({
    base,
    define: {
        __APP_VERSION__: JSON.stringify(buildVersion)
    },
    plugins: [
        emitVersionPlugin,
        VitePWA({
            registerType: 'prompt',
            manifest: {
                name: 'Gerdoo',
                short_name: 'Gerdoo',
                description: 'Interactive visual programming studio for children',
                start_url: `${base}index.html`,
                scope: base,
                display: 'standalone',
                orientation: 'landscape',
                theme_color: '#35A8E0',
                background_color: '#35A8E0',
                icons: [
                    {
                        src: 'icons/icon-192.png',
                        sizes: '192x192',
                        type: 'image/png'
                    },
                    {
                        src: 'icons/icon-512.png',
                        sizes: '512x512',
                        type: 'image/png'
                    },
                    {
                        src: 'icons/icon-maskable-512.png',
                        sizes: '512x512',
                        type: 'image/png',
                        purpose: 'maskable'
                    }
                ]
            },
            workbox: {
                cleanupOutdatedCaches: true,
                navigateFallback: null,
                ignoreURLParametersMatching: [/.*/],
                globIgnores: ['version.json'],
                globPatterns: [
                    '*.html',
                    'inapp/*.html',
                    'inapp/style/*.css',
                    'inapp/images/*',
                    'assets/*.js',
                    'assets/**/*.svg',
                    'assets/**/*.png',
                    'assets/fonts/*.woff2',
                    'assets/fonts/*.ttf',
                    'css/*.css',
                    'favicon.ico',
                    'icons/*.png',
                    'localizations/*.json',
                    'sounds/*.wav',
                    'media.json',
                    'settings.json',
                    'pop.mp3'
                ],
                maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
                runtimeCaching: [
                    {
                        urlPattern: /\/version\.json(\?.*)?$/i,
                        handler: 'NetworkOnly'
                    },
                    {
                        urlPattern: /\/(svglibrary|pnglibrary|samples|assets|inapp\/images)\/.*/i,
                        handler: 'StaleWhileRevalidate',
                        options: {
                            cacheName: 'app-media-assets',
                            expiration: {
                                maxEntries: 1000,
                                maxAgeSeconds: 60 * 60 * 24 * 30
                            }
                        }
                    }
                ]
            },
            devOptions: {
                enabled: false
            }
        })
    ],
    build: {
        outDir: 'dist',
        rollupOptions: {
            input: {
                main: resolve(__dirname, 'index.html'),
                home: resolve(__dirname, 'home.html'),
                editor: resolve(__dirname, 'editor.html'),
                gettingstarted: resolve(__dirname, 'gettingstarted.html'),
                inappAbout: resolve(__dirname, 'inapp/about.html'),
                inappBlocks: resolve(__dirname, 'inapp/blocks.html'),
                inappInterface: resolve(__dirname, 'inapp/interface.html'),
                inappPaint: resolve(__dirname, 'inapp/paint.html'),
                inappPrivacy: resolve(__dirname, 'inapp/privacy.html')
            }
        }
    }
});
