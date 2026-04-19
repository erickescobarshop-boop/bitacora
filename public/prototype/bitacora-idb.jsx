// Bitácora — IndexedDB helper for audio blob persistence
// The original prototype dropped audio blobs on reload (handoff note at
// bitacora-app.jsx:226). This module stores each entry's audio blob under
// its id so it survives Safari restarts, and exposes share-sheet export.

const IDB_NAME = 'bitacora';
const IDB_VERSION = 1;
const IDB_STORE = 'audios';

function openIDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbPutBlob(id, blob) {
  const db = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(blob, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbGetBlob(id) {
  const db = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function idbDeleteBlob(id) {
  const db = await openIDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// Share an entry via the iOS share sheet: audio file + transcript.
// Falls back to download link if navigator.share is unavailable.
async function shareEntry(entry) {
  const blob = await idbGetBlob(entry.id);
  const body = [
    entry.text ? entry.text : '(sin transcripción)',
    '',
    '— Bitácora',
    new Date(entry.createdAt).toLocaleString(),
  ].join('\n');

  if (blob && navigator.canShare) {
    const file = new File([blob], `bitacora-${entry.id}.webm`, { type: blob.type || 'audio/webm' });
    const data = { files: [file], text: body, title: 'Bitácora — audio' };
    if (navigator.canShare(data)) {
      try { await navigator.share(data); return { ok: true, via: 'share' }; } catch { /* fall through */ }
    }
  }

  // Fallback: download audio file + copy transcript
  if (blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `bitacora-${entry.id}.webm`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  try { await navigator.clipboard.writeText(body); } catch { /* noop */ }
  return { ok: true, via: 'download' };
}

Object.assign(window, { idbPutBlob, idbGetBlob, idbDeleteBlob, shareEntry });
