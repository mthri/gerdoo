import JSZip from 'jszip';
import OS from './OS';
import {contentHash} from '../utils/md5';

const DB_NAME = 'gerdoo_pwa_db';
const DB_VERSION = 1;
const STORES = ['projects', 'usershapes', 'userbkgs'];

let dbPromise = null;
const libraryAssets = new Set();

// Audio state
let audioCtx = null;
const soundRegistry = new Map(); // key: dir + name -> { buffer, url, duration }
const activeAudioSources = new Map(); // key: name -> { source, audio }

// Recording state
let recStream = null;
let mediaRecorder = null;
let recChunks = [];
let recAnalyser = null;
let recAudioCtx = null;
let recFilename = null;
let recBlob = null;
let recDuration = 0;
let recPreviewAudio = null;

// Camera state
let camStream = null;
let camOverlay = null;
let camVideo = null;
let camFacing = 'user';
let camRect = null;

// Share ZIP cache
const pendingZips = new Map();

function getAudioContext () {
    if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) {
            audioCtx = new Ctx();
        }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
    }
    return audioCtx;
}

function openDatabase () {
    if (dbPromise) {
        return dbPromise;
    }
    dbPromise = new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            for (const storeName of STORES) {
                if (!db.objectStoreNames.contains(storeName)) {
                    db.createObjectStore(storeName, {keyPath: 'id', autoIncrement: true});
                }
            }
            if (!db.objectStoreNames.contains('files')) {
                db.createObjectStore('files', {keyPath: 'name'});
            }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
    return dbPromise;
}

async function getAllRecords (storeName) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
    });
}

async function getRecord (storeName, key) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function putRecord (storeName, value) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const req = store.put(value);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function addRecord (storeName, value) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const req = store.add(value);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function deleteRecord (storeName, key) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const req = store.delete(key);
        req.onsuccess = () => resolve(true);
        req.onerror = () => reject(req.error);
    });
}

function normalizeRow (row) {
    const out = {};
    for (const [k, v] of Object.entries(row)) {
        if (v !== undefined && v !== null) {
            out[k.toLowerCase()] = String(v);
        }
    }
    return out;
}

function matchesWhere (row, whereClause, values) {
    if (!whereClause) {
        return true;
    }
    let valIdx = 0;
    const clauses = whereClause.split(/\s+AND\s+/i);
    for (const rawClause of clauses) {
        const clause = rawClause.trim();
        let match;
        if ((match = clause.match(/^(\w+)\s+IS\s+NULL$/i))) {
            const col = match[1].toLowerCase();
            if (row[col] !== undefined && row[col] !== null) {
                return false;
            }
        } else if ((match = clause.match(/^(\w+)\s*!=\s*\?$/i))) {
            const col = match[1].toLowerCase();
            const expected = String(values[valIdx++]);
            if (String(row[col]) === expected) {
                return false;
            }
        } else if ((match = clause.match(/^(\w+)\s*=\s*\?$/i))) {
            const col = match[1].toLowerCase();
            const expected = String(values[valIdx++]);
            if (String(row[col]) !== expected) {
                return false;
            }
        } else if ((match = clause.match(/^(\w+)\s*=\s*(.+)$/i))) {
            const col = match[1].toLowerCase();
            const expected = match[2].trim().replace(/^['"]|['"]$/g, '');
            if (String(row[col]) !== expected) {
                return false;
            }
        }
    }
    return true;
}

async function executeQuery (stmt, values = []) {
    const m = stmt.trim().match(/^select\s+(.+?)\s+from\s+(\w+)(?:\s+where\s+(.+?))?(?:\s+order\s+by\s+(.+))?$/i);
    if (!m) {
        return [];
    }
    const colsPart = m[1].trim();
    const table = m[2].toLowerCase();
    const whereClause = m[3] ? m[3].trim() : null;
    const orderClause = m[4] ? m[4].trim() : null;

    let rows = await getAllRecords(table);
    rows = rows.filter((r) => matchesWhere(r, whereClause, values));

    if (orderClause) {
        const om = orderClause.match(/^(\w+)(?:\s+(asc|desc))?$/i);
        if (om) {
            const orderCol = om[1].toLowerCase();
            const desc = om[2] && om[2].toLowerCase() === 'desc';
            rows.sort((a, b) => {
                const av = a[orderCol] ?? '';
                const bv = b[orderCol] ?? '';
                if (av === bv) return 0;
                const cmp = String(av).localeCompare(String(bv), undefined, {numeric: true});
                return desc ? -cmp : cmp;
            });
        }
    }

    const selectAll = colsPart === '*';
    const wantedCols = selectAll ? null : colsPart.split(',').map((c) => c.trim().toLowerCase());

    return rows.map((row) => {
        const normalized = normalizeRow(row);
        if (selectAll) {
            return normalized;
        }
        const projected = {};
        for (const col of wantedCols) {
            if (col in normalized) {
                projected[col] = normalized[col];
            }
        }
        return projected;
    });
}

async function executeStmt (stmt, values = []) {
    const trimmed = stmt.trim();

    let m = trimmed.match(/^insert\s+into\s+(\w+)\s*\(([^)]+)\)\s*values\s*\(([^)]+)\)$/i);
    if (m) {
        const table = m[1].toLowerCase();
        const cols = m[2].split(',').map((c) => c.trim().toLowerCase());
        const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
        const record = {ctime: now};
        cols.forEach((col, idx) => {
            record[col] = values[idx] !== undefined ? String(values[idx]) : '';
        });
        const id = await addRecord(table, record);
        return String(id);
    }

    m = trimmed.match(/^update\s+(\w+)\s+set\s+(.+?)\s+where\s+id\s*=\s*(\?|\d+)$/i);
    if (m) {
        const table = m[1].toLowerCase();
        const setPart = m[2];
        const idToken = m[3];
        const assignments = setPart.split(',').map((s) => s.trim());
        let valIdx = 0;
        const updates = {};
        for (const assign of assignments) {
            const colMatch = assign.match(/^(\w+)\s*=\s*\?$/i);
            if (colMatch) {
                updates[colMatch[1].toLowerCase()] = values[valIdx++];
            }
        }
        const idVal = idToken === '?' ? Number(values[valIdx]) : Number(idToken);
        const existing = await getRecord(table, idVal);
        if (!existing) {
            return '0';
        }
        Object.assign(existing, updates);
        await putRecord(table, existing);
        return String(idVal);
    }

    m = trimmed.match(/^delete\s+from\s+(\w+)\s+where\s+id\s*=\s*(\?|\d+)$/i);
    if (m) {
        const table = m[1].toLowerCase();
        const idToken = m[2];
        const idVal = idToken === '?' ? Number(values[0]) : Number(idToken);
        await deleteRecord(table, idVal);
        return '1';
    }

    return '0';
}

function encodeTextToBase64 (str) {
    const bytes = new TextEncoder().encode(String(str));
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
        bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin);
}

function base64ToUint8Array (base64) {
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
}

function uint8ArrayToBase64 (bytes) {
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
        bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
}

function mimeForFilename (name) {
    const lower = name.toLowerCase();
    if (lower.endsWith('.wav')) return 'audio/wav';
    if (lower.endsWith('.mp3')) return 'audio/mpeg';
    if (lower.endsWith('.webm')) return 'audio/webm';
    if (lower.endsWith('.ogg')) return 'audio/ogg';
    if (lower.endsWith('.mp4') || lower.endsWith('.m4a')) return 'audio/mp4';
    if (lower.endsWith('.svg')) return 'image/svg+xml';
    if (lower.endsWith('.png')) return 'image/png';
    return 'application/octet-stream';
}

async function loadSoundData (dir, name) {
    const stored = await getRecord('files', name);
    if (stored && stored.content) {
        const bytes = base64ToUint8Array(stored.content);
        const blob = new Blob([bytes], {type: mimeForFilename(name)});
        const url = URL.createObjectURL(blob);
        const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        return {arrayBuffer, url};
    }

    const cleanDir = dir === 'Documents' ? '' : (dir || '');
    const assetUrl = (cleanDir ? cleanDir.replace(/\/?$/, '/') : '') + name;
    const resp = await fetch(assetUrl);
    if (!resp.ok) {
        throw new Error('Failed to load sound: ' + assetUrl);
    }
    const arrayBuffer = await resp.arrayBuffer();
    const blob = new Blob([arrayBuffer], {type: mimeForFilename(name)});
    const url = URL.createObjectURL(blob);
    return {arrayBuffer, url};
}

export default class Web {
    static stmt (json, fcn) {
        executeStmt(json.stmt, json.values)
            .then((res) => {
                if (fcn) fcn(res);
            })
            .catch((err) => {
                console.error('Web DB stmt error:', err);
                if (fcn) fcn('-1');
            });
    }

    static query (json, fcn) {
        executeQuery(json.stmt, json.values)
            .then((rows) => {
                if (fcn) fcn(JSON.stringify(rows));
            })
            .catch((err) => {
                console.error('Web DB query error:', err);
                if (fcn) fcn('[]');
            });
    }

    static cleanassets (ft, fcn) {
        (async () => {
            const suffix = '.' + ft;
            const files = await getAllRecords('files');
            const projects = await getAllRecords('projects');
            const shapes = await getAllRecords('usershapes');
            const bkgs = await getAllRecords('userbkgs');

            const referenced = new Set();
            for (const p of projects) {
                if (p.json) {
                    const str = String(p.json);
                    for (const f of files) {
                        if (str.includes(f.name)) referenced.add(f.name);
                    }
                }
            }
            for (const s of shapes) {
                if (s.md5) referenced.add(s.md5);
                if (s.altmd5) referenced.add(s.altmd5);
            }
            for (const b of bkgs) {
                if (b.md5) referenced.add(b.md5);
                if (b.altmd5) referenced.add(b.altmd5);
            }

            for (const f of files) {
                if (f.name.endsWith(suffix) && !referenced.has(f.name)) {
                    await deleteRecord('files', f.name);
                }
            }
        })()
            .catch((err) => console.warn('cleanassets warning:', err))
            .finally(() => {
                if (fcn) fcn();
            });
    }

    static getsettings (fcn) {
        const hasMedia = Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
        const mic = hasMedia ? 'YES' : 'NO';
        const cam = hasMedia ? 'YES' : 'NO';
        if (fcn) {
            fcn(',ok,' + mic + ',' + cam);
        }
    }

    static getmedia (file, fcn) {
        getRecord('files', file)
            .then(async (rec) => {
                if (rec && rec.content !== undefined) {
                    if (fcn) fcn(rec.content);
                    return;
                }
                // Fallback to static library / sample paths
                const candidates = [
                    'svglibrary/' + file,
                    'samples/' + file,
                    file
                ];
                for (const url of candidates) {
                    try {
                        const resp = await fetch(url);
                        if (resp.ok) {
                            const buf = new Uint8Array(await resp.arrayBuffer());
                            const b64 = uint8ArrayToBase64(buf);
                            await putRecord('files', {name: file, content: b64, updatedAt: Date.now()});
                            if (fcn) fcn(b64);
                            return;
                        }
                    } catch {
                        // try next
                    }
                }
                if (fcn) fcn('');
            })
            .catch(() => {
                if (fcn) fcn('');
            });
    }

    static setmedia (str, ext, fcn) {
        contentHash(str).then(async (hash) => {
            const filename = hash + '.' + ext;
            await putRecord('files', {name: filename, content: str, updatedAt: Date.now()});
            if (fcn) fcn(filename);
        });
    }

    static setmedianame (str, name, ext, fcn) {
        const filename = name + '.' + ext;
        putRecord('files', {name: filename, content: str, updatedAt: Date.now()})
            .then(() => {
                if (fcn) fcn(filename);
            });
    }

    static getmd5 (str, fcn) {
        contentHash(str).then((hash) => {
            if (fcn) fcn(hash);
        });
    }

    static remove (str, fcn) {
        deleteRecord('files', str)
            .then(() => {
                if (fcn) fcn('1');
            })
            .catch(() => {
                if (fcn) fcn('-1');
            });
    }

    static getfile (str, fcn) {
        getRecord('files', str)
            .then((rec) => {
                if (fcn) fcn(rec ? rec.content : '');
            })
            .catch(() => {
                if (fcn) fcn('');
            });
    }

    static setfile (name, str, fcn) {
        const b64 = encodeTextToBase64(str);
        putRecord('files', {name, content: b64, updatedAt: Date.now()})
            .then(() => {
                if (fcn) fcn(name);
            })
            .catch(() => {
                if (fcn) fcn('-1');
            });
    }

    static registerSound (dir, name, fcn) {
        const key = (dir || '') + name;
        loadSoundData(dir, name)
            .then(async ({arrayBuffer, url}) => {
                let duration = 0.5;
                const ctx = getAudioContext();
                let decoded = null;
                if (ctx) {
                    try {
                        decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
                        duration = decoded.duration || 0.5;
                    } catch {
                        decoded = null;
                    }
                }
                soundRegistry.set(name, {buffer: decoded, url, duration, key});
                if (fcn) {
                    fcn(name + ',' + duration);
                }
            })
            .catch((err) => {
                console.warn('Sound register error:', name, err);
                if (fcn) fcn('error');
            });
    }

    static playSound (name, fcn) {
        const entry = soundRegistry.get(name);
        if (!entry) {
            OS.soundDone(name);
            if (fcn) fcn();
            return;
        }
        Web.stopSound(name);

        const ctx = getAudioContext();
        if (ctx && entry.buffer) {
            const source = ctx.createBufferSource();
            source.buffer = entry.buffer;
            source.connect(ctx.destination);
            source.onended = () => {
                activeAudioSources.delete(name);
                OS.soundDone(name);
            };
            activeAudioSources.set(name, {source});
            source.start(0);
            if (fcn) fcn();
            return;
        }

        const audio = new Audio(entry.url);
        audio.onended = () => {
            activeAudioSources.delete(name);
            OS.soundDone(name);
        };
        audio.onerror = () => {
            activeAudioSources.delete(name);
            OS.soundDone(name);
        };
        activeAudioSources.set(name, {audio});
        audio.play().catch(() => {
            activeAudioSources.delete(name);
            OS.soundDone(name);
        });
        if (fcn) fcn();
    }

    static stopSound (name, fcn) {
        const active = activeAudioSources.get(name);
        if (active) {
            if (active.source) {
                try {
                    active.source.stop();
                } catch {
                    // ignore already stopped
                }
            }
            if (active.audio) {
                active.audio.pause();
                active.audio.currentTime = 0;
            }
            activeAudioSources.delete(name);
        }
        if (fcn) fcn();
    }

    static sndrecord (fcn) {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
            if (fcn) fcn('-1');
            return;
        }
        navigator.mediaDevices.getUserMedia({audio: true})
            .then(async (stream) => {
                recStream = stream;
                recChunks = [];
                recBlob = null;

                const Ctx = window.AudioContext || window.webkitAudioContext;
                if (Ctx) {
                    recAudioCtx = new Ctx();
                    const src = recAudioCtx.createMediaStreamSource(stream);
                    recAnalyser = recAudioCtx.createAnalyser();
                    recAnalyser.fftSize = 256;
                    src.connect(recAnalyser);
                }

                const mimeCandidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
                const supportedMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m));
                mediaRecorder = supportedMime ? new MediaRecorder(stream, {mimeType: supportedMime}) : new MediaRecorder(stream);
                mediaRecorder.ondataavailable = (evt) => {
                    if (evt.data && evt.data.size > 0) {
                        recChunks.push(evt.data);
                    }
                };

                const hash = await contentHash(String(Date.now()) + Math.random());
                const ext = supportedMime && supportedMime.includes('mp4') ? 'm4a' : 'webm';
                recFilename = 'SND' + hash + '.' + ext;
                mediaRecorder.start(100);
                if (fcn) fcn(recFilename);
            })
            .catch(() => {
                if (fcn) fcn('-1');
            });
    }

    static recordstop (fcn) {
        if (!mediaRecorder || mediaRecorder.state === 'inactive') {
            if (fcn) fcn('1');
            return;
        }
        mediaRecorder.onstop = async () => {
            const type = mediaRecorder.mimeType || 'audio/webm';
            recBlob = new Blob(recChunks, {type});
            if (recStream) {
                recStream.getTracks().forEach((t) => t.stop());
                recStream = null;
            }
            if (recAudioCtx) {
                recAudioCtx.close().catch(() => {});
                recAudioCtx = null;
                recAnalyser = null;
            }
            const buf = new Uint8Array(await recBlob.arrayBuffer());
            const ctx = getAudioContext();
            if (ctx) {
                try {
                    const decoded = await ctx.decodeAudioData(buf.buffer.slice(0));
                    recDuration = decoded.duration || 1.0;
                } catch {
                    recDuration = 1.0;
                }
            } else {
                recDuration = 1.0;
            }
            if (recFilename) {
                const b64 = uint8ArrayToBase64(buf);
                await putRecord('files', {name: recFilename, content: b64, updatedAt: Date.now()});
            }
            if (fcn) fcn('1');
        };
        mediaRecorder.stop();
    }

    static volume (fcn) {
        if (!recAnalyser) {
            if (fcn) fcn(0);
            return;
        }
        const data = new Uint8Array(recAnalyser.frequencyBinCount);
        recAnalyser.getByteTimeDomainData(data);
        let max = 0;
        for (let i = 0; i < data.length; i++) {
            const v = Math.abs(data[i] - 128) / 128;
            if (v > max) max = v;
        }
        if (fcn) fcn(Math.min(1, max * 2.5));
    }

    static startplay (fcn) {
        if (!recBlob) {
            if (fcn) fcn(-1);
            return;
        }
        if (recPreviewAudio) {
            recPreviewAudio.pause();
        }
        const url = URL.createObjectURL(recBlob);
        recPreviewAudio = new Audio(url);
        recPreviewAudio.onended = () => {
            URL.revokeObjectURL(url);
        };
        recPreviewAudio.play().catch(() => {});
        if (fcn) fcn(recDuration || 1.0);
    }

    static stopplay (fcn) {
        if (recPreviewAudio) {
            recPreviewAudio.pause();
            recPreviewAudio.currentTime = 0;
            recPreviewAudio = null;
        }
        if (fcn) fcn('1');
    }

    static recorddisappear (keep, fcn) {
        Web.stopplay();
        if (recStream) {
            recStream.getTracks().forEach((t) => t.stop());
            recStream = null;
        }
        if (recAudioCtx) {
            recAudioCtx.close().catch(() => {});
            recAudioCtx = null;
            recAnalyser = null;
        }
        const keepBool = String(keep).toLowerCase() !== 'no';
        const finalize = () => {
            recBlob = null;
            recChunks = [];
            recFilename = null;
            mediaRecorder = null;
            if (fcn) fcn(keepBool ? '1' : '-1');
        };
        if (!keepBool && recFilename) {
            deleteRecord('files', recFilename).finally(finalize);
        } else {
            finalize();
        }
    }

    static hascamera () {
        return Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    }

    static startfeed (data, fcn) {
        Web.stopfeed();
        camRect = data;
        camFacing = 'user';

        const container = document.createElement('div');
        container.id = 'web-camera-overlay';
        container.style.position = 'fixed';
        container.style.left = data.mx + 'px';
        container.style.top = data.my + 'px';
        container.style.width = data.mw + 'px';
        container.style.height = data.mh + 'px';
        container.style.overflow = 'hidden';
        container.style.zIndex = '50';
        container.style.pointerEvents = 'none';

        const video = document.createElement('video');
        video.autoplay = true;
        video.playsInline = true;
        video.muted = true;
        video.style.position = 'absolute';
        video.style.left = (data.x - data.mx) + 'px';
        video.style.top = (data.y - data.my) + 'px';
        video.style.width = (data.width * data.scale) + 'px';
        video.style.height = (data.height * data.scale) + 'px';
        video.style.objectFit = 'cover';

        const maskImg = document.createElement('img');
        maskImg.src = data.image;
        maskImg.style.position = 'absolute';
        maskImg.style.left = '0px';
        maskImg.style.top = '0px';
        maskImg.style.width = '100%';
        maskImg.style.height = '100%';

        container.appendChild(video);
        container.appendChild(maskImg);
        document.body.appendChild(container);
        camOverlay = container;
        camVideo = video;

        Web._openCameraStream(camFacing, fcn);
    }

    static _openCameraStream (facing, fcn) {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            if (fcn) fcn('-1');
            return;
        }
        if (camStream) {
            camStream.getTracks().forEach((t) => t.stop());
            camStream = null;
        }
        navigator.mediaDevices.getUserMedia({video: {facingMode: facing}})
            .then((stream) => {
                camStream = stream;
                if (camVideo) {
                    camVideo.srcObject = stream;
                }
                if (fcn) fcn('1');
            })
            .catch(() => {
                if (fcn) fcn('-1');
            });
    }

    static choosecamera (mode, fcn) {
        camFacing = mode === 'front' ? 'user' : 'environment';
        Web._openCameraStream(camFacing, fcn);
    }

    static captureimage (callbackName) {
        const invokeCallback = (arg) => {
            if (window.Camera && typeof window.Camera.processimage === 'function') {
                window.Camera.processimage(arg);
                return;
            }
            if (callbackName && typeof window[callbackName] === 'function') {
                window[callbackName](arg);
            }
        };

        if (!camVideo || !camVideo.videoWidth) {
            invokeCallback('error getting a still');
            return;
        }
        const cnv = document.createElement('canvas');
        cnv.width = Math.max(1, Math.round((camRect ? camRect.width : camVideo.videoWidth)));
        cnv.height = Math.max(1, Math.round((camRect ? camRect.height : camVideo.videoHeight)));
        const ctx = cnv.getContext('2d');
        ctx.drawImage(camVideo, 0, 0, cnv.width, cnv.height);
        const dataUrl = cnv.toDataURL('image/jpeg', 0.9);
        const base64 = dataUrl.split(',')[1] || '';
        Web.stopfeed();
        invokeCallback(base64);
    }

    static stopfeed (fcn) {
        if (camStream) {
            camStream.getTracks().forEach((t) => t.stop());
            camStream = null;
        }
        if (camOverlay && camOverlay.parentNode) {
            camOverlay.parentNode.removeChild(camOverlay);
        }
        camOverlay = null;
        camVideo = null;
        camRect = null;
        if (fcn) fcn('1');
    }

    static createZipForProject (projectData, metadata, name, fcn) {
        (async () => {
            const zip = new JSZip();
            const projectFolder = zip.folder('project');
            projectFolder.file('data.json', projectData);

            const categories = ['thumbnails', 'characters', 'backgrounds', 'sounds'];
            for (const cat of categories) {
                const list = (metadata && metadata[cat]) || [];
                const folder = projectFolder.folder(cat);
                for (const file of list) {
                    const b64 = await new Promise((resolve) => Web.getmedia(file, resolve));
                    if (b64) {
                        folder.file(file, b64, {base64: true});
                    }
                }
            }
            const blob = await zip.generateAsync({type: 'blob'});
            const fullName = (name || 'project') + '.sjr';
            pendingZips.set(fullName, blob);
            return fullName;
        })()
            .then((fullName) => {
                if (fcn) fcn(fullName);
            })
            .catch(() => {
                if (fcn) fcn('error');
            });
    }

    static sendSjrToShareDialog (fileName, emailSubject) {
        const blob = pendingZips.get(fileName);
        if (!blob) {
            return;
        }
        pendingZips.delete(fileName);

        const file = new File([blob], fileName, {type: 'application/x-scratchjr-project'});
        if (navigator.canShare && navigator.canShare({files: [file]})) {
            navigator.share({
                files: [file],
                title: emailSubject || fileName
            }).catch(() => {
                Web._downloadBlob(blob, fileName);
            });
            return;
        }
        Web._downloadBlob(blob, fileName);
    }

    static _downloadBlob (blob, fileName) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    static registerLibraryAssets (version, assets, fcn) {
        if (assets) {
            assets.split(',').forEach((item) => {
                if (item) libraryAssets.add(item);
            });
        }
        if (fcn) fcn();
    }

    static duplicateAsset (path, name, fcn) {
        (async () => {
            const existing = await getRecord('files', name);
            if (existing) {
                return;
            }
            const cleanPath = path.startsWith('./') ? path.slice(2) : path;
            const resp = await fetch(cleanPath);
            if (resp.ok) {
                const buf = new Uint8Array(await resp.arrayBuffer());
                const b64 = uint8ArrayToBase64(buf);
                await putRecord('files', {name, content: b64, updatedAt: Date.now()});
            }
        })()
            .catch(() => {})
            .finally(() => {
                if (fcn) fcn();
            });
    }

    static deviceName (fcn) {
        if (fcn) fcn('Web Browser');
    }

    static analyticsEvent () {
    }

    static setAnalyticsPlacePref () {
    }

    static setAnalyticsPref () {
    }
}
