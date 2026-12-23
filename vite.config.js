import {resolve} from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

const rawBase = process.env.VITE_BASE_URL || '/';
const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;

export default defineConfig({
    base,
    plugins: [
        VitePWA({
            registerType: 'autoUpdate',
            includeAssets: [
                'favicon.ico',
                'icons/favicon-32.png',
                'icons/icon-192.png',
                'icons/icon-512.png',
                'icons/icon-maskable-512.png',
                'media.json',
                'settings.json',
                'pop.mp3'
            ],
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
                navigateFallback: null,
                ignoreURLParametersMatching: [/.*/],
                globPatterns: [
                    '*.html',
                    'inapp/*.html',
                    'inapp/style/*.css',
                    'assets/*.js',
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
                        urlPattern: /\/(svglibrary|pnglibrary|samples|assets|inapp\/images)\/.*/i,
                        handler: 'CacheFirst',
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
