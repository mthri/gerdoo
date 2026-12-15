import {registerSW} from 'virtual:pwa-register';
import {preprocessAndLoadCss} from '../utils/lib';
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

    // Load CSS and set root/entryFunction for all pages
    const cssPromises = [];
    const loadCss = (base, path) => cssPromises.push(preprocessAndLoadCss(base, path));

    switch (page) {
    case 'index':
        // Index page (splash screen)
        loadCss('css', 'css/font.css');
        loadCss('css', 'css/base.css');
        loadCss('css', 'css/start.css');
        loadCss('css', 'css/thumbs.css');
        /* For parental gate. These CSS properties should be refactored */
        loadCss('css', 'css/editor.css');
        entryFunction = () => OS.waitForInterface(function () {
            var assets = Object.keys(MediaLib.keys).join(',');
            OS.registerLibraryAssets(MediaLib.version, assets, indexMain);
        });
        break;
    case 'home':
        // Lobby pages
        loadCss('css', 'css/font.css');
        loadCss('css', 'css/base.css');
        loadCss('css', 'css/lobby.css');
        loadCss('css', 'css/thumbs.css');
        entryFunction = () => OS.waitForInterface(homeMain);
        break;
    case 'editor':
        // Editor pages
        loadCss('css', 'css/font.css');
        loadCss('css', 'css/base.css');
        loadCss('css', 'css/editor.css');
        loadCss('css', 'css/editorleftpanel.css');
        loadCss('css', 'css/editorstage.css');
        loadCss('css', 'css/editormodal.css');
        loadCss('css', 'css/librarymodal.css');
        loadCss('css', 'css/paintlook.css');
        entryFunction = () => OS.waitForInterface(editorMain);
        break;
    case 'gettingStarted':
        // Getting started video page
        loadCss('css', 'css/font.css');
        loadCss('css', 'css/base.css');
        loadCss('css', 'css/gs.css');
        entryFunction = () => OS.waitForInterface(gettingStartedMain);
        break;
    case 'inappAbout':
        // About ScratchJr in-app help frame
        loadCss('style', 'style/about.css');
        entryFunction = () => inappAbout();
        root = '../';
        break;
    case 'inappInterfaceGuide':
        // Interface guide in-app help frame
        loadCss('style', 'style/style.css');
        loadCss('style', 'style/interface.css');
        entryFunction = () => inappInterfaceGuide();
        root = '../';
        break;
    case 'inappPaintEditorGuide':
        // Paint editor guide in-app help frame
        loadCss('style', 'style/style.css');
        loadCss('style', 'style/paint.css');
        entryFunction = () => inappPaintEditorGuide();
        root = '../';
        break;
    case 'inappBlocksGuide':
        // Blocks guide in-app help frame
        loadCss('style', 'style/style.css');
        loadCss('style', 'style/blocks.css');
        entryFunction = () => inappBlocksGuide();
        root = '../';
        break;
    case 'inappPrivacyPolicy':
        // Blocks guide in-app help frame
        loadCss('style', 'style/style.css');
        loadCss('style', 'style/privacy.css');
        entryFunction = () => inappPrivacyPolicy();
        root = '../';
        break;
    }

    // Start up sequence
    // Load settings from JSON and wait for CSS injection
    Promise.all(cssPromises).then(() => {
        loadSettings(root, () => {
            // Load locale strings from JSON
            Localization.includeLocales(root, () => {
                // Load Media Lib from JSON
                MediaLib.loadMediaLib(root, () => {
                    entryFunction();
                });
            });
            // Initialize currentUsage data
            InitialOptions.initWithSettings(window.Settings.initialOptions);
        });
    });
};

if (document.readyState === 'complete') {
    startApp();
} else {
    window.addEventListener('load', startApp);
}
