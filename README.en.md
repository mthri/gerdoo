<div align="center">

[فارسی](README.md) | **English**

</div>

# Gerdoo PWA

An offline-first **Progressive Web App (PWA)** modernization of [ScratchJr](https://www.scratchjr.org/) (`gerdoo-pwa`), rewritten to run natively in modern browsers without native Android/iOS wrappers or legacy Webpack/Cordova-style build tooling.

<p align="center">
  <img src="doc/screenshots/home.png" alt="Gerdoo PWA Start Screen" width="760" />
</p>

## Overview

The original ScratchJr repository targeted native iOS (Objective-C / Xcode) and Android (Java / Android Studio WebView) builds alongside an older Webpack 4 / Babel 6 toolchain. In this fork, the native `android/` and `ios/` targets, `editions/` symlinks, and legacy build scripts have been removed and replaced with a **Vite 6 Multi-Page Application (MPA) + PWA** architecture powered purely by Web Platform APIs.

### What It Includes Today
- **Installable Offline-First PWA:** Generated Service Worker (`workbox` via `vite-plugin-pwa`) and Web App Manifest (`standalone`, landscape orientation, app icons in `public/icons/`).
- **Full Visual Programming Studio:** Splash screen, project lobby (`home.html`), sample projects library (`public/samples/`), block programming editor (`editor.html`), paint editor with camera/masking support, sound recorder, and in-app help guides (`inapp/`), with full Persian (`fa`) localization, safe RTL layout, and Persian keypad numerals (`۰–۹`).
- **Complete Media & Localization Assets:** `133` sprites, `32` legacy sprites, `28` backgrounds, `8` interactive sample projects, and `23` configured languages (`24` JSON files in `public/localizations/`).

---

## Architecture

Instead of calling native Objective-C or Android Java bridges, the frontend talks through the existing platform abstraction layer ([`src/tablet/OS.js`](src/tablet/OS.js)), which dispatches browser sessions (`isWeb`) directly to [`src/tablet/Web.js`](src/tablet/Web.js).

```mermaid
flowchart LR
    Pages["HTML Entry Pages\n(index, home, editor,\ngettingstarted, inapp/*)"] --> App["src/entry/app.js\n(SW Registration,\nAsync CSS & Boot)"]
    App --> UI["UI & Engine\n(lobby, editor, painteditor)"]
    UI --> OS["src/tablet/OS.js\n(Platform Bridge)"]
    OS --> Web["src/tablet/Web.js\n(Browser Backend)"]
    Web --> IDB["IndexedDB\n(gerdoo_pwa_db)"]
    Web --> Audio["Web Audio API &\nMediaRecorder"]
    Web --> Cam["WebRTC getUserMedia\n+ Canvas"]
    Web --> Zip["JSZip\n(.sjr Export / Share)"]
    SW["Workbox Service Worker\n(dist/sw.js)"] --> Cache["Precache Shell +\nCacheFirst Media Assets"]
```

### Browser Replacements for Native Bridges
| Capability | Legacy Native Implementation | Current PWA Web Implementation |
| --- | --- | --- |
| **Database & Files** | Native SQLite + App sandbox filesystem | **IndexedDB** (`gerdoo_pwa_db` with `projects`, `usershapes`, `userbkgs`, `files` stores) + in-browser SQL interpreter & UTF-8 safe base64 media storage |
| **Audio Playback & SFX** | Native AVAudioPlayer / Android SoundPool | **Web Audio API** (`AudioContext`) + HTML5 Audio fallback + `OS.soundDone` callbacks |
| **Voice Recording** | Native microphone recorder | **`MediaRecorder`** + `AudioContext` `AnalyserNode` for live volume metering |
| **Camera Capture** | Native iOS/Android camera overlay | **WebRTC** (`navigator.mediaDevices.getUserMedia`) video overlay + masked Canvas JPEG capture |
| **Project Export (`.sjr`)** | Native share sheet / email intents | **`JSZip`** packaging in memory + `navigator.share` (with `<a download>` fallback) |
| **Asset Integrity & UI** | MD5 bridge, `Snap.svg`, sync XHR, `eval()` | **Web Crypto API** SHA-256 helper (`src/utils/md5.js`), **`Path2D`**, **`DOMMatrix`**, async `fetch()`, safe CSS math evaluator |
| **Offline Caching** | Bundled inside `.apk` / `.ipa` | **Workbox** (`vite-plugin-pwa`): shell precached (`dist/sw.js`), libraries cached runtime `CacheFirst` |

---

## Technology Stack

| Layer | Technology / Library | Notes |
| --- | --- | --- |
| **Build & Dev Server** | [Vite](https://vite.dev/) `^6.2.0` | Multi-Page App build across 9 HTML entry points (`vite.config.js`) |
| **PWA & Offline** | [vite-plugin-pwa](https://vite-pwa-org.netlify.app/) `^0.21.1` | Workbox `generateSW`, Web App Manifest, auto-update registration |
| **Project Packaging** | [JSZip](https://stuk.github.io/jszip/) `^3.10.1` | `.sjr` archive generation in `src/tablet/Web.js` |
| **Localization (i18n)** | [intl-messageformat](https://formatjs.io/docs/intl-messageformat/) `^10.7.17` | ICU message formatting for UI strings (`src/utils/Localization.js`) |
| **Code Quality** | [ESLint](https://eslint.org/) `^9.18.0` | Flat config (`eslint.config.js`) targeting `src/**/*.js` |
| **Platform APIs** | ES Modules, IndexedDB, Service Workers, Web Audio API, MediaRecorder, WebRTC, Web Crypto, Fetch API | Zero native runtime dependencies |

---

## Directory Structure

```text
.
├── index.html                 # Start / splash page entry
├── home.html                  # Project lobby & samples gallery
├── editor.html                # Visual block editor, stage & paint editor
├── gettingstarted.html        # Intro tutorial video page
├── inapp/                     # In-app help & privacy HTML frames (about, blocks, interface, paint, privacy)
├── src/
│   ├── entry/                 # Page bootloaders & PWA SW registration (app.js, index.js, home.js, editor.js, ...)
│   ├── lobby/                 # Home & sample project thumbnails (Lobby.js, Home.js, Samples.js)
│   ├── editor/
│   │   ├── ScratchJr.js       # Main editor coordinator
│   │   ├── blocks/            # Block definitions & specs
│   │   ├── engine/            # Stage, sprites, runtime interpreter, threads
│   │   └── ui/                # Palette, script area, project save/export UI, audio UI
│   ├── painteditor/           # Vector/canvas sprite & background paint tools, camera tool
│   ├── geom/                  # Matrix, Vector, Rectangle math utilities
│   ├── tablet/                # OS abstraction layer (OS.js, IO.js, MediaLib.js, Web.js, legacy stubs)
│   └── utils/                 # Async CSS loader, DOM helpers, Localization, ScratchAudio, Events, md5
├── public/                    # Static assets served & cached by Vite/Workbox
│   ├── assets/                # UI icons, block graphics, backgrounds, lobby graphics
│   ├── css/                   # Template-evaluated stylesheets loaded asynchronously
│   ├── icons/                 # PWA icons (192x192, 512x512, maskable)
│   ├── inapp/                 # Help frame images & styles
│   ├── localizations/         # Translation JSON bundles
│   ├── pnglibrary/            # Raster thumbnails for sprites & backgrounds
│   ├── svglibrary/            # SVG vector artwork for sprites & backgrounds
│   ├── samples/               # Pre-built sample projects (.txt) & audio/visual assets
│   ├── sounds/                # Core UI sound effects
│   ├── media.json             # Media library index
│   └── settings.json          # Edition, default sprite & supported locales config
├── doc/                       # Documentation, test plans & screenshots (doc/screenshots/home.png)
├── vite.config.js             # Vite MPA inputs, PWA manifest & Workbox rules
├── eslint.config.js           # ESLint v9 configuration
└── package.json               # Dependencies & npm scripts
```

---

## Getting Started

### Prerequisites
- **Node.js** (`^18.0.0 || ^20.0.0 || >=22.0.0`) and **npm**

No Xcode, Android Studio, Python, `librsvg`, `ImageMagick`, or Firebase configuration is required.

### Installation & Commands

```bash
# Install dependencies
npm install

# Start Vite development server (HMR)
npm run dev

# Build production PWA bundle into dist/ (generates sw.js & manifest.webmanifest)
npm run build

# Preview production PWA build locally (recommended for testing Service Worker & offline mode)
npm run preview

# Run ESLint across src/
npm run lint
```

> **Note on Service Worker testing:** `devOptions.enabled` is set to `false` in `vite.config.js`, so offline Service Worker behavior (`dist/sw.js`) is active in production previews (`npm run build && npm run preview`) or when served over HTTPS/`localhost`.

---

## License, Trademarks & Credits

- **Code License:** AGPL-3.0 (see [`LICENSE`](LICENSE)) — based on original ScratchJr work Copyright (c) 2016, Massachusetts Institute of Technology (originally BSD-3-Clause).
- **Trademarks:** Scratch, ScratchJr, the Scratch logo, Scratch Cat, Gobo, Pico, Nano, Tera, and Giga are trademarks of MIT (see [`TRADEMARK`](TRADEMARK)). Forks or derivatives distributed publicly must comply with MIT's trademark guidelines when replacing branding and characters.
- **Original Project & Acknowledgments:** Based on [ScratchJr](https://www.scratchjr.org/), created in collaboration between [Tufts DevTech Research Group](https://sites.tufts.edu/devtech/), [Lifelong Kindergarten Group at MIT Media Lab](https://www.media.mit.edu/groups/lifelong-kindergarten/), [Playful Invention Company](https://www.playfulinvention.com/), and Two Sigma Investments.
- **Open-Source Libraries:** [Vite](https://vite.dev/), [vite-plugin-pwa](https://vite-pwa-org.netlify.app/), [Workbox](https://developer.chrome.com/docs/workbox), [JSZip](https://stuk.github.io/jszip/), [intl-messageformat](https://formatjs.io/docs/intl-messageformat/), and [ESLint](https://eslint.org/).

---

## Support / Donate

If you find this project useful, you can support its development through the methods below:

### Worldwide (Cryptocurrency)

| Currency | Network | Address |
| --- | --- | --- |
| **BTC** | Bitcoin | `bc1qg95dtk2enfn7075n6vnczxyynwrgvn5l80em99` |
| **ETH** | Ethereum | `0x2157069b693E498C56EFC6A25eb492fB7Fa219DC` |
| **USDT** | TRC20 | `TCkY8xLaxsbHVhppoAbuBCvC7aJbxGBW6J` |
| **USDT** | ERC20 | `0x2157069b693E498C56EFC6A25eb492fB7Fa219DC` |
| **USDT** | SPL (Solana) | `8jGh6vhKTSjypPoDDbYL7XGsmXGcEaDnEh1Y9Xizt5Vv` |
| **USDC** | ERC20 | `0x2157069b693E498C56EFC6A25eb492fB7Fa219DC` |
| **SOL** | Solana | `8jGh6vhKTSjypPoDDbYL7XGsmXGcEaDnEh1Y9Xizt5Vv` |

### Iran Only (Rial)

- **Coffeete:** [https://www.coffeete.ir/mthri](https://www.coffeete.ir/mthri) *(available only inside Iran)*
