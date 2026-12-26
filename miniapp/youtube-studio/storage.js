const database = new Promise((resolve, reject) => {
  const request = indexedDB.open('youtube-video-studio', 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore('projects', { keyPath: 'id' });
    request.result.createObjectStore('exports');
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

async function transaction(stores, mode, run) {
  const db = await database;
  const tx = db.transaction(stores, mode);
  const result = run(tx);
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(result?.result);
    tx.onabort = () => reject(tx.error ?? Error('Mahalliy saqlash bekor qilindi.'));
    tx.onerror = () => reject(tx.error);
  });
}

export const loadProjects = () => transaction('projects', 'readonly', tx => tx.objectStore('projects').getAll());
export const saveProjects = projects => transaction('projects', 'readwrite', tx => {
  for (const project of projects) tx.objectStore('projects').put(project);
});
export const loadExport = id => transaction('exports', 'readonly', tx => tx.objectStore('exports').get(id));
export const saveExport = (id, value) => transaction('exports', 'readwrite', tx => tx.objectStore('exports').put(value, id));
export const removeExport = id => transaction('exports', 'readwrite', tx => tx.objectStore('exports').delete(id));
export const loadYoutubeUpload = key => loadExport('youtube-result:' + key);
export const saveYoutubeUpload = (key, result) => saveExport('youtube-result:' + key, result);

const musicPrefix = 'music-library:';
export const loadMusicLibrary = () => transaction('exports', 'readonly', tx =>
  tx.objectStore('exports').getAll(IDBKeyRange.bound(musicPrefix, musicPrefix + '\uffff')));
export const saveMusicTracks = tracks => transaction('exports', 'readwrite', tx => {
  const store = tx.objectStore('exports');
  for (const track of tracks) store.put(track, musicPrefix + track.id);
});
