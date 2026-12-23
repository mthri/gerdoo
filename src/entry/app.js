import {registerSW} from 'virtual:pwa-register';
import Localization from '../utils/Localization';
import InitialOptions from '../utils/InitialOptions';
import OS from '../tablet/OS';
import IO from '../tablet/IO';
import MediaLib from '../tablet/MediaLib';

import {indexMain} from './index';
import {homeMain} from './home';
import {editorMain} from './editor';
import {gettingStartedMain} from './gettingstarted';
import {
    inappInterfaceGuide,
    inappAbout,
    inappBlocksGuide,
    inappPaintEditorGuide,
    inappPrivacyPolicy
} from './inapp';

function loadSettings (settingsRoot, whenDone) {
    IO.requestFromServer(settingsRoot + 'settings.json', (result) => {
        window.Settings = JSON.parse(result);
        whenDone();
    });
}

// Register PWA Service Worker
if ('serviceWorker' in navigator) {
    registerSW({immediate: true});
}

// App-wide entry-point
const startApp = () => {
    // Function to be called after settings, locale strings, and Media Lib
    // are asynchronously loaded. This is overwritten per HTML page below.
    let entryFunction = () => {};

    // Root directory for includes. Needed in case we are in the inapp-help
    // directory (and root becomes '../')
    let root = './';

    // scratchJrPage is defined in the HTML pages
    let page = window.scratchJrPage;

    switch (page) {
    case 'index':
        entryFunction = () => OS.waitForInterface(function () {
            var assets = Object.keys(MediaLib.keys).join(',');
            OS.registerLibraryAssets(MediaLib.version, assets, indexMain);
        });
        break;
    case 'home':
        entryFunction = () => OS.waitForInterface(homeMain);
        break;
    case 'editor':
        entryFunction = () => OS.waitForInterface(editorMain);
        break;
    case 'gettingStarted':
        entryFunction = () => OS.waitForInterface(gettingStartedMain);
        break;
    case 'inappAbout':
        entryFunction = () => inappAbout();
        root = '../';
        break;
    case 'inappInterfaceGuide':
        entryFunction = () => inappInterfaceGuide();
        root = '../';
        break;
    case 'inappPaintEditorGuide':
        entryFunction = () => inappPaintEditorGuide();
        root = '../';
        break;
    case 'inappBlocksGuide':
        entryFunction = () => inappBlocksGuide();
        root = '../';
        break;
    case 'inappPrivacyPolicy':
        entryFunction = () => inappPrivacyPolicy();
        root = '../';
        break;
    }

    // Start up sequence: load settings, locale strings, and Media Lib
    loadSettings(root, () => {
        Localization.includeLocales(root, () => {
            MediaLib.loadMediaLib(root, () => {
                entryFunction();
            });
        });
        InitialOptions.initWithSettings(window.Settings.initialOptions);
    });
};

if (document.readyState === 'complete') {
    startApp();
} else {
    window.addEventListener('load', startApp);
}
