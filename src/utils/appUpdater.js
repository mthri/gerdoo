import {registerSW} from 'virtual:pwa-register';
import Cookie from './Cookie';
import Localization from './Localization';

const CHECK_INTERVAL_MS = 5 * 60 * 1000;
const SW_ACTIVATE_TIMEOUT_MS = 90 * 1000;
const UPDATE_PARAM = '_updated';
const MODAL_ID = 'gerdoo-update-modal';
const STYLE_ID = 'gerdoo-update-modal-style';

const FALLBACK_FA = {
    UPDATE_MODAL_TITLE: 'نسخه جدید در دسترس است',
    UPDATE_MODAL_MESSAGE: 'آیا می‌خواهید الان به‌روزرسانی کنید؟ همه فایل‌های قبلی پاک‌سازی و نسخه جدید برای استفاده آفلاین دوباره ذخیره می‌شود. پروژه‌های شما کاملاً محفوظ می‌مانند.',
    UPDATE_MODAL_CONFIRM: 'بله، به‌روزرسانی کن',
    UPDATE_MODAL_LATER: 'بعداً',
    UPDATE_MODAL_SAVING: 'در حال ذخیره پروژه فعلی...',
    UPDATE_MODAL_CLEARING: 'در حال پاک‌سازی حافظه پنهان قدیمی...',
    UPDATE_MODAL_DOWNLOADING: 'در حال دریافت و آماده‌سازی نسخه جدید برای حالت آفلاین...',
    UPDATE_MODAL_ERROR: 'به‌روزرسانی انجام نشد. لطفاً اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.',
    UPDATE_MODAL_RETRY: 'تلاش مجدد'
};

const FALLBACK_EN = {
    UPDATE_MODAL_TITLE: 'New Version Available',
    UPDATE_MODAL_MESSAGE: 'Do you want to update now? All cached files will be cleared and the new version will be freshly saved for offline use. Your projects will remain safe.',
    UPDATE_MODAL_CONFIRM: 'Yes, update',
    UPDATE_MODAL_LATER: 'Later',
    UPDATE_MODAL_SAVING: 'Saving current project...',
    UPDATE_MODAL_CLEARING: 'Clearing old cache...',
    UPDATE_MODAL_DOWNLOADING: 'Downloading the new version for offline use...',
    UPDATE_MODAL_ERROR: 'Update failed. Please check your internet connection and try again.',
    UPDATE_MODAL_RETRY: 'Try again'
};

let swRegistration = null;
let modalEl = null;
let dismissedForSession = false;
let isUpdating = false;
let isChecking = false;
let detectedVersion = null;
let beforeUpdateCallback = null;
let listenersAttached = false;

function getBaseUrl () {
    const raw = (import.meta.env && import.meta.env.BASE_URL) || '/';
    return raw.endsWith('/') ? raw : `${raw}/`;
}

function isInAppHelpPage () {
    return /^inapp/i.test(window.scratchJrPage || '');
}

function isPersianOrRTL () {
    if (Localization.currentLocale) {
        return Localization.isRTL();
    }
    const cookieLocale = Cookie.get('localization');
    if (cookieLocale) {
        return /^(fa|ar|he|ur)(-|$)/i.test(cookieLocale);
    }
    if (window.Settings && window.Settings.defaultLocale) {
        return /^(fa|ar|he|ur)(-|$)/i.test(window.Settings.defaultLocale);
    }
    return true;
}

function t (key) {
    const localized = Localization.localizeOptional(key);
    if (localized && localized !== key) {
        return localized;
    }
    return isPersianOrRTL() ? FALLBACK_FA[key] : FALLBACK_EN[key];
}

function stripUpdateQueryParam () {
    try {
        const url = new URL(window.location.href);
        if (url.searchParams.has(UPDATE_PARAM)) {
            url.searchParams.delete(UPDATE_PARAM);
            const clean = url.pathname + (url.search || '') + (url.hash || '');
            window.history.replaceState(null, '', clean);
        }
    } catch {
        // Ignore URL manipulation errors on restricted environments
    }
}

function ensureStyles () {
    if (document.getElementById(STYLE_ID)) {
        return;
    }
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
        #${MODAL_ID} {
            position: fixed;
            inset: 0;
            z-index: 999999;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
            background: rgba(15, 23, 42, 0.58);
            backdrop-filter: blur(4px);
            -webkit-backdrop-filter: blur(4px);
            font-family: var(--font-sans, 'Vazirmatn', Roboto, sans-serif);
        }
        #${MODAL_ID} * {
            box-sizing: border-box;
        }
        #${MODAL_ID} .update-card {
            width: min(440px, 92vw);
            background: var(--color-surface, #FFFFFF);
            color: var(--color-text, #1E293B);
            border-radius: var(--radius-lg, 20px);
            box-shadow: var(--shadow-lg, 0 16px 40px rgba(15, 23, 42, 0.24));
            border: 1px solid var(--color-border, #DCE4F0);
            padding: 24px;
            text-align: center;
        }
        #${MODAL_ID} .update-icon {
            width: 56px;
            height: 56px;
            margin: 0 auto 14px;
            border-radius: 9999px;
            background: var(--color-primary-soft, rgba(45, 156, 219, 0.12));
            color: var(--color-primary, #2D9CDB);
            display: flex;
            align-items: center;
            justify-content: center;
        }
        #${MODAL_ID} .update-icon svg {
            width: 30px;
            height: 30px;
        }
        #${MODAL_ID} .update-title {
            font-size: 1.35rem;
            font-weight: 700;
            margin: 0 0 10px;
            color: var(--color-text, #1E293B);
        }
        #${MODAL_ID} .update-message {
            font-size: 0.98rem;
            line-height: 1.65;
            margin: 0 0 20px;
            color: var(--color-text-secondary, #475569);
        }
        #${MODAL_ID} .update-status {
            display: none;
            align-items: center;
            justify-content: center;
            gap: 10px;
            margin: 0 0 18px;
            padding: 12px 14px;
            border-radius: var(--radius-sm, 10px);
            background: var(--color-surface-muted, #EEF2F7);
            color: var(--color-text, #1E293B);
            font-size: 0.95rem;
            font-weight: 500;
        }
        #${MODAL_ID} .update-status.is-visible {
            display: flex;
        }
        #${MODAL_ID} .update-status.is-error {
            background: rgba(239, 68, 68, 0.1);
            color: var(--color-danger-hover, #DC2626);
        }
        #${MODAL_ID} .update-spinner {
            width: 18px;
            height: 18px;
            flex-shrink: 0;
            border: 2.5px solid rgba(45, 156, 219, 0.25);
            border-top-color: var(--color-primary, #2D9CDB);
            border-radius: 50%;
            animation: gerdoo-update-spin 0.8s linear infinite;
        }
        #${MODAL_ID} .update-status.is-error .update-spinner {
            display: none;
        }
        @keyframes gerdoo-update-spin {
            to { transform: rotate(360deg); }
        }
        #${MODAL_ID} .update-actions {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 10px;
            flex-wrap: wrap;
        }
        #${MODAL_ID} .update-btn {
            appearance: none;
            border: 0;
            border-radius: var(--radius-md, 14px);
            padding: 11px 20px;
            font-family: inherit;
            font-size: 0.96rem;
            font-weight: 700;
            cursor: pointer;
            transition: transform 150ms ease, background 150ms ease, opacity 150ms ease;
        }
        #${MODAL_ID} .update-btn:active:not(:disabled) {
            transform: scale(0.97);
        }
        #${MODAL_ID} .update-btn:disabled {
            opacity: 0.6;
            cursor: default;
        }
        #${MODAL_ID} .update-btn-primary {
            background: var(--color-primary, #2D9CDB);
            color: var(--color-text-inverse, #FFFFFF);
        }
        #${MODAL_ID} .update-btn-primary:hover:not(:disabled) {
            background: var(--color-primary-hover, #2186C4);
        }
        #${MODAL_ID} .update-btn-secondary {
            background: var(--color-surface-muted, #EEF2F7);
            color: var(--color-text-secondary, #475569);
        }
        #${MODAL_ID} .update-btn-secondary:hover:not(:disabled) {
            background: var(--color-border, #DCE4F0);
        }
    `;
    document.head.appendChild(style);
}

function setStatus (text, {error = false} = {}) {
    if (!modalEl) {
        return;
    }
    const statusEl = modalEl.querySelector('.update-status');
    const statusTextEl = modalEl.querySelector('.update-status-text');
    if (!statusEl || !statusTextEl) {
        return;
    }
    statusTextEl.textContent = text;
    statusEl.classList.add('is-visible');
    statusEl.classList.toggle('is-error', error);
}

function waitForWorkerActivation (registration) {
    return new Promise((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
            if (!settled) {
                settled = true;
                reject(new Error('Service worker activation timed out'));
            }
        }, SW_ACTIVATE_TIMEOUT_MS);

        const done = () => {
            if (!settled) {
                settled = true;
                clearTimeout(timer);
                resolve();
            }
        };

        const fail = (err) => {
            if (!settled) {
                settled = true;
                clearTimeout(timer);
                reject(err);
            }
        };

        const trackWorker = (worker) => {
            if (!worker) {
                return;
            }
            const handleState = () => {
                if (worker.state === 'activated') {
                    done();
                } else if (worker.state === 'installed' && navigator.serviceWorker.controller) {
                    worker.postMessage({type: 'SKIP_WAITING'});
                } else if (worker.state === 'redundant') {
                    fail(new Error('Service worker became redundant during install'));
                }
            };
            worker.addEventListener('statechange', handleState);
            handleState();
        };

        if (registration.installing) {
            trackWorker(registration.installing);
        } else if (registration.waiting) {
            trackWorker(registration.waiting);
        } else if (registration.active) {
            done();
        } else {
            registration.addEventListener('updatefound', () => {
                trackWorker(registration.installing);
            });
        }
    });
}

async function performCleanUpdate () {
    if (isUpdating) {
        return;
    }
    isUpdating = true;

    const confirmBtn = modalEl && modalEl.querySelector('.update-btn-primary');
    const laterBtn = modalEl && modalEl.querySelector('.update-btn-secondary');
    if (confirmBtn) {
        confirmBtn.disabled = true;
    }
    if (laterBtn) {
        laterBtn.disabled = true;
        laterBtn.style.display = 'none';
    }

    try {
        // 1. Save active editor project before wiping caches & reloading
        if (typeof beforeUpdateCallback === 'function') {
            setStatus(t('UPDATE_MODAL_SAVING'));
            await beforeUpdateCallback();
        }

        // 2. Delete ALL Cache Storage entries (leaves IndexedDB user projects untouched)
        setStatus(t('UPDATE_MODAL_CLEARING'));
        if ('caches' in window) {
            const cacheKeys = await caches.keys();
            await Promise.all(cacheKeys.map((key) => caches.delete(key)));
        }

        // 3. Unregister ALL Service Workers and register fresh with updateViaCache: 'none'
        if ('serviceWorker' in navigator) {
            const registrations = await navigator.serviceWorker.getRegistrations();
            await Promise.all(registrations.map((reg) => reg.unregister()));

            setStatus(t('UPDATE_MODAL_DOWNLOADING'));
            const baseUrl = getBaseUrl();
            const freshReg = await navigator.serviceWorker.register(`${baseUrl}sw.js`, {
                scope: baseUrl,
                updateViaCache: 'none'
            });
            await waitForWorkerActivation(freshReg);
        }

        // 4. Reload with a one-time query param to bypass any stale HTTP document cache
        const reloadUrl = new URL(window.location.href);
        reloadUrl.searchParams.set(UPDATE_PARAM, detectedVersion || String(Date.now()));
        window.location.replace(reloadUrl.toString());
    } catch {
        isUpdating = false;
        setStatus(t('UPDATE_MODAL_ERROR'), {error: true});
        if (confirmBtn) {
            confirmBtn.disabled = false;
            confirmBtn.textContent = t('UPDATE_MODAL_RETRY');
        }
        if (laterBtn) {
            laterBtn.disabled = false;
            laterBtn.style.display = '';
        }
    }
}

function showUpdateModal () {
    if (isInAppHelpPage() || dismissedForSession || modalEl || !document.body) {
        return;
    }

    ensureStyles();

    const overlay = document.createElement('div');
    overlay.id = MODAL_ID;
    overlay.dir = isPersianOrRTL() ? 'rtl' : 'ltr';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'gerdoo-update-modal-title');

    overlay.innerHTML = `
        <div class="update-card">
            <div class="update-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>
                    <path d="M3 3v5h5"/>
                    <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/>
                    <path d="M16 16h5v5"/>
                </svg>
            </div>
            <h2 class="update-title" id="gerdoo-update-modal-title"></h2>
            <p class="update-message"></p>
            <div class="update-status" aria-live="polite">
                <span class="update-spinner" aria-hidden="true"></span>
                <span class="update-status-text"></span>
            </div>
            <div class="update-actions">
                <button type="button" class="update-btn update-btn-primary"></button>
                <button type="button" class="update-btn update-btn-secondary"></button>
            </div>
        </div>
    `;

    overlay.querySelector('.update-title').textContent = t('UPDATE_MODAL_TITLE');
    overlay.querySelector('.update-message').textContent = t('UPDATE_MODAL_MESSAGE');

    const confirmBtn = overlay.querySelector('.update-btn-primary');
    const laterBtn = overlay.querySelector('.update-btn-secondary');

    confirmBtn.textContent = t('UPDATE_MODAL_CONFIRM');
    laterBtn.textContent = t('UPDATE_MODAL_LATER');

    confirmBtn.addEventListener('click', () => {
        performCleanUpdate();
    });

    laterBtn.addEventListener('click', () => {
        if (isUpdating) {
            return;
        }
        dismissedForSession = true;
        if (overlay.parentNode) {
            overlay.parentNode.removeChild(overlay);
        }
        modalEl = null;
    });

    document.body.appendChild(overlay);
    modalEl = overlay;
}

export async function checkForUpdate () {
    if (import.meta.env && import.meta.env.DEV) {
        return;
    }
    if (isInAppHelpPage() || dismissedForSession || modalEl || isChecking || isUpdating) {
        return;
    }
    if (!navigator.onLine) {
        return;
    }

    isChecking = true;
    try {
        const baseUrl = getBaseUrl();
        const resp = await fetch(`${baseUrl}version.json?t=${Date.now()}`, {
            cache: 'no-store'
        });
        if (resp.ok) {
            const data = await resp.json();
            if (data && data.version && data.version !== __APP_VERSION__) {
                detectedVersion = data.version;
                showUpdateModal();
                return;
            }
        }
    } catch {
        // Ignore network errors while checking for updates
    } finally {
        isChecking = false;
    }

    if (swRegistration && navigator.onLine) {
        try {
            await swRegistration.update();
        } catch {
            // Ignore SW update check errors
        }
    }
}

function attachUpdateListeners () {
    if (listenersAttached) {
        return;
    }
    listenersAttached = true;

    window.addEventListener('online', () => {
        checkForUpdate();
    });

    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
            checkForUpdate();
        }
    });

    setInterval(() => {
        if (navigator.onLine) {
            checkForUpdate();
        }
    }, CHECK_INTERVAL_MS);
}

export function initAppUpdater ({beforeUpdate} = {}) {
    beforeUpdateCallback = beforeUpdate || null;
    stripUpdateQueryParam();

    if (isInAppHelpPage()) {
        return;
    }

    if (import.meta.env && import.meta.env.DEV) {
        return;
    }

    if ('serviceWorker' in navigator) {
        registerSW({
            immediate: true,
            onNeedRefresh () {
                showUpdateModal();
            },
            onRegisteredSW (_swUrl, registration) {
                swRegistration = registration || null;
                attachUpdateListeners();
                checkForUpdate();
            }
        });
    } else {
        attachUpdateListeners();
        checkForUpdate();
    }
}
