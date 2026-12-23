export default [
    {
        ignores: ['dist/**', 'dev-dist/**', 'node_modules/**', 'public/**', 'apk-decompile/**']
    },
    {
        files: ['src/**/*.js'],
        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'module',
            globals: {
                window: 'readonly',
                document: 'readonly',
                navigator: 'readonly',
                console: 'readonly',
                setTimeout: 'readonly',
                clearTimeout: 'readonly',
                setInterval: 'readonly',
                clearInterval: 'readonly',
                XMLHttpRequest: 'readonly',
                DOMParser: 'readonly',
                WebKitCSSMatrix: 'readonly',
                DOMMatrix: 'readonly',
                Path2D: 'readonly',
                Audio: 'readonly',
                AudioContext: 'readonly',
                webkitAudioContext: 'readonly',
                MediaRecorder: 'readonly',
                indexedDB: 'readonly',
                Blob: 'readonly',
                File: 'readonly',
                URL: 'readonly',
                fetch: 'readonly',
                crypto: 'readonly',
                TextEncoder: 'readonly',
                btoa: 'readonly',
                atob: 'readonly',
                devicePixelRatio: 'readonly',
                AndroidInterface: 'readonly',
                caches: 'readonly',
                URLSearchParams: 'readonly',
                __APP_VERSION__: 'readonly'
            }
        },
        rules: {
            'no-undef': 'error',
            'no-unused-vars': ['warn', {args: 'after-used', varsIgnorePattern: '^_'}],
            'semi': ['error', 'always'],
            'quotes': ['error', 'single', {avoidEscape: true}]
        }
    }
];
