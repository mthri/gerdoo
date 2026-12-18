import {IntlMessageFormat} from 'intl-messageformat';
import Cookie from './Cookie';
import IO from '../tablet/IO';

let currentLocale;
let localizationMessages = {};

// Configuration
const sampleKeyPrefix = 'key_';
const persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export default class Localization {
    static get currentLocale () {
        return currentLocale;
    }

    static isRTL () {
        return /^(fa|ar|he|ur)(-|$)/i.test(currentLocale || '');
    }

    static usesPersianDigits () {
        return /^fa(-|$)/i.test(currentLocale || '');
    }

    static toPersianDigits (value) {
        return String(value).replace(/[0-9\u0660-\u0669]/g, (ch) => {
            const code = ch.charCodeAt(0);
            const digit = code >= 0x0660 ? code - 0x0660 : code - 48;
            return persianDigits[digit];
        });
    }

    static toAsciiDigits (value) {
        return String(value).replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (ch) => {
            const code = ch.charCodeAt(0);
            const digit = code >= 0x06F0 ? code - 0x06F0 : code - 0x0660;
            return String(digit);
        });
    }

    static formatDigits (value) {
        return Localization.usesPersianDigits() ? Localization.toPersianDigits(value) : String(value);
    }

    static parseNumber (value) {
        return Number(Localization.toAsciiDigits(value));
    }

    static applyDocumentDirection () {
        if (typeof document === 'undefined' || !document.documentElement) {
            return;
        }
        const rtl = Localization.isRTL();
        document.documentElement.lang = currentLocale || (window.Settings && window.Settings.defaultLocale) || 'en';
        document.documentElement.classList.toggle('rtl', rtl);
        // The studio editor relies on physical left-to-right coordinates for blocks, stage, and drag/drop;
        // RTL typography is applied selectively to its modals, text inputs, and tooltips via html.rtl.
        document.documentElement.dir = (window.scratchJrPage === 'editor' || !rtl) ? 'ltr' : 'rtl';
    }

    static formatMessage (template, formatting) {
        const message = new IntlMessageFormat(template, currentLocale, undefined, {ignoreTag: true});
        return message.format(formatting);
    }

    // Take the browser's reported locale from navigator.language
    // Normalize this value and find a match in supportedLocales
    // If we support a similar language but not the specific one, it's returned.
    // E.g., if we support 'en-US' but not 'en-GB', the user gets 'en-US'
    // The match in supported locales (or the default locale) is returned.
    static determineLocaleFromBrowser () {
        let defaultLocale = window.Settings.defaultLocale;
        let supportedLocales = window.Settings.supportedLocales;

        var localizationLanguage = window.navigator.userLanguage || window.navigator.language || 'en-us';
        var desiredLower = localizationLanguage.toLowerCase();

        const supportedValues = Object.values(supportedLocales);
        if (supportedValues.includes(desiredLower)) {
            return desiredLower;
        }

        var localizationLanguageParts = desiredLower.split('-');
        for (var localeKey in supportedLocales) {
            var supportedLocale = supportedLocales[localeKey];
            var parts = supportedLocale.split('-');
            if (parts[0] == localizationLanguageParts[0]) {
                return supportedLocale;
            }
        }

        return defaultLocale;
    }

    // Include locale support files and load the messages
    // Call this when the app is initialized
    static includeLocales (localizationRoot, whenDone) {
        var localizationCookie = Cookie.get('localization');

        if (localizationCookie === null) {
            // Prefer the configured default locale over navigator.language so new users start in English.
            currentLocale = (window.Settings && window.Settings.defaultLocale) || 'en';
        } else {
            currentLocale = localizationCookie;
        }
        var topLevel = currentLocale.split('-')[0];
        if (topLevel === 'zh' || topLevel === 'pt') {
            // need to handle locale in addition to language code for Chinese,
            // and Portuguese, ensure it's lower case to match filename
            topLevel = currentLocale.toLowerCase();
        }

        // Get messages
        IO.requestFromServer(localizationRoot + 'localizations/' + topLevel + '.json', (result) => {
            localizationMessages = JSON.parse(result);
            Localization.applyDocumentDirection();
            whenDone();
        });
    }

    // Translate a particular message given the message key and info
    static localize (key, formatting) {
        if (key in localizationMessages) {
            return Localization.formatMessage(localizationMessages[key], formatting);
        }
        return 'String missing: ' + key;
    }

    static localizeSampleName (key) {
        var name = Localization.localizeOptional('SAMPLE_' + key);
        if (name.startsWith('SAMPLE_')) {
            return key;
        }
        return name;
    }

    // Translate a particular message given the message key and info;
    // if key not found, assume it's just a raw text string without a translation,
    // and return that
    static localizeOptional (keyOrRawText, formatting) {
        if (keyOrRawText in localizationMessages) {
            return Localization.formatMessage(localizationMessages[keyOrRawText], formatting);
        }
        return keyOrRawText;
    }

    // For sample projects, some fields (sprite names, text on stage, and text in say blocks)
    // may have a special prefix to indicate that it should be replaced with a localized value.
    static isSampleLocalizedKey (str) {
        return str.slice(0, sampleKeyPrefix.length) == sampleKeyPrefix;
    }
}
