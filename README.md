<div align="center">

**فارسی** | [English](README.en.md)

</div>

# Gerdoo PWA (گردو)

نسخه مدرن و آفلاین‌محور (**Progressive Web App / PWA**) از [ScratchJr](https://www.scratchjr.org/) (`gerdoo-pwa`) که برای اجرای بومی در مرورگرهای مدرن و بدون نیاز به بسته‌های اندروید/iOS یا ابزارهای قدیمی Webpack و Cordova بازنویسی شده است.

<p align="center">
  <img src="doc/screenshots/home.png" alt="صفحه شروع گردو" width="760" />
</p>

## معرفی

مخزن اصلی ScratchJr برای ساخت خروجی‌های بومی iOS (Objective-C / Xcode) و Android (Java / Android Studio WebView) به همراه ابزارهای قدیمی Webpack 4 / Babel 6 طراحی شده بود. در این انشعاب، اهداف بومی `android/` و `ios/`، لینک‌های `editions/` و اسکریپت‌های قدیمی بیلد حذف شده و با معماری **Vite 6 Multi-Page Application (MPA) + PWA** مبتنی بر APIهای استاندارد وب جایگزین شده‌اند.

### امکانات فعلی
- **PWA قابل نصب و آفلاین‌محور:** تولید خودکار Service Worker (`workbox` از طریق `vite-plugin-pwa`) و Web App Manifest (حالت `standalone`، جهت افقی و آیکون‌های برنامه در `public/icons/`).
- **محیط کامل برنامه‌نویسی دیداری:** صفحه شروع (`index.html`)، لابی پروژه‌ها (`home.html`)، کتابخانه پروژه‌های نمونه (`public/samples/`)، ویرایشگر بلوکی (`editor.html`)، ویرایشگر نقاشی با پشتیبانی از دوربین و ماسک، ضبط صدا، راهنمای درون‌برنامه‌ای (`inapp/`) و پشتیبانی کامل از زبان فارسی، چیدمان ایمن راست‌به‌چپ (RTL) و صفحه کلید اعداد فارسی (`۰–۹`).
- **مجموعه کامل رسانه‌ها و ترجمه‌ها:** `133` شخصیت، `32` شخصیت کلاسیک، `28` پس‌زمینه، `8` پروژه نمونه تعاملی و `23` زبان پیکربندی‌شده (`24` فایل JSON در `public/localizations/`).

---

## معماری

لایه رابط کاربری به‌جای فراخوانی پل‌های بومی Objective-C یا Java، از طریق لایه انتزاع پلتفرم ([`src/tablet/OS.js`](src/tablet/OS.js)) درخواست‌های محیط وب (`isWeb`) را مستقیماً به [`src/tablet/Web.js`](src/tablet/Web.js) هدایت می‌کند.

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

### جایگزین‌های مرورگر برای قابلیت‌های بومی
| قابلیت | پیاده‌سازی بومی قدیمی | پیاده‌سازی وب PWA فعلی |
| --- | --- | --- |
| **پایگاه داده و فایل‌ها** | SQLite بومی + فایل‌سیستم سندباکس اپ | **IndexedDB** (`gerdoo_pwa_db` با مخازن `projects`، `usershapes`، `userbkgs` و `files`) + مفسر SQL درون‌مرورگری و ذخیره رسانه Base64 سازگار با UTF-8 |
| **پخش صدا و افکت‌ها** | AVAudioPlayer بومی / Android SoundPool | **Web Audio API** (`AudioContext`) + جایگزین HTML5 Audio + فراخوانی `OS.soundDone` |
| **ضبط صدا** | ضبط‌کننده بومی میکروفون | **`MediaRecorder`** + `AnalyserNode` در `AudioContext` برای نمایش زنده سطح صدا |
| **ثبت تصویر دوربین** | لایه دوربین بومی iOS/Android | **WebRTC** (`navigator.mediaDevices.getUserMedia`) + ثبت تصویر JPEG ماسک‌شده روی Canvas |
| **خروجی گرفتن از پروژه (`.sjr`)** | صفحه اشتراک‌گذاری / ایمیل بومی | بسته‌بندی در حافظه با **`JSZip`** + `navigator.share` (و دانلود مستقیم با `<a download>` به‌عنوان جایگزین) |
| **اصالت فایل‌ها و رابط کاربری** | پل MD5، `Snap.svg`، XHR هم‌زمان، `eval()` | کمک‌تابع SHA-256 با **Web Crypto API** (`src/utils/md5.js`)، **`Path2D`**، **`DOMMatrix`**، `fetch()` غیرهم‌زمان و ارزیاب امن ریاضی CSS |
| **ذخیره‌سازی آفلاین** | بسته‌بندی‌شده داخل `.apk` / `.ipa` | **Workbox** (`vite-plugin-pwa`): کش اولیه هسته برنامه (`dist/sw.js`) و کش زمان اجرا برای رسانه‌ها با راهبرد `CacheFirst` |

---

## پشته فناوری

| لایه | فناوری / کتابخانه | توضیحات |
| --- | --- | --- |
| **بیلد و سرور توسعه** | [Vite](https://vite.dev/) `^6.2.0` | بیلد چندصفحه‌ای (MPA) برای ۹ صفحه ورودی HTML (`vite.config.js`) |
| **PWA و آفلاین** | [vite-plugin-pwa](https://vite-pwa-org.netlify.app/) `^0.21.1` | تولید Service Worker با Workbox، فایل Manifest و به‌روزرسانی خودکار |
| **بسته‌بندی پروژه** | [JSZip](https://stuk.github.io/jszip/) `^3.10.1` | ساخت فایل آرشیو `.sjr` در `src/tablet/Web.js` |
| **بومی‌سازی (i18n)** | [intl-messageformat](https://formatjs.io/docs/intl-messageformat/) `^10.7.17` | قالب‌بندی پیام‌های ICU برای متون رابط کاربری (`src/utils/Localization.js`) |
| **کیفیت کد** | [ESLint](https://eslint.org/) `^9.18.0` | پیکربندی Flat (`eslint.config.js`) برای پوشه `src/**/*.js` |
| **APIهای پلتفرم وب** | ES Modules، IndexedDB، Service Workers، Web Audio API، MediaRecorder، WebRTC، Web Crypto، Fetch API | بدون هیچ وابستگی بومی زمان اجرا |

---

## ساختار پوشه‌ها

```text
.
├── index.html                 # صفحه شروع / خوش‌آمدگویی
├── home.html                  # لابی پروژه‌ها و گالری پروژه‌های نمونه
├── editor.html                # ویرایشگر بلوکی، صحنه و ویرایشگر نقاشی
├── gettingstarted.html        # صفحه ویدیوی آموزش سریع
├── inapp/                     # صفحات راهنما و حریم خصوصی درون‌برنامه‌ای (about, blocks, interface, paint, privacy)
├── src/
│   ├── entry/                 # بارگذاری صفحات و ثبت PWA Service Worker (app.js, index.js, home.js, editor.js, ...)
│   ├── lobby/                 # صفحه خانه و پیش‌نمایش پروژه‌های نمونه (Lobby.js, Home.js, Samples.js)
│   ├── editor/
│   │   ├── ScratchJr.js       # هماهنگ‌کننده اصلی ویرایشگر
│   │   ├── blocks/            # تعریف بلوک‌ها و مشخصات آن‌ها
│   │   ├── engine/            # صحنه، شخصیت‌ها، مفسر اجرا و رشته‌های اجرایی
│   │   └── ui/                # پالت، فضای کدنویسی، ذخیره/اشتراک‌گذاری و رابط صدا
│   ├── painteditor/           # ابزارهای نقاشی برداری/بومی شخصیت و پس‌زمینه و ابزار دوربین
│   ├── geom/                  # ابزارهای ریاضی ماتریس، بردار و مستطیل
│   ├── tablet/                # لایه انتزاع سیستم (OS.js, IO.js, MediaLib.js, Web.js)
│   └── utils/                 # بارگذاری غیرهم‌زمان CSS، توابع کمکی DOM، Localization، صدا، رویدادها و md5
├── public/                    # فایل‌های ایستا برای سرو و کش شدن توسط Vite/Workbox
│   ├── assets/                # آیکون‌های رابط کاربری، گرافیک بلوک‌ها، پس‌زمینه‌ها و تصاویر لابی
│   ├── css/                   # فایل‌های استایل با بارگذاری غیرهم‌زمان
│   ├── icons/                 # آیکون‌های PWA (192x192, 512x512, maskable)
│   ├── inapp/                 # تصاویر و استایل‌های صفحات راهنما
│   ├── localizations/         # فایل‌های JSON ترجمه زبان‌ها
│   ├── pnglibrary/            # تصاویر پیش‌نمایش شخصیت‌ها و پس‌زمینه‌ها
│   ├── svglibrary/            # فایل‌های برداری SVG شخصیت‌ها و پس‌زمینه‌ها
│   ├── samples/               # پروژه‌های نمونه از پیش ساخته‌شده (.txt) و فایل‌های صوتی/تصویری
│   ├── sounds/                # افکت‌های صوتی اصلی رابط کاربری
│   ├── media.json             # فهرست کتابخانه رسانه‌ها
│   └── settings.json          # تنظیمات نسخه، شخصیت پیش‌فرض و زبان‌های پشتیبانی‌شده
├── doc/                       # مستندات، طرح‌های تست و اسکرین‌شات‌ها (doc/screenshots/home.png)
├── vite.config.js             # تنظیمات MPA، مانیفست PWA و قوانین Workbox
├── eslint.config.js           # پیکربندی ESLint v9
└── package.json               # وابستگی‌ها و اسکریپت‌های npm
```

---

## شروع به کار

### پیش‌نیازها
- **Node.js** (`^18.0.0 || ^20.0.0 || >=22.0.0`) و **npm**

نیازی به Xcode، Android Studio، Python، `librsvg`، `ImageMagick` یا پیکربندی Firebase نیست.

### نصب و دستورات اجرا

```bash
# نصب وابستگی‌ها
npm install

# اجرای سرور توسعه Vite (با HMR)
npm run dev

# ساخت نسخه نهایی PWA در پوشه dist/ (تولید sw.js و manifest.webmanifest)
npm run build

# پیش‌نمایش محلی نسخه نهایی PWA (پیشنهادی برای تست Service Worker و حالت آفلاین)
npm run preview

# اجرای ESLint روی پوشه src/
npm run lint
```

> **نکته درباره تست Service Worker:** مقدار `devOptions.enabled` در `vite.config.js` برابر `false` است؛ بنابراین رفتار آفلاین Service Worker (`dist/sw.js`) در پیش‌نمایش نسخه تولید (`npm run build && npm run preview`) یا روی HTTPS و `localhost` فعال است.

---

## لایسنس، علائم تجاری و قدردانی‌ها

- **لایسنس کد:** AGPL-3.0 (فایل [`LICENSE`](LICENSE) را ببینید) — مبتنی بر پروژه اصلی ScratchJr با کپی‌رایت (c) 2016 مؤسسه فناوری ماساچوست (MIT، در اصل تحت BSD-3-Clause).
- **علائم تجاری:** نام‌ها و نشان‌های Scratch، ScratchJr، لوگوی Scratch، Scratch Cat، Gobo، Pico، Nano، Tera و Giga علائم تجاری متعلق به MIT هستند (فایل [`TRADEMARK`](TRADEMARK) را ببینید). انشعاب‌ها یا نسخه‌های مشتق‌شده عمومی باید هنگام تغییر برند و شخصیت‌ها از دستورالعمل‌های علائم تجاری MIT پیروی کنند.
- **پروژه اصلی و همکاران:** مبتنی بر [ScratchJr](https://www.scratchjr.org/)، ساخته‌شده با همکاری [Tufts DevTech Research Group](https://sites.tufts.edu/devtech/)، [Lifelong Kindergarten Group at MIT Media Lab](https://www.media.mit.edu/groups/lifelong-kindergarten/)، [Playful Invention Company](https://www.playfulinvention.com/) و Two Sigma Investments.
- **کتابخانه‌های متن‌باز:** [Vite](https://vite.dev/)، [vite-plugin-pwa](https://vite-pwa-org.netlify.app/)، [Workbox](https://developer.chrome.com/docs/workbox)، [JSZip](https://stuk.github.io/jszip/)، [intl-messageformat](https://formatjs.io/docs/intl-messageformat/) و [ESLint](https://eslint.org/).

---

## حمایت مالی (Donate)

اگر این پروژه برایتان مفید بوده است، می‌توانید از طریق روش‌های زیر از توسعه آن حمایت کنید:

### سراسر جهان (رمزارز)

| ارز | شبکه | آدرس کیف پول |
| --- | --- | --- |
| **BTC** | Bitcoin | `bc1qg95dtk2enfn7075n6vnczxyynwrgvn5l80em99` |
| **ETH** | Ethereum | `0x2157069b693E498C56EFC6A25eb492fB7Fa219DC` |
| **USDT** | TRC20 | `TCkY8xLaxsbHVhppoAbuBCvC7aJbxGBW6J` |
| **USDT** | ERC20 | `0x2157069b693E498C56EFC6A25eb492fB7Fa219DC` |
| **USDT** | SPL (Solana) | `8jGh6vhKTSjypPoDDbYL7XGsmXGcEaDnEh1Y9Xizt5Vv` |
| **USDC** | ERC20 | `0x2157069b693E498C56EFC6A25eb492fB7Fa219DC` |
| **SOL** | Solana | `8jGh6vhKTSjypPoDDbYL7XGsmXGcEaDnEh1Y9Xizt5Vv` |

### فقط در دسترس در ایران (حمایت ریالی)

- **کافیته (Coffeete):** [https://www.coffeete.ir/mthri](https://www.coffeete.ir/mthri) *(فقط در ایران در دسترس است)*
